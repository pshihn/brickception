import { Projection } from './projection';
import { H, W, PADDLE_Y, R, DOUBLE_Y, type Board, type Brick, type Cue, type Point } from './game';
import { disc, glow, gradient, path, size, type XY, type Context, type Paint } from './graphics';

// Top, edge highlight, front, shadow, emission
const colors = [
  ['#ff1267', '#ffb3cc', '#db004b', '#710037', '#ff005d'],
  ['#ff6a15', '#ffdea4', '#e33c08', '#861830', '#ff5505'],
  ['#ffce0a', '#ffffbc', '#f38a03', '#a94a05', '#ffbf00'],
  ['#00eafa', '#caffff', '#009cca', '#004389', '#00edff'],
  ['#9750ff', '#eac9ff', '#6322e8', '#340697', '#9b38ff'],
  ['#aec7ef', '#ffffff', '#647cae', '#322675', '#bdeaff'],
];

interface Fragment {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  color: string;
  label?: string;
}

export class Renderer extends Projection {
  private c: Context;
  private field: HTMLCanvasElement;
  private blocks: HTMLCanvasElement;
  private version = -1;
  private time = 0;
  private pulse = 0;
  private pieces: Fragment[] = [];
  private world?: Board;
  private reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

  constructor(readonly canvas: HTMLCanvasElement) {
    super();
    this.c = canvas.getContext('2d')!;
    this.field = document.createElement('canvas');
    this.blocks = document.createElement('canvas');
    this.resize();
  }

  resize() {
    const { width, height } = this.canvas.getBoundingClientRect();
    this.fit(width, height);
    this.c = size(this.canvas, width, height);
    size(this.blocks, width, height);
    this.surface(size(this.field, width, height));
    this.version = -1;
  }

  pointer(clientX: number) {
    return (
      W *
      (0.5 +
        ((clientX - this.canvas.getBoundingClientRect().left) / this.w - 0.5) / (0.9 * this.scale(PADDLE_Y)))
    );
  }

