import { Renderer } from './render';
import { clamp, type Board } from './game';
import { Desktop, relativeTop } from './desktop';
import type { RectTop } from './projection';
import panelStyle from './popup.css?inline';

interface Controls {
  action: () => void;
  key: (e: KeyboardEvent) => void;
  up: (e: KeyboardEvent) => void;
  blur: () => void;
  close: () => void;
}

const desktop = new Desktop();
window.addEventListener('pointermove', (event) => desktop.calibrate(window, event));
window.addEventListener('pointerdown', (event) => desktop.calibrate(window, event));
window.addEventListener('resize', () => desktop.reset());

function workArea() {
  const display = screen as Screen & { availLeft?: number; availTop?: number };
  const left = display.availLeft ?? 0;
  const top = display.availTop ?? 0;
  return { left, top, right: left + display.availWidth, bottom: top + display.availHeight };
}

function centered(canvas: DOMRect, width: number, height: number, native: boolean) {
  const origin = native ? desktop.origin(window) : { left: 0, top: 0, zoom: 1 };
  const area = native ? workArea() : { left: 0, top: 0, right: innerWidth, bottom: innerHeight };
  return {
    left: Math.round(
      clamp(
        origin.left + (canvas.left + canvas.width / 2) * origin.zoom - width / 2,
        area.left,
        area.right - width,
      ),
    ),
    top: Math.round(
      Math.min(origin.top + (canvas.top + canvas.height * 0.78) * origin.zoom, area.bottom - height - 8),
    ),
  };
}

// The opener owns both simulations. Input may request a move, but only the
// frame measured from the browser is allowed to change the collision surface.
export class PaddleWindow {
  readonly renderer: Renderer;
  private panel: HTMLElement;
  private label: HTMLElement;
  private button: HTMLButtonElement;
  private observer: ResizeObserver;
  private drag?: { dx: number; dy: number };
  private remainder = { x: 0, y: 0 };

  static open(main: Renderer, controls: Controls) {
    const canvas = main.canvas.getBoundingClientRect();
    let win: Window | null = null;
    if (!matchMedia('(pointer: coarse) and (max-width: 900px)').matches) {
      const width = Math.round(clamp(canvas.width * 0.31, 236, 380));
      const height = Math.round(clamp(innerHeight * 0.21, 120, 222));
      const { left, top } = centered(canvas, width, height, true);
      try {
        win = window.open('', '_blank', `popup=yes,width=${width},height=${height},left=${left},top=${top}`);
      } catch {
        // A sandboxed embed may throw instead of returning null.
        win = null;
      }
      if (win?.closed) win = null;
      // Some browsers open a full tab instead. A tab can't overlap the game.
      if (win && win.innerWidth >= innerWidth * 0.9 && win.innerHeight >= innerHeight * 0.9) {
        win.close();
        win = null;
      }
    }
    return new PaddleWindow(win, main, controls);
  }

  private constructor(
    readonly win: Window | null,
    private main: Renderer,
    controls: Controls,
  ) {
    const doc = this.win?.document ?? document;
    if (this.win) {
      doc.title = 'Brickception • Drag this window to catch the ball';
      doc.body.style.margin = '0';
      doc.body.style.overflow = 'hidden';
      this.win.onkeydown = controls.key;
      this.win.onkeyup = controls.up;
      this.win.onblur = controls.blur;
    }
    const panel = (this.panel = doc.createElement('section'));
    panel.id = 'satellite';
    panel.classList.toggle('floating', !this.win);
    panel.setAttribute('aria-label', 'Paddle window');
    panel.innerHTML = `
      <style>${panelStyle}</style>
      <div class="grip"><i></i><span></span><i></i>
        <button class="home" title="Recenter window (R)" aria-label="Recenter window">⌖</button>
        <button class="exit" aria-label="Close paddle window">×</button>
      </div>
      <canvas aria-label="Second game board"></canvas>
      <button class="action"></button>`;
    doc.body.append(panel);
    this.label = panel.querySelector('span')!;
    this.button = panel.querySelector('.action')!;
    this.button.onclick = controls.action;
    panel.querySelector<HTMLButtonElement>('.home')!.onclick = () => this.center();
    panel.querySelector<HTMLButtonElement>('.exit')!.onclick = controls.close;
    const canvas = panel.querySelector('canvas')!;
    this.renderer = new Renderer(canvas);
    this.observer = new ResizeObserver(() => this.renderer.resize());
    this.observer.observe(canvas);
    if (!this.win) this.center();

    // The content is an extra grab handle, including in the embedded fallback.
    panel.onpointerdown = (e) => {
      if ((e.target as Element).closest('button') || e.button !== 0) return;
      const rect = this.bounds();
      this.drag = {
        dx: (this.win ? e.screenX : e.clientX) - rect.left,
        dy: (this.win ? e.screenY : e.clientY) - rect.top,
      };
      panel.setPointerCapture(e.pointerId);
    };
    panel.onpointermove = (e) => {
      if (!this.drag) return;
      this.moveTo(
        (this.win ? e.screenX : e.clientX) - this.drag.dx,
        (this.win ? e.screenY : e.clientY) - this.drag.dy,
      );
    };
    panel.onlostpointercapture = () => (this.drag = undefined);
  }

