// World coordinates are shared by the physics and the perspective cameras.
export const W = 1000,
  H = 850,
  PADDLE_Y = 776,
  R = 12,
  DOUBLE_Y = 550;
export const levels = [
  {
    name: 'Neon Valley',
    popup: ['44*44', '33.33', '.2*2.'],
    rows: ['0000000000', '1111111111', '2222222222', '3333333333', '4444444444'],
  },
  {
    name: 'Solar Flare',
    popup: ['1.0.1', '01*10', '.202.'],
    rows: ['1..2222..1', '01.1**1.10', '4010000104', '.40*44*04.', '..430034..', '...4334...'],
  },
  {
    name: 'Twin Peaks',
    popup: ['.4.4.', '3*3*3', '0.#.0'],
    rows: ['..3....3..', '.343..343.', '34#4334#43', '4*04..40*4', '004.##.400', '04.3333.40'],
  },
  {
    name: 'Star Circuit',
    popup: ['22*22', '0.#.0', '*444*'],
    rows: ['22*2..2*22', '#..1..1..#', '0.011110.0', '0.0*##*0.0', '4..0..0..4', '33*3..3*33'],
  },
  {
    name: 'Hyperdrive',
    popup: ['33#33', '.4*4.', '.#0#.'],
    rows: ['3#33**33#3', '.434..434.', '..404404..', '#..*00*..#', '1#..##..#1', '21#....#12'],
  },
  {
    name: 'Supernova',
    popup: ['0*#*0', '1.#.1', '2*3*2'],
    rows: ['0*0####0*0', '101.**.101', '#212..212#', '3#232232#3', '43*3443*34', '.443##344.'],
  },
];
export type Drop = 'wide' | 'split' | 'shield' | 'slow';
export interface Point {
  x: number;
  y: number;
}
// The y coordinate is the ball center when its visible bottom touches the window.
export interface Edge extends Point {
  width: number;
}

export function interpolateEdge(a: Edge, b: Edge, t: number): Edge {
  return {
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
    width: a.width + (b.width - a.width) * t,
  };
}

// Only catch objects crossing the top from above. Use the window's location
// at the instant of contact, even when the user drags it across a whole frame.
function crossing(from: Point, to: Point, start: Edge, end: Edge) {
  const gap = start.y - from.y;
  const travel = gap + to.y - end.y;
  if (gap < 0 || travel <= 0 || gap > travel) return;
  const t = gap / travel;
  const edge = interpolateEdge(start, end, t);
  const x = from.x + (to.x - from.x) * t;
  if (edge.y < 0 || edge.y > H || edge.width <= 0 || Math.abs(x - edge.x) > edge.width / 2) return;
  return {
    x,
    y: Math.max(R, Math.min(edge.y, end.y)),
    high: edge.y <= DOUBLE_Y,
    offset: (2 * (x - edge.x)) / edge.width,
  };
}

export interface Ball extends Point {
  vx: number;
  vy: number;
  trail: Point[];
  doubled: boolean;
}
export interface Brick extends Point {
  w: number;
  h: number;
  color: number;
  hits: number;
  bomb: boolean;
}
export interface Pickup extends Point {
  kind: Drop;
}
export type Cue = 'perfect' | 'bounce' | 'wall' | 'brick' | 'blast' | 'armor' | Drop;
export type Effect = (cue: Cue, at: Point, color?: number, points?: number) => void;
export const clamp = (x: number, min: number, max: number) => Math.max(min, Math.min(max, x));

function ball(x: number, y: number, angle: number, speed: number): Ball {
  return { x, y, vx: speed * Math.sin(angle), vy: -speed * Math.cos(angle), trail: [], doubled: false };
}

export class Board {
  bricks: Brick[] = [];
  balls: Ball[] = [];
  drops: Pickup[] = [];
  paddle = W / 2;
  edge?: Edge;
  slow = 0;
  shield = false;
  wide = 0;
  revision = 0;
  private combo = 0;
  private emptyReturns = 0;
  private broken = 0;
  private readonly speed: number;
  private readonly mini: boolean;
  private readonly emit: Effect;