  private surface(c: Context) {
    const p = this.project.bind(this),
      w = this.w,
      h = this.h,
      u = this.unit;
    const floor = [p(0, 0), p(W, 0), p(W, H), p(0, H)];
    c.save();
    c.shadowColor = '#020013';
    c.shadowBlur = 42 * u;
    c.shadowOffsetY = 22 * u;
    path(c, floor, gradient(c, 0, 0, 0, h, '#26104b', '#140c39', '#0c0a28', '#080b25', '#100b30'));
    c.restore();
    c.save();
    c.clip();
    const grid = gradient(c, 0, h * 0.2, 0, h, '#b46aff48', '#785ae434', '#625ff12f');
    for (let x = 0; x < W; x += W / 16) path(c, [p(x, 0), p(x, H)], undefined, grid, 0.95);
    for (let y = 0; y < H; y += H / 16) path(c, [p(0, y), p(W, y)], undefined, grid, 0.95);
    for (let i = 0; i < 2; i++) {
      const x = i * W;
      const [x0, y0] = p(x, 0);
      const [x1, y1] = p(x, H);
      const sign = i === 0 ? 1 : -1;
      const edge = gradient(
        c,
        x0,
        y0,
        x0 + sign * 90 * u,
        y0 - (sign * 90 * u * (x1 - x0)) / (y1 - y0),
        '#328cff75',
        '#3847ff28',
        '#4e52ff09',
        '#3218ff00',
      );
      c.fillStyle = edge;
      c.fillRect(0, 0, w, h);
    }
    glow(c, w / 2, h * 0.87, w * 0.48, h * 0.38, '#2042bb2b');
    path(c, [p(0, H), p(W, H)], undefined, '#da38ff76', 3 * u);
    c.restore();
    // Back bumper and its inset illuminated lip.
    c.lineJoin = 'round';
    path(c, [p(-28, 0, 23), p(W + 28, 0, 23), p(W + 28, 0), p(-28, 0)], '#251051', '#b35bee', 1.5 * u);
    path(c, [p(-23, 0, 13), p(W + 23, 0, 13)], undefined, '#9500ea', 10 * u);
    path(c, [p(-23, 0, 13), p(W + 23, 0, 13)], undefined, '#ff89ff', 3 * u);
    path(c, [p(0, 0), p(W, 0)], undefined, '#ff44ec', 2 * u);
    // Mirror the rail mesh. The outer case, recessed channel and inner wall
    // share one vanishing point with the play surface.
    for (const flip of [false, true]) {
      c.save();
      if (flip) {
        c.translate(w, 0);
        c.scale(-1, 1);
      }
      const strip = (x: number, z: number, x2: number, z2: number, paint: Paint, a = 0, b = H) => {
        path(c, [p(x, a, z), p(x, b, z), p(x2, b, z2), p(x2, a, z2)], paint);
      };
      const metal = gradient(c, 0, 0, 0, h, '#381b7c', '#6b49bb', '#28184b', '#6752a2', '#392473');
      const neon = gradient(c, 0, 0, 0, h, '#ff35fb', '#b32aff', '#674aff', '#136bff', '#00ecff');
      const core = gradient(c, 0, 0, 0, h, '#ffe0ff', '#f797ff', '#c4a4ff', '#a1dfff', '#caffff');
      strip(-36, -11, -36, 18, '#130934');
      strip(-36, 18, -31, 25, metal);
      strip(-31, 25, 0, 25, '#19143b');
      strip(-32, 25, -30, 25, '#bca3ff');
      strip(-26, 25, -10, 25, '#080628');
      strip(0, 25, 0, 0, metal);
      strip(0, 17, 0, 0, '#230e54');
      for (let i = 0; i < 4; i++) {
        const a = (i * H) / 4 + 12,
          b = ((i + 1) * H) / 4 - 14;
        c.shadowBlur = 14 * u;
        c.shadowColor = i < 2 ? '#ff19f6' : '#255aff';
        strip(-23, 25, -13, 25, neon, a, b);
        c.shadowBlur = 0;
        strip(-20, 25, -16, 25, core, a, b);
        strip(-30, 25, -6, 25, metal, a - 11, a - 6);
        strip(-26, 25, -10, 25, '#a88cff', a - 11, a - 10);
      }
      c.shadowColor = '#692bff';
      c.shadowBlur = 12 * u;
      strip(-4, 25, 1, 25, neon);
      strip(0, 4, 0, 0, neon);
      c.shadowBlur = 0;
      strip(-2, 25, 0, 25, core);
      // Angular corner caps with a luminous front vent.
      for (const [a, b] of [
        [-6, 40],
        [H - 55, H + 9],
      ]) {
        path(c, [p(-41, a, 29), p(-41, b, 29), p(-41, b, -12), p(-41, a, -12)], '#160a32', '#7250ac', u);
        path(c, [p(-41, b, 29), p(4, b, 29), p(4, b, -8), p(-41, b, -12)], '#231345', '#885aca', u);
        path(
          c,
          [p(-41, a, 29), p(-5, a, 29), p(4, a + 12, 29), p(4, b, 29), p(-41, b, 29)],
          metal,
          '#bb9cfb',
          u,
        );
        for (let i = 0; i < 3; i++) {
          strip(-29, 29, -9, 29, '#130c37', a + 9 + i * 10, a + 14 + i * 10);
        }
        path(c, [p(-34, b, 11), p(-4, b, 11)], undefined, '#ff28bd', 6 * u);
        path(c, [p(-34, b, 11), p(-4, b, 11)], undefined, '#ffd4ff', 2 * u);
      }
      c.restore();
    }
  }

