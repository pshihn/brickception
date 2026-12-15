export type Context = CanvasRenderingContext2D;
export type XY = [number, number];
export type Paint = string | CanvasGradient;

export function gradient(c: Context, x: number, y: number, x2: number, y2: number, ...colors: string[]) {
  const g = c.createLinearGradient(x, y, x2, y2);
  colors.forEach((color, i) => g.addColorStop(i / (colors.length - 1), color));
  return g;
}

export function path(c: Context, points: XY[], fill?: Paint, stroke?: Paint, width = 1) {
  c.beginPath();
  for (const [x, y] of points) c.lineTo(x, y);
  if (fill) {
    c.closePath();
    c.fillStyle = fill;
    c.fill();
  }
  if (stroke) {
    c.lineWidth = width;
    c.strokeStyle = stroke;
    c.stroke();
  }
}

export function disc(c: Context, x: number, y: number, r: number, paint: Paint) {
  c.fillStyle = paint;
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  c.fill();
}

export function glow(c: Context, x: number, y: number, rx: number, ry: number, color: string) {
  c.save();
  c.translate(x, y);
  c.scale(rx, ry);
  const g = c.createRadialGradient(0, 0, 0, 0, 0, 1);
  g.addColorStop(0, color);
  g.addColorStop(1, color.slice(0, 7) + '00');
  c.fillStyle = g;
  c.fillRect(-1, -1, 2, 2);
  c.restore();
}

export function size(canvas: HTMLCanvasElement, w: number, h: number) {
  const dpr = Math.min(devicePixelRatio, 2);
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  const c = canvas.getContext('2d')!;
  c.scale(dpr, dpr);
  return c;
}