  constructor(level: number, mini: boolean, emit: Effect) {
    this.mini = mini;
    this.emit = emit;
    const rows = mini ? levels[level].popup : levels[level].rows;
    this.speed = (mini ? 345 : 510) + level * 34;
    const cell = 940 / rows[0].length,
      depth = mini ? 95 : 62;
    rows.forEach((row, i) =>
      [...row].forEach((type, j) => {
        if (type === '.') return;
        this.bricks.push({
          x: 30 + cell * (j + 0.5),
          y: 75 + depth * (i + 0.5),
          w: cell - 7,
          h: depth - 23,
          hits: type === '#' ? 2 : 1,
          bomb: type === '*',
          color: type === '#' ? 5 : type === '*' ? 0 : Number(type),
        });
      }),
    );
    this.serve();
  }

  get width() {
    return (this.mini ? 335 : 195) + (this.wide > 0 ? 105 : 0);
  }
  get clear() {
    return this.bricks.length === 0;
  }

  serve() {
    this.drops = [];
    this.slow = this.wide = this.combo = this.emptyReturns = 0;
    this.shield = this.mini && !this.clear;
    this.balls = this.clear ? [] : [ball(this.paddle, PADDLE_Y - 40, this.mini ? -0.39 : 0.36, this.speed)];
    this.place(this.edge, true);
  }

  move(x: number, ready: boolean) {
    this.paddle = clamp(x, this.width / 2, W - this.width / 2);
    if (ready && this.balls.length) this.balls[0].x = this.paddle;
  }

  // No clamping of the window hitbox. Only the waiting ball is kept on the board.
  place(edge: Edge | undefined, ready: boolean) {
    this.edge = edge;
    if (edge) this.paddle = clamp(edge.x, R, W - R);
    if (ready && this.balls.length) {
      const b = this.balls[0];
      b.x = this.paddle;
      b.y = edge ? clamp(edge.y - 22, R, H - R) : PADDLE_Y - 40;
    }
  }

  private hit(brick: Brick, multiplier: number, blast = false) {
    if (!this.bricks.includes(brick)) return;
    if (--brick.hits && !blast) {
      brick.color = 3;
      this.revision++;
      this.emit('armor', brick, 5, multiplier * 50);
      return;
    }
    this.bricks.splice(this.bricks.indexOf(brick), 1);
    this.revision++;
    this.broken++;
    this.emit(
      brick.bomb ? 'blast' : 'brick',
      brick,
      brick.color,
      multiplier * 100 * Math.min(5, ++this.combo),
    );
    if (this.broken % 4 === 2) {
      const cycle: Drop[] = ['split', this.edge ? 'slow' : 'wide', 'shield'];
      this.drops.push({ x: brick.x, y: brick.y, kind: cycle[Math.floor(this.broken / 4) % 3] });
    }
    if (brick.bomb) {
      for (const other of [...this.bricks]) {
        if (Math.abs(brick.x - other.x) <= brick.w + 7 && Math.abs(brick.y - other.y) <= brick.h + 23) {
          this.hit(other, multiplier, true);
        }
      }
    }
  }

  collect(drop: Pickup) {
    if (drop.kind === 'wide' && this.edge) drop.kind = 'slow';
    this.emit(drop.kind, drop);
    if (drop.kind === 'slow') this.slow = 7;
    if (drop.kind === 'wide') this.wide = 14;
    if (drop.kind === 'shield') this.shield = true;
    if (drop.kind === 'split') {
      for (const angle of [-0.58, 0.58]) {
        if (this.balls.length < 5)
          this.balls.push(
            ball(
              clamp(drop.x, R, W - R),
              this.edge ? clamp(this.edge.y - 1, R, H - R) : PADDLE_Y - R,
              angle,
              this.speed,
            ),
          );
      }
    }
  }