  private brick(c: Context, b: Brick) {
    const p = this.project.bind(this);
    const [top, shine, front, shadow, light] = colors[b.color];
    const x = b.x - b.w / 2,
      x2 = x + b.w,
      y = b.y - b.h / 2,
      y2 = y + b.h;
    const u = this.unit * this.scale(y);
    const z = 14;
    const a = p(x, y, z),
      d = p(x2, y, z),
      e = p(x2, y2, z),
      f = p(x, y2, z);
    const bottomLeft = p(x, y2),
      bottomRight = p(x2, y2);
    const center = p(b.x, b.y, z);
    const edge = b.x < W / 2 ? x2 : x;
    // Ambient occlusion along the two contact edges.
    c.shadowColor = '#040018d9';
    c.shadowBlur = 4 * u;
    c.shadowOffsetY = 3 * u;
    path(c, [a, d, bottomRight, bottomLeft], shadow);
    c.shadowBlur = c.shadowOffsetY = 0;
    c.lineJoin = 'round';
    path(c, [p(edge, y, z), p(edge, y), p(edge, y2), p(edge, y2, z)], shadow, shadow, 2 * u);
    path(
      c,
      [f, e, bottomRight, bottomLeft],
      gradient(c, 0, f[1], 0, bottomLeft[1], front, front, shadow),
      shadow,
      1.5 * u,
    );
    path(c, [bottomLeft, bottomRight], undefined, light, 1.4 * u);
    path(
      c,
      [f, bottomLeft, bottomRight, e],
      gradient(c, f[0], 0, e[0], 0, '#ffffff48', '#ffffff00', '#02001f30', '#ffffff16'),
    );
    // Bevels, tinted glass and the strip light reflected along the far edge.
    path(c, [a, d, e, f], gradient(c, 0, a[1], 0, f[1], shine, top, top, light, top), light, 3 * u);
    const sheen = gradient(c, a[0], a[1], e[0], e[1], '#ffffff20', '#ffffff00', '#ffffff22');
    path(c, [a, d, e, f], sheen);
    path(c, [a, [a[0] + u * 5, a[1] + u * 4], [f[0] + u * 4, f[1] - u * 4], f], '#ffffff40');
    path(c, [d, [d[0] - u * 4, d[1] + u * 4], [e[0] - u * 4, e[1] - u * 4], e], '#24064424');
    path(
      c,
      [a, d, e, f],
      gradient(c, a[0], 0, d[0], 0, '#ffffff2a', '#ffffff03', '#ffffff1c'),
      shine,
      1.35 * u,
    );
    path(c, [a, d], undefined, '#ffffffbb', 1.7 * u);
    path(
      c,
      [
        [a[0] + 4 * u, a[1] + 2 * u],
        [d[0] - 4 * u, d[1] + 2 * u],
      ],
      undefined,
      '#ffffff88',
      u,
    );
    path(c, [f, e], undefined, shine, 2.2 * u);
    path(
      c,
      [
        [f[0] + 2 * u, f[1] + u],
        [f[0] + 2 * u, bottomLeft[1] - u],
      ],
      undefined,
      '#ffffff4d',
      2 * u,
    );
    if (b.bomb || b.hits > 1) {
      const [cx, cy] = center;
      c.save();
      c.translate(cx, cy);
      c.scale(Math.max(0.52, u), Math.max(0.52, u));
      if (b.bomb) {
        path(
          c,
          [
            [-2, -11],
            [7, -11],
            [1, -2],
            [8, -2],
            [-6, 12],
            [-2, 2],
            [-9, 2],
          ],
          '#ffffff',
        );
      } else {
        path(
          c,
          [
            [-10, -8],
            [10, -8],
            [9, 3],
            [0, 10],
            [-9, 3],
          ],
          '#3f4383',
          '#ffffff',
          1.7,
        );
      }
      c.restore();
    }
  }

  private buildBlocks(board: Board) {
    const c = this.blocks.getContext('2d')!;
    c.clearRect(0, 0, this.w, this.h);
    for (const b of board.bricks) {
      const [x, y] = this.project(b.x, b.y + b.h / 2);
      const width = (b.w * this.w) / W;
      glow(c, x, y + 5 * this.unit, width * 0.95, 52 * this.unit, colors[b.color][4] + '66');
    }
    for (const b of board.bricks) this.brick(c, b);
    for (const b of board.bricks) {
      const [x, y] = this.project(b.x, b.y + b.h / 2);
      const u = this.unit;
      glow(c, x, y, b.w * u * 0.58, 6 * u, colors[b.color][4] + '77');
      if (Math.floor((b.x + b.y * 5) / 41) % 11 === 0) {
        const [bx, by] = this.project(b.x - b.w / 2 + 9, b.y - b.h / 2, 14);
        glow(c, bx, by, 19 * u, 12 * u, '#ffffff83');
        glow(c, bx, by, 2 * u, 11 * u, '#ffffffbf');
        glow(c, bx, by, 23 * u, 2 * u, '#ffffffda');
      }
    }
    this.version = board.revision;
  }

