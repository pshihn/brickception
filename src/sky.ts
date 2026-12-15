import { disc, glow, gradient, path, size, type Context, type XY } from './graphics';

function planet(c: Context, x: number, y: number, r: number) {
  c.save();
  c.translate(x, y);
  c.rotate(-0.36);
  glow(c, 0, 0, r * 2.5, r * 2.5, '#824bff60');
  function ring(front: boolean) {
    for (let i = 0; i < 20; i++) {
      c.beginPath();
      c.ellipse(0, 0, r * (1.46 + 0.04 * i), r * (0.23 + 0.006 * i), 0, 0, Math.PI, !front);
      c.strokeStyle = ['#ab76ff66', '#b595ff1a', '#ff92fa37', '#815aff80', '#f7ddff9a'][i % 5];
      c.lineWidth = i === 14 ? 1.2 : 0.5;
      c.stroke();
    }
  }
  ring(false);
  const shade = c.createRadialGradient(r * 0.33, r * 0.36, 0.15 * r, r * 0.18, r * 0.28, r * 1.3);
  ['#241050', '#301361', '#512398', '#924be1', '#ff91fc', '#ffecfc'].forEach((v, i) =>
    shade.addColorStop([0, 0.57, 0.78, 0.91, 0.98, 1][i], v),
  );
  disc(c, 0, 0, r, shade);
  c.save();
  c.clip();
  for (let i = -r; i < r; i += 1.6) {
    c.beginPath();
    c.ellipse(0, i, r * 1.6, 0.23 * r, 0, 0, Math.PI);
    c.strokeStyle = i % 6 < 1 ? '#ae77ff14' : '#1609481f';
    c.stroke();
  }
  c.restore();
  ring(true);
  c.restore();
}

function sun(c: Context, x: number, y: number, r: number) {
  glow(c, x, y, 3 * r, 3 * r, '#ff258992');
  glow(c, x, y, 1.6 * r, 1.6 * r, '#ff493db5');
  c.save();
  c.beginPath();
  c.arc(x, y, r, 0, 2 * Math.PI);
  c.clip();
  c.fillStyle = gradient(c, 0, y - r, 0, y + r, '#fffbb2', '#ffba53', '#ff6565', '#ff1b76', '#ff119e');
  c.fillRect(x - r, y - r, 2 * r, 0.73 * r);
  for (let i = 0; i < 11; i++) {
    c.fillRect(x - r, y + r * (-0.256 + i * 0.12), 2 * r, r * (0.102 - i * 0.009));
  }
  c.restore();
}