  connected() {
    try {
      return (
        this.panel.isConnected &&
        (!this.win || (!this.win.closed && this.panel.ownerDocument === this.win.document))
      );
    } catch {
      return false;
    }
  }

  close() {
    this.observer.disconnect();
    if (this.win && this.connected()) this.win.close();
    else this.panel.remove();
  }

  private bounds() {
    if (!this.win) return this.panel.getBoundingClientRect();
    return {
      left: this.win.screenX,
      top: this.win.screenY,
      width: this.win.outerWidth,
      height: this.win.outerHeight,
    };
  }

  private moveTo(x: number, y: number) {
    if (this.win) {
      try {
        this.win.moveTo(Math.round(x), Math.round(y));
      } catch {
        /* Native title bar drags still work when scripted moves are blocked. */
      }
    } else {
      const { width, height } = this.bounds();
      this.panel.style.left = clamp(x, 0, innerWidth - width) + 'px';
      this.panel.style.top = clamp(y, 0, innerHeight - height) + 'px';
    }
  }

  center() {
    this.win?.focus();
    const { width, height } = this.bounds();
    const { left, top } = centered(this.main.canvas.getBoundingClientRect(), width, height, !!this.win);
    this.moveTo(left, top);
  }

  nudge(vx: number, vy: number, dt: number) {
    const rect = this.bounds();
    const speed = this.main.canvas.clientWidth * (this.win ? desktop.origin(window).zoom : 1) * 0.93;
    const dx = vx * dt * speed + this.remainder.x;
    const dy = vy * dt * speed + this.remainder.y;
    this.remainder = { x: dx - Math.round(dx), y: dy - Math.round(dy) };
    this.moveTo(rect.left + dx, rect.top + dy);
  }

  // The OS may constrain the initial position to make room for the title
  // bar and dock. Only fit at setup. Tracking the window must never move the board.
  initialRoom() {
    return Math.max(this.main.canvas.clientHeight * 0.58, this.localFrame().top / 0.78);
  }

  private localFrame() {
    const canvas = this.main.canvas.getBoundingClientRect();
    const frame: RectTop = this.bounds();
    const origin = this.win ? desktop.origin(window) : { left: 0, top: 0, zoom: 1 };
    return relativeTop(origin, canvas, frame);
  }

  measure() {
    return this.main.edge(this.localFrame());
  }

  flash(perfect: boolean) {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    this.panel.animate(
      [
        { boxShadow: 'inset 0 20px 36px ' + (perfect ? '#ffcc38' : '#00f5ff') },
        { boxShadow: 'inset 0 0 0 transparent' },
      ],
      { duration: 360 },
    );
  }

  draw(board: Board, dt: number, idle: number, lives: number, action: string) {
    this.renderer.draw(board, dt, idle);
    const label = board.clear ? 'BOARD CLEAR!' : `DRAG TO MOVE  ·  ${lives} ♥`;
    if (this.label.textContent !== label) this.label.textContent = label;
    if (this.button.textContent !== action) this.button.textContent = action;
  }
}