  private paddle(board: Board) {
    const c = this.c,
      u = this.unit,
      y = PADDLE_Y;
    const [cx, cy] = this.project(board.paddle, y);
    const w = ((this.w * 0.9 * board.width) / W) * this.scale(y);
    c.save();
    c.translate(cx, cy);
    glow(c, 0, u * 27, w * 0.78, 60 * u, '#13cfff64');
    glow(c, 0, u * 22, w * 0.68, 19 * u, '#01eaffaa');
    c.scale(w / 190, Math.max(0.5, u));
    const profile: XY[] = [
      [-95, 1],
      [-84, -16],
      [84, -16],
      [95, 1],
      [88, 13],
      [-88, 13],
    ];
    path(c, profile, gradient(c, 0, -16, 0, 13, '#e8feff', '#5076c1', '#0b1033', '#0e0630'), '#8adcff', 2);
    path(
      c,
      [
        [-79, -15],
        [79, -15],
        [69, -4],
        [-69, -4],
      ],
      gradient(c, 0, -15, 0, -4, '#ffffff', '#40faff', '#099dff'),
      '#eeffff',
      1.5,
    );
    path(
      c,
      [
        [-69, 1],
        [69, 1],
        [65, 9],
        [-65, 9],
      ],
      '#00e7ff',
      '#18beff',
      2,
    );
    path(
      c,
      [
        [-68, 2],
        [68, 2],
      ],
      undefined,
      '#efffff',
      3,
    );
    for (let side = 0; side < 2; side++) {
      c.scale(-1, 1);
      path(
        c,
        [
          [65, -16],
          [84, -16],
          [95, 1],
          [88, 13],
          [68, 13],
          [74, 1],
        ],
        gradient(c, 0, -16, 0, 13, '#fafaff', '#7b98e1', '#282b67', '#5266aa'),
        '#cce7ff',
        1.4,
      );
      path(
        c,
        [
          [81, 0],
          [75, -13],
          [82, -13],
          [90, 0],
          [85, 9],
          [77, 9],
        ],
        '#ff168d',
        '#ff8fe8',
        1,
      );
    }
    c.restore();
  }

