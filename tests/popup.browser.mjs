// A real Chromium window with browser chrome, no emulated viewport or fake
// screen coordinates. Read the rendered orb independently of the game camera.
import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { test } from 'node:test';

test('popup controls, collision alignment and blocked-popup recovery', async (t) => {
  const server = await createServer({ server: { host: '127.0.0.1', port: 0 } });
  t.after(() => server.close());
  await server.listen();
  const url = server.resolvedUrls.local[0];
  const browser = await chromium.launch({ channel: 'chrome', args: ['--screen-info={1680x1050}'] });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: null });
  const errors = [];
  page.context().on('weberror', (event) => errors.push(event.error().message));
  page.setDefaultTimeout(5000);
  await page.addInitScript(() => {
    window.trace = [];
    let origin;
    window.addEventListener('pointerdown', (e) => {
      origin = { x: e.screenX - e.clientX, y: e.screenY - e.clientY };
    });
    const arc = CanvasRenderingContext2D.prototype.arc;
    CanvasRenderingContext2D.prototype.arc = function (x, y, r, ...args) {
      if (origin && this.canvas.id === 'game' && this.fillStyle instanceof CanvasGradient && r > 5) {
        const { top, left } = this.canvas.getBoundingClientRect();
        window.trace.push({ x: left + origin.x + x, y: top + origin.y + y + r });
      }
      return arc.call(this, x, y, r, ...args);
    };
  });

  async function open() {
    await page.goto(url);
    const pending = page.waitForEvent('popup');
    await page.click('#popup');
    const win = await pending;
    await win.waitForSelector('.action');
    await win.waitForFunction(
      () => outerWidth > 0 && document.querySelector('.action').textContent.includes('Launch'),
    );
    return win;
  }
  for (const [name, dx, dy, resize] of [
    ['catch on a moved popup', 0.16, 0, 0],
    ['catch at a higher elevation', 0.12, -0.13, 0],
    ['catch after resizing', 0.23, -0.06, 0.1],
    ['miss when the popup is out of the way', -0.29, 0, 0],
  ]) {
    await t.test(name, async () => {
      const win = await open();
      const bounds = await page.locator('#game').boundingBox();
      await win.keyboard.press('Space');
      await page.waitForSelector('#pauseButton');
      await page.evaluate(() => (window.trace = []));
      await win.evaluate(
        ([dx, dy, resize]) => {
          window.moveTo(screenX + dx, screenY + dy);
          if (resize) window.resizeTo(outerWidth + resize, outerHeight);
        },
        [bounds.width * dx, bounds.height * dy, bounds.width * resize],
      );
      if (dx > 0) {
        // First local maximum after the brick hit. A display refresh can
        // skip the precise contact frame, so allow a frame's travel.
        await page.waitForFunction(() =>
          window.trace.some((p, i, a) => i >= 2 && a[i - 2].y < a[i - 1].y && p.y < a[i - 1].y),
        );
        const trace = await page.evaluate(() => window.trace);
        const i = trace.findIndex((p, i, a) => i >= 2 && a[i - 2].y < a[i - 1].y && p.y < a[i - 1].y);
        const { x, y } = trace[i - 1];
        const [left, top, width] = await win.evaluate(() => [screenX, screenY, outerWidth]);
        assert.ok(Math.abs(top - y) < 10, 'ball bottom ' + y + ' vs window top ' + top);
        assert.ok(x >= left && x <= left + width);
        assert.equal(await page.getAttribute('#lives', 'aria-label'), '3 lives');
      } else {
        await page.waitForSelector('#lives[aria-label="2 lives"]');
      }
      await win.close();
      if (dx > 0) await page.waitForSelector('dialog[open]');
    });
  }

  await t.test('keyboard moves the real frame and recenters it', async () => {
    const win = await open();
    const [x, y] = await win.evaluate(() => [screenX, screenY]);
    for (const [key, index] of [
      ['ArrowRight', 0],
      ['ArrowUp', 1],
    ]) {
      await win.keyboard.down(key);
      await win.waitForFunction(
        ([initial, index]) => Math.abs([screenX, screenY][index] - initial) > 12,
        [[x, y][index], index],
      );
      await win.keyboard.up(key);
    }
    await win.keyboard.press('r');
    await win.waitForFunction(([x, y]) => Math.abs(screenX - x) < 3 && Math.abs(screenY - y) < 3, [x, y]);
    await win.close();
  });

  await t.test('a blocked popup falls back to a draggable mini board', async () => {
    await page.goto(url);
    await page.evaluate(() => {
      window.open = () => null;
    });
    await page.click('#popup');
    const panel = page.locator('#satellite');
    const before = await panel.boundingBox();
    await page.mouse.move(before.x + 60, before.y + 50);
    await page.mouse.down();
    await page.mouse.move(before.x + 160, before.y - 20);
    await page.mouse.up();
    const after = await panel.boundingBox();
    assert.equal(after.x - before.x, 100);
    assert.equal(after.y - before.y, -70);
    await panel.locator('.action').click();
    await page.waitForSelector('#pauseButton');
    await panel.locator('.exit').click();
    await page.waitForSelector('dialog[open]');
    await page.getByText('Resume').click();
    await page.waitForSelector('#pauseButton');
    assert.equal(await page.getAttribute('#popup', 'aria-pressed'), 'false');
  });
  await t.test('touch drag moves the floating paddle without launching', async () => {
    const phone = await browser.newPage({
      isMobile: true,
      hasTouch: true,
      viewport: { width: 390, height: 844 },
    });
    await phone.goto(url);
    await phone.tap('#popup');
    const panel = phone.locator('#satellite');
    const before = await panel.boundingBox();
    const session = await phone.context().newCDPSession(phone);
    for (const [type, x, y] of [
      ['touchStart', 70, 65],
      ['touchMove', 120, 33],
      ['touchEnd', 0, 0],
    ]) {
      await session.send('Input.dispatchTouchEvent', {
        type,
        touchPoints: type === 'touchEnd' ? [] : [{ x: before.x + x, y: before.y + y }],
      });
    }
    const after = await panel.boundingBox();
    assert.equal(Math.round(after.x - before.x), 50);
    assert.equal(Math.round(after.y - before.y), -32);
    assert.ok(await phone.isVisible('#launch'));
    await panel.locator('.action').tap();
    await phone.waitForSelector('#pauseButton');
    await phone.close();
  });

  assert.deepEqual(errors, []);
});