  // The caller advances in steps of at most 1/120 s, shorter than a ball radius at top speed.
  step(dt: number, nextEdge = this.edge) {
    const prevEdge = this.edge ?? nextEdge;
    this.place(nextEdge, false);
    if (this.clear) return;
    this.slow = Math.max(0, this.slow - dt);
    if (this.slow > 0) dt *= 0.62;
    this.wide = Math.max(0, this.wide - dt);
    this.drops = this.drops.filter((drop) => {
      const from = { x: drop.x, y: drop.y };
      drop.y += dt * 285;
      if (
        prevEdge && nextEdge
          ? crossing(from, drop, prevEdge, nextEdge)
          : drop.y >= PADDLE_Y - 12 &&
            drop.y <= PADDLE_Y + 20 &&
            Math.abs(drop.x - this.paddle) < this.width / 2 + 14
      ) {
        this.collect(drop);
        return false;
      }
      return drop.y < H;
    });
    this.balls = this.balls.filter((b) => {
      b.trail.unshift({ x: b.x, y: b.y });
      if (b.trail.length > 18) b.trail.pop();
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      if (b.x < R || b.x > W - R) {
        b.x = clamp(b.x, R, W - R);
        b.vx *= -1;
        this.emit('wall', b);
      }
      if (b.y < R) {
        b.y = R;
        b.vy = Math.abs(b.vy);
        this.emit('wall', b);
      }
      const contact = prevEdge && nextEdge ? crossing(b.trail[0], b, prevEdge, nextEdge) : undefined;
      const offset = contact?.offset ?? (b.x - this.paddle) / (this.width / 2 + R);
      const hit = nextEdge ? !!contact : b.y >= PADDLE_Y - R && b.y <= PADDLE_Y && Math.abs(offset) <= 1;
      if (b.vy > 0 && hit) {
        let angle = (Math.sign(offset) || 1) * Math.max(0.11, Math.abs(offset) * 1.13);
        this.emptyReturns = this.combo ? 0 : this.emptyReturns + 1;
        // After two empty volleys, guide a near miss toward a remaining target.
        if (this.emptyReturns >= 2 && this.bricks.length <= 8) {
          const aim = this.bricks
            .map((brick) => Math.atan2(brick.x - b.x, b.y - brick.y))
            .sort((a, b) => Math.abs(a - angle) - Math.abs(b - angle))[0];
          const assist = Math.min(0.85, 0.24 * (this.emptyReturns - 1));
          if (aim !== undefined) angle += clamp(aim - angle, -assist, assist);
        }
        b.vx = this.speed * Math.sin(angle);
        b.vy = -this.speed * Math.cos(angle);
        b.y = contact?.y ?? PADDLE_Y - R;
        if (contact) b.x = contact.x;
        b.doubled = contact?.high ?? false;
        this.combo = 0;
        if (contact && Math.abs(offset) <= 0.22) this.emit('perfect', b, 2, 250);
        else this.emit('bounce', b);
      }
      if (this.shield && b.vy > 0 && b.y >= H - R) {
        b.vy *= -1;
        b.doubled = false;
        this.shield = false;
        this.emit('bounce', b);
      }
      for (const brick of this.bricks) {
        const dx = b.x - clamp(b.x, brick.x - brick.w / 2, brick.x + brick.w / 2);
        const dy = b.y - clamp(b.y, brick.y - brick.h / 2, brick.y + brick.h / 2);
        if (dx * dx + dy * dy > R * R || dx * b.vx + dy * b.vy >= 0) continue;
        if ((Math.abs(dx) > Math.abs(dy) && dx * b.vx < 0) || dy * b.vy >= 0) {
          b.vx *= -1;
          b.x += Math.sign(dx) * R - dx;
        } else {
          b.vy *= -1;
          b.y += Math.sign(dy) * R - dy;
        }
        this.hit(brick, b.doubled ? 2 : 1);
        break;
      }
      return b.y <= H + R;
    });
    if (this.clear) {
      this.balls = [];
      this.drops = [];
    }
  }
}