  private windowRim(board: Board, dt: number) {
    const c = this.c,
      edge = board.edge!;
    const [x, cy] = this.project(edge.x, edge.y, R);
    const y = cy + this.radius(edge.y);
    const width = this.project(edge.x + edge.width, edge.y)[0] - x;
    const left = x - width / 2,
      right = x + width / 2;
    this.pulse = Math.max(0, this.pulse - dt * 3.4);
    c.save();
    c.lineCap = 'round';
    const high = edge.y <= DOUBLE_Y;
    const tint = high ? '#ff308f' : '#03dfff';
    const markerY = this.project(0, DOUBLE_Y, R)[1] + this.radius(DOUBLE_Y);
    c.font = '900 ' + Math.max(11, 14 * this.unit) + 'px Orbitron,sans-serif';
    c.textBaseline = 'middle';
    c.fillStyle = high ? '#ffdfef' : '#ff80c2';
    for (const side of [-1, 1]) {
      const rail = this.project(side < 0 ? 0 : W, DOUBLE_Y)[0];
      c.textAlign = side < 0 ? 'left' : 'right';
      path(
        c,
        [
          [rail, markerY],
          [rail - side * 17, markerY],
        ],
        undefined,
        '#ff308f',
        3,
      );
      c.fillText('2×', rail - side * 21, markerY);
    }
    c.textAlign = 'left';
    // When a ball has passed the bricks, project its next crossing of this
    // height. A reflected path accounts for ricochets along the side rails.
    for (const b of board.balls) {
      if (b.vy <= 0 || b.y >= edge.y || b.y < 380 || edge.y > H) continue;
      const distance = edge.y - b.y;
      const steps = Math.ceil(distance / 21);
      const span = W - 2 * R;
      for (let i = 1; i <= steps; i++) {
        const dy = (distance * i) / steps;
        const unfolded = b.x - R + (dy * b.vx) / b.vy;
        const bx = R + span - Math.abs((((unfolded % (2 * span)) + 2 * span) % (2 * span)) - span);
        const [px, py] = this.project(bx, b.y + dy, R);
        if (i < steps) disc(c, px, py, 1.4, '#abefff88');
        else {
          const hit = px >= left && px <= right;
          const color = hit ? '#53fff6' : '#ff438f';
          glow(c, px, y - 6, 24, 22, color + 'ae');
          path(
            c,
            [
              [px - 6, y - 12],
              [px, y - 6],
              [px + 6, y - 12],
            ],
            undefined,
            color,
            2.5,
          );
          if (!hit)
            path(
              c,
              [
                [px - 14, y - 2],
                [px + 14, y - 2],
              ],
              undefined,
              color,
              2,
            );
        }
      }
    }
    if (edge.y >= 0 && edge.y <= H) {
      c.shadowColor = tint;
      c.shadowBlur = 16;
      path(
        c,
        [
          [left, y - 3],
          [right, y - 3],
        ],
        undefined,
        tint,
        6,
      );
      path(
        c,
        [
          [left, y - 3],
          [right, y - 3],
        ],
        undefined,
        '#f0ffff',
        2,
      );
      for (const direction of [-1, 1]) {
        const end = x + (direction * width) / 2;
        path(
          c,
          [
            [end, y - 14],
            [end, y - 3],
            [end - 16 * direction, y - 3],
          ],
          undefined,
          '#ff47c3',
          4,
        );
      }
      c.shadowColor = '#ffb900';
      path(
        c,
        [
          [x - width * 0.11, y - 3],
          [x + width * 0.11, y - 3],
        ],
        undefined,
        '#ffda55',
        5,
      );
      if (board.slow > 0 || high) {
        c.shadowBlur = 0;
        c.fillStyle = '#d5baff';
        c.font = 'bold 12px system-ui';
        c.fillText(
          (high ? '2×  ' : '') + (board.slow > 0 ? 'SLOW  ' + Math.ceil(board.slow) + 's' : ''),
          left + 10,
          y - 19,
        );
      }
      if (this.pulse > 0 && !this.reduced) {
        c.globalAlpha = this.pulse;
        glow(c, x, y, width * 0.7, 65, '#78faffaa');
        path(
          c,
          [
            [left, y - 3],
            [right, y - 3],
          ],
          undefined,
          'white',
          6,
        );
      }
    }
    c.restore();
  }

  effect(cue: Cue, pos: Point, color = 3, points?: number) {
    if (cue === 'perfect' || cue === 'bounce') this.pulse = 1;
    const n = this.reduced ? 0 : cue === 'blast' ? 32 : points ? 14 : 5;
    for (let i = 0; i < n; i++) {
      this.pieces.push({
        ...pos,
        z: 14,
        vx: (Math.random() - 0.5) * 540,
        vy: (Math.random() - 0.5) * 490,
        vz: Math.random() * 330,
        age: 0,
        color: colors[color][i % 4 ? 0 : 1],
      });
    }
    if (cue !== 'wall' && cue !== 'bounce') {
      const labels = {
        perfect: 'PERFECT +250',
        slow: 'SLOW MOTION',
        wide: 'WIDE PADDLE',
        split: 'MULTIBALL',
        shield: 'SHIELD',
      };
      const label = cue in labels ? labels[cue as keyof typeof labels] : '+' + points;
      this.pieces.push({ ...pos, z: 35, vx: 0, vy: -85, vz: 0, age: 0, color: '#ffffff', label });
    }
  }

