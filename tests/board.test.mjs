import test from 'node:test';
import assert from 'node:assert/strict';
import { Board, levels, PADDLE_Y, W, H, R } from '../src/game.ts';

const dt = 1 / 120;
function start(index = 0, mini = false) {
  const events = [];
  const board = new Board(index, mini, (cue, _, color, points) => events.push({ cue, color, points }));
  return { board, events };
}
function strike(board, brick) {
  Object.assign(board.balls[0], { x: brick.x, y: brick.y + brick.h / 2 + R + 1, vx: 0, vy: -480 });
  board.step(dt);
}

test('serves track the paddle and respect the walls', () => {
  const { board } = start();
  board.move(-50, true);
  assert.equal(board.paddle, board.width / 2);
  assert.equal(board.balls[0].x, board.paddle);
  board.move(1500, false);
  assert.equal(board.paddle, W - board.width / 2);
  assert.notEqual(board.balls[0].x, board.paddle);
});

test('paddle offset changes the outgoing angle in both directions', () => {
  for (const sign of [-1, 1]) {
    const { board } = start();
    const ball = board.balls[0];
    Object.assign(ball, { x: board.paddle + sign * 60, y: PADDLE_Y - R - 1, vx: 0, vy: 500 });
    board.step(dt);
    assert.equal(Math.sign(ball.vx), sign);
    assert.ok(ball.vy < 0);
  }
});

test('armored hits, combo scoring and level completion', () => {
  const { board, events } = start(2);
  const armor = board.bricks.find((b) => b.hits === 2);
  const plain = board.bricks[0];
  board.bricks = [armor, plain];
  strike(board, armor);
  assert.equal(armor.hits, 1);
  strike(board, armor);
  assert.deepEqual(board.bricks, [plain]);
  strike(board, plain);
  assert.deepEqual(
    events.map((e) => e.points),
    [50, 100, 200],
  );
  assert.ok(board.clear);
  board.serve();
  assert.equal(board.balls.length, 0);
});

test('explosions propagate without double-counting adjacent bombs', () => {
  const { board, events } = start(1);
  const pair = board.bricks.filter((b) => b.bomb).slice(0, 2);
  board.bricks = pair;
  strike(board, pair[0]);
  assert.deepEqual(
    events.map((e) => e.cue),
    ['blast', 'blast'],
  );
  assert.ok(board.clear);
});

test('power-ups widen the paddle, add balls, and prevent exactly one loss', () => {
  const { board } = start();
  const initial = board.width;
  board.drops = ['wide', 'split', 'shield'].map((kind) => ({ kind, x: board.paddle, y: PADDLE_Y - 10 }));
  board.step(dt);
  assert.ok(board.width > initial);
  assert.equal(board.balls.length, 3);
  assert.equal(board.shield, true);
  for (const ball of board.balls) Object.assign(ball, { y: H - R, vx: 0, vy: 350 });
  for (let i = 0; i < 12; i++) board.step(dt);
  assert.equal(board.shield, false);
  assert.equal(board.balls.length, 1);
  assert.ok(board.balls[0].vy < 0);
  board.serve();
  assert.equal(board.width, initial);
});

test('popup starts with a safety shield and a broader paddle', () => {
  const { board } = start(0, true);
  assert.ok(board.shield);
  assert.ok(board.width > start().board.width);
  assert.ok(board.bricks.length < start().board.bricks.length);
});

for (const [i, level] of levels.entries()) {
  test(level.name + ' can be cleared through ordinary paddle returns', () => {
    for (const mini of [false, true]) {
      const { board } = start(i, mini);
      for (let tick = 0; tick < 240 / dt && !board.clear; tick++) {
        const ball = board.balls.find((b) => b.vy > 0) ?? board.balls[0];
        board.move(ball.x + 55 * Math.sin(tick * 0.01), false);
        board.step(dt);
      }
      assert.ok(board.clear, mini ? 'secondary board' : 'main board');
    }
  });
}