export function landscape(canvas: HTMLCanvasElement) {
  const w = innerWidth,
    h = innerHeight,
    horizon = h * 0.553;
  const compact = w / h < 1;
  const c = size(canvas, w, h);
  let seed = 91;
  function rand() {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  }
  c.fillStyle = gradient(
    c,
    0,
    0,
    0,
    horizon,
    '#06051c',
    '#10082f',
    '#231051',
    '#522089',
    '#b12d9e',
    '#ff588f',
  );
  c.fillRect(0, 0, w, horizon);
  glow(c, 0.84 * w, 0.41 * h, 0.41 * w, 0.4 * h, '#5026ff78');
  glow(c, 0.07 * w, 0.42 * h, 0.33 * w, 0.25 * h, '#ff398a8f');
  // Wisps and clusters of distant stars along a diagonal band.
  c.globalCompositeOperation = 'lighter';
  for (let i = 0; i < (compact ? 60 : 250); i++) {
    const x = rand() * w;
    const y = h * (0.38 - (x / w) * 0.31 + 0.11 * (rand() + rand() + rand() - 1.5));
    const r = h * (0.02 + rand() * 0.09);
    glow(c, x, y, r * 1.6, r, i % 2 ? '#38119208' : '#72118306');
  }
  for (let i = 0; i < (w * h) / 520; i++) {
    const x = rand() * w,
      y = rand() * horizon,
      r = 0.2 + Math.pow(rand(), 7) * 1.05;
    c.globalAlpha = (0.25 + 0.75 * rand()) * (1 - (0.85 * y) / horizon);
    disc(c, x, y, r, i % 3 ? '#eef3ff' : '#cb96ff');
    if (r > 1.12) {
      glow(c, x, y, 7, 7, '#ac79ff99');
      if (i % 3 === 0) {
        glow(c, x, y, 1, 7, '#ffffff');
        glow(c, x, y, 5, 1, '#ffffff');
      }
    }
  }
  c.globalAlpha = 1;
  if (!compact)
    for (const [u, v, len] of [
      [0.055, 0.24, 75],
      [0.194, 0.154, 46],
      [0.78, 0.21, 100],
      [0.959, 0.148, 41],
    ]) {
      const x = u * w,
        y = v * h;
      path(
        c,
        [
          [x, y],
          [x + len, y - len * 0.42],
        ],
        undefined,
        gradient(c, x, y, x + len, y - len * 0.42, '#ffe6ff', '#be75ff66', '#862fff00'),
        1.3,
      );
      glow(c, x, y, 4, 4, '#ffeaff');
    }
  c.globalCompositeOperation = 'source-over';
  const r = Math.min(0.104 * h, 0.079 * w);
  if (!compact) {
    planet(c, w * 0.889, h * 0.278, r * 0.46);
    sun(c, w * 0.118, h * 0.405, r);
  }
  // Triangulated mountain ranges. Each row is a nearer contour of the same ridge.
  for (let layer = 0; layer < 3; layer++) {
    const count = Math.ceil(w / 24);
    let prev: XY[] = [];
    let jitter = 0;
    for (let i = 0; i <= count; i++) {
      const u = i / count;
      jitter = 0.57 * jitter + (rand() - 0.5) * 0.044;
      const peak =
        0.06 + 0.032 * Math.cos(30 * u + layer * 2) + 0.018 * Math.sin(62 * u + layer * 3) + jitter;
      const rise =
        0.065 * Math.exp(-(((u - 0.936) * 18) ** 2)) + 0.048 * Math.exp(-(((u - 0.025) * 22) ** 2));
      prev.push([u * w, horizon - h * (peak + rise + 0.04 - 0.036 * layer)]);
    }
    const ridge = [...prev];
    path(c, [[0, horizon], ...prev, [w, horizon]], ['#8d39ac', '#4e217d', '#1c1052'][layer]);
    for (let row = 1; row <= 6; row++) {
      const next: XY[] = prev.map(([x, y], i) => [
        i && i < count ? x + (rand() - 0.5) * 18 : x,
        y + ((horizon - y) / (7 - row)) * (row === 6 ? 1 : 0.6 + rand() * 0.8),
      ]);
      for (let i = 0; i < count; i++) {
        const lit = (prev[i + 1][1] - prev[i][1]) * (i / count < 0.12 ? 1 : -1);
        for (const tri of [
          [prev[i], prev[i + 1], next[i]],
          [next[i], prev[i + 1], next[i + 1]],
        ]) {
          const light = Math.max(7, 37 - layer * 13 + rand() * 4 + Math.min(12, lit * 0.47) - row * 0.75);
          path(
            c,
            tri,
            `hsl(${265 + layer * -6 + rand() * 12} 68% ${light}%)`,
            layer === 2 ? '#9545ff55' : '#ff8de51c',
            0.65,
          );
        }
      }
      prev = next;
    }
    path(c, ridge, undefined, layer === 2 ? '#ed68ffaf' : '#ffa2dc90', 1.1);
  }
  c.fillStyle = gradient(c, 0, horizon, 0, h, '#4d156b', '#1c0b45', '#0d0829', '#070517', '#050414');
  c.fillRect(0, horizon, w, h);
  const lines = gradient(c, 0, horizon, 0, h, '#f659f883', '#b125ff74', '#8d27f64d', '#6816b92a');
  for (let i = -52; i <= 52; i++) {
    path(
      c,
      [
        [w / 2 + i * w * 0.015, horizon],
        [w / 2 + i * w * 0.122, h],
      ],
      undefined,
      lines,
      1.1,
    );
  }
  for (let i = 1; i < 23; i++) {
    const y = horizon + h * 0.011 * (1.282 ** i - 1);
    path(
      c,
      [
        [0, y],
        [w, y],
      ],
      undefined,
      lines,
      1.1,
    );
  }
  glow(c, 0.125 * w, horizon, 0.28 * w, h * 0.08, '#ff34cf90');
  glow(c, 0.91 * w, horizon, 0.29 * w, h * 0.068, '#bd32ff80');
  path(
    c,
    [
      [0, horizon],
      [w, horizon],
    ],
    undefined,
    '#ff8dfd',
    1.5,
  );
  for (let i = 0; i < w / 22; i++) {
    const x = rand() * w,
      y = horizon + rand() * (h - horizon);
    if (y > h * 0.92 && x > w * 0.22 && x < w * 0.78) continue;
    glow(c, x, y, 3, 3, '#ce50ffb0');
    disc(c, x, y, 0.8, '#ff98ff');
  }
}
