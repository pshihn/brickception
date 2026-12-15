import test from 'node:test';
import assert from 'node:assert/strict';
import { Board, H, W, PADDLE_Y, R, interpolateEdge } from '../src/game.ts';
import { Projection } from '../src/projection.ts';
import { Desktop, relativeTop } from '../src/desktop.ts';

const tick = 1 / 120;
const edge = { x: 500, y: 614, width: 280 };

function setup(overrides = {}, surface = edge) {
  const cues = [];
  const board = new Board(0, false, (cue, _, color, points) => cues.push([cue, points]));
  board.place(surface, true);
  const ball = board.balls[0];
  Object.assign(ball, { x: edge.x, y: edge.y - 2, vx: 0, vy: 480 }, overrides);
  return { board, ball, cues };
}
function near(actual, expected, eps = 0.001) {
  assert.ok(Math.abs(actual - expected) < eps, actual + ' vs ' + expected);
}

test('invert the camera at the bottom of the rendered orb over the full lane', () => {
  const view = new Projection();
  for (const [width, height] of [
    [1060, 636],
    [377, 552],
    [812, 322],
  ]) {
    view.fit(width, height);
    for (const y of [R, 120, 500, 739, H]) {
      const left = view.project(210, y)[0];
      const right = view.project(764, y)[0];
      const bottom = view.project(487, y, R)[1] + view.radius(y);
      const top = view.edge({ left, top: bottom, width: right - left });
      near(top.x, 487);
      near(top.width, 554);
      near(top.y, y);
    }
  }
});

test('outer window bounds use the parent content origin including zoom and canvas margins', () => {
  const desktop = new Desktop();
  const frame = {
    outerWidth: 1400,
    outerHeight: 990,
    innerWidth: 1000,
    innerHeight: 700,
    screenX: -1550,
    screenY: 70,
  };
  // 125% zoom, with a sidebar and browser chrome above the canvas.
  for (const x of [80, 400]) {
    desktop.calibrate(frame, {
      screenX: frame.screenX + 150 + x * 1.25,
      screenY: frame.screenY + 115 + 50,
      clientX: x,
      clientY: 40,
    });
  }
  assert.deepEqual(desktop.origin(frame), { left: -1400, top: 185, zoom: 1.25 });
  const windowTop = { left: -850, top: 910, width: 350 };
  const canvas = { left: 90, top: 120, width: 820 };
  assert.deepEqual(relativeTop(desktop.origin(frame), canvas, windowTop), {
    left: 350,
    top: 460,
    width: 280,
  });
  frame.screenX += 25;
  frame.screenY -= 25;
  assert.deepEqual(relativeTop(desktop.origin(frame), canvas, windowTop), {
    left: 330,
    top: 480,
    width: 280,
  });
  desktop.reset();
  assert.deepEqual(desktop.origin({ ...frame, outerWidth: 1000, outerHeight: 787 }), {
    left: -1525,
    top: 132,
    zoom: 1,
  });
});

test('top contact rebounds at multiple placements and awards the gold center bonus', () => {
  for (const y of [480, 575, 708, 817]) {
    const { board, ball, cues } = setup({ y: y - 2 }, { ...edge, y });
    board.step(tick);
    assert.ok(ball.vy < 0);
    near(ball.y, y);
    assert.deepEqual(cues, [['perfect', 250]]);
  }
});

test('misses beside the window keep falling through the old fixed paddle', () => {
  const { ball, board, cues } = setup({ x: 510 }, { x: 190, y: edge.y, width: 280 });
  for (let i = 0; i < 80; i++) board.step(tick);
  assert.ok(ball.y > PADDLE_Y);
  assert.equal(board.balls.length, 0);
  assert.deepEqual(cues, []);
});

test('a resize changes the real ends and the return angle', () => {
  for (const side of [-1, 1]) {
    const x = 500 + side * 160;
    const miss = setup({ x });
    miss.board.step(tick);
    assert.ok(miss.ball.vy > 0);
    const hit = setup({ x }, { ...edge, width: 340 });
    hit.board.step(tick);
    assert.ok(hit.ball.vy < 0);
    assert.equal(Math.sign(hit.ball.vx), side);
    assert.equal(hit.cues[0][0], 'bounce');
  }
});

test('a fast diagonal drag sweeps through the ball even when both endpoints miss', () => {
  const start = { x: 200, y: 708, width: 180 };
  const end = { x: 800, y: 508, width: 180 };
  const { ball, board, cues } = setup({ y: 600 }, start);
  for (let i = 1; i <= 4; i++) board.step(tick, interpolateEdge(start, end, i / 4));
  assert.ok(ball.vy < 0);
  assert.equal(cues.length, 1);
  // Sliding the end across after the ball passed the top cannot save it.
  const late = setup({ y: 650 }, edge);
  late.board.step(tick, { ...edge, y: 655 });
  assert.ok(late.ball.vy > 0);
});

test('no hit from below, on a rising ball or with a retreating window', () => {
  for (const [motion, surface] of [
    [{ y: 625 }, edge],
    [{ vy: -500 }, { ...edge, y: 603 }],
    [{}, { ...edge, y: 640 }],
  ]) {
    const { board, cues } = setup(motion);
    board.step(tick, surface);
    assert.equal(cues.length, 0);
  }
});

test('drops land on the actual edge and bonus balls emerge from it', () => {
  const { board } = setup({ y: 530 });
  board.drops = [
    { kind: 'wide', x: 500, y: edge.y - 1 },
    { kind: 'split', x: 440, y: edge.y - 1 },
    { kind: 'shield', x: 800, y: edge.y - 1 },
  ];
  board.step(tick);
  assert.equal(board.drops.length, 1);
  assert.equal(board.shield, false);
  assert.equal(board.slow, 7);
  assert.equal(board.wide, 0);
  assert.equal(board.balls.length, 3);
  for (const ball of board.balls.slice(1)) assert.ok(ball.y < edge.y && ball.y > edge.y - 10 && ball.vy < 0);
});

test('a partly off-board window keeps its real location while the serve stays visible', () => {
  const { board, ball } = setup();
  board.place({ x: -30, y: 620, width: 240 }, true);
  assert.equal(board.edge.x, -30);
  assert.equal(ball.x, R);
  board.place({ x: W + 60, y: 690, width: 240 }, true);
  assert.equal(ball.x, W - R);
  assert.ok(ball.y < 690);
  board.place(undefined, true);
  board.move(510, true);
  assert.equal(ball.y, PADDLE_Y - 40);
  assert.equal(ball.x, 510);
});

test('a high return doubles brick points until the next low return', () => {
  const surface = { ...edge, y: 520 };
  const { board, ball, cues } = setup({ x: 550, y: 518 }, surface);
  board.step(tick);
  assert.equal(ball.doubled, true);
  const hit = () => {
    const brick = board.bricks.at(-1);
    Object.assign(ball, { x: brick.x, y: brick.y + brick.h / 2 + R + 1, vx: 0, vy: -480 });
    board.step(tick);
  };
  hit();
  assert.deepEqual(cues.at(-1), ['brick', 200]);
  board.place(edge, false);
  Object.assign(ball, { x: 550, y: 612, vx: 0, vy: 480 });
  board.step(tick);
  assert.equal(ball.doubled, false);
  hit();
  assert.deepEqual(cues.at(-1), ['brick', 100]);
});
