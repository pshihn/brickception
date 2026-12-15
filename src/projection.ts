import { H, W, R, type Edge } from './game.ts';
import type { XY } from './graphics';

export interface RectTop {
  left: number;
  top: number;
  width: number;
}

// Coordinates here are CSS pixels relative to the canvas. The backing-store
// resolution (including Retina scaling) never enters window hit testing.
export class Projection {
  protected w = 0;
  protected h = 0;
  protected unit = 1;
  protected tilt = 0;

  fit(width: number, height: number) {
    this.w = width;
    this.h = height;
    this.unit = Math.min(width / 1080, height / 590);
    this.tilt = Math.min(0.32, (0.205 * width) / height);
  }

  protected scale(y: number) {
    return (1 - this.tilt) / (1 - (this.tilt * y) / H);
  }

  project(x: number, y: number, z = 0): XY {
    const s = this.scale(y);
    return [
      this.w * (0.5 + 0.9 * (x / W - 0.5) * s),
      this.h * (0.055 + ((0.9 * y) / H) * s) - z * this.unit * s,
    ];
  }

  radius(y: number) {
    return Math.max(this.w < 550 ? 6 : 8, R * this.unit * this.scale(y) * 1.1);
  }

  // Invert the projection at the *bottom* of the visible orb, including the
  // minimum radius on small screens. A high window spans more world units.
  edge({ left, top, width }: RectTop): Edge {
    let lo = -H,
      hi = H * 1.3;
    for (let i = 0; i < 22; i++) {
      const y = (lo + hi) / 2;
      if (this.project(0, y, R)[1] + this.radius(y) < top) lo = y;
      else hi = y;
    }
    const y = (lo + hi) / 2;
    const pixelsPerUnit = (this.w * 0.9 * this.scale(y)) / W;
    return { x: W / 2 + (left + width / 2 - this.w / 2) / pixelsPerUnit, y, width: width / pixelsPerUnit };
  }
}