  draw(board: Board, dt: number, idle: number) {
    if (this.world !== board) {
      this.pieces = [];
      this.world = board;
      this.version = -1;
    }
    const c = this.c,
      u = this.unit;
    c.clearRect(0, 0, this.w, this.h);
    c.drawImage(this.field, 0, 0, this.w, this.h);
    if (!this.reduced) {
      this.time += dt;
      const t = (this.time * 0.24) % 1;
      const depth = H * (1 - t);
      const intensity = Math.sin(Math.PI * t);
      for (const edge of [-18, W + 18]) {
        const [rx, ry] = this.project(edge, depth, 25);
        c.save();
        c.globalAlpha = intensity;
        c.translate(rx, ry);
        c.rotate((edge < 0 ? 1 : -1) * Math.atan((this.tilt * this.w * 0.518) / this.h));
        glow(c, 0, 0, 18 * u, 54 * u, '#7bcfff8f');
        glow(c, 0, 0, 4 * u, 38 * u, '#ffffff');
        c.restore();
      }
    }
    if (this.version !== board.revision) this.buildBlocks(board);
    c.drawImage(this.blocks, 0, 0, this.w, this.h);
    if (board.shield) path(c, [this.project(0, H), this.project(W, H)], undefined, '#22ffdc', 6 * u);
    if (board.edge) this.windowRim(board, dt);
    else this.paddle(board);
    for (const drop of board.drops) {
      const [x, y] = this.project(drop.x, drop.y, 14);
      const color = { slow: '#bd91ff', split: '#ff439c', wide: '#1aebff', shield: '#44ffac' }[drop.kind];
      glow(c, x, y, 42 * u, 42 * u, color);
      disc(c, x, y, 19 * u, '#ffffff');
      disc(c, x, y, 17 * u, color);
      c.fillStyle = '#10082a';
      c.textAlign = 'center';
      c.font = 'bold ' + 20 * u + 'px sans-serif';
      c.fillText({ slow: 'Ⅱ', split: '×3', wide: '↔', shield: 'S' }[drop.kind], x, y + 7 * u);
    }
    for (const b of board.balls) {
      const r = this.radius(b.y);
      const [x, y] = this.project(b.x, b.y, R + (this.reduced ? 0 : 4 * idle));
      b.trail.forEach((v, i) => {
        const [tx, ty] = this.project(v.x, v.y, R);
        disc(
          c,
          tx,
          ty,
          r * (1 - i / 18),
          (b.doubled ? 'rgba(255,55,145,' : 'rgba(93,200,255,') + (0.38 - i * 0.02) + ')',
        );
      });
      glow(c, x, y, r * 4.2, r * 4.2, b.doubled ? '#ff2489bf' : '#02bfff9a');
      glow(c, x, y, r * 2, r * 2, b.doubled ? '#ff498f' : '#5cecff');
      const orb = c.createRadialGradient(x - r * 0.28, y - r * 0.31, 0, x, y, r);
      orb.addColorStop(0, '#ffffff');
      orb.addColorStop(0.63, '#f5ffff');
      orb.addColorStop(1, b.doubled ? '#ff97c6' : '#7cecff');
      disc(c, x, y, r, orb);
    }
    this.pieces = this.pieces.filter((piece) => {
      piece.age += dt;
      piece.x += dt * piece.vx;
      piece.y += dt * piece.vy;
      if (!piece.label) {
        piece.z += dt * piece.vz;
        piece.vz -= dt * 1100;
      }
      const [x, y] = this.project(piece.x, piece.y, piece.z);
      const life = 1 - piece.age / (piece.label ? 0.82 : 0.48);
      if (life <= 0) return false;
      c.save();
      c.globalAlpha = Math.min(1, life * 2);
      c.fillStyle = piece.color;
      if (piece.label) {
        c.textAlign = 'center';
        c.font = '900 ' + Math.max(12, 17 * u) + 'px Orbitron,sans-serif';
        c.shadowBlur = 4;
        c.shadowColor = '#090312';
        c.fillText(piece.label, x, y);
      } else {
        c.translate(x, y);
        c.rotate((piece.age * piece.vx) / 7);
        c.fillRect(-4 * u, -3 * u, 9 * u * life, 7 * u * life);
      }
      c.restore();
      return true;
    });
  }
}
