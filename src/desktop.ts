import type { RectTop } from './projection';

interface Frame {
  screenX: number;
  screenY: number;
  outerWidth: number;
  outerHeight: number;
  innerWidth: number;
  innerHeight: number;
}

export interface Origin {
  left: number;
  top: number;
  zoom: number;
}

// screenX/Y refer to the outside of the browser. Mouse coordinates also give
// us the actual content origin, including bookmarks, sidebars and window trim.
export class Desktop {
  private trim?: Origin;
  private sample?: { x: number; y: number; screenX: number; screenY: number };
  private zoom?: number;

  reset() {
    this.trim = undefined;
    this.sample = undefined;
    this.zoom = undefined;
  }

  calibrate(frame: Frame, event: MouseEvent) {
    const { clientX: x, clientY: y } = event;
    const screenX = event.screenX - frame.screenX;
    const screenY = event.screenY - frame.screenY;
    const prev = this.sample;
    if (!prev) this.sample = { x, y, screenX, screenY };
    else if (!this.zoom && Math.abs(prev.x - x) > 160) {
      // Browser zoom can put screen and client pixels in different units.
      const ratio = (screenX - prev.screenX) / (x - prev.x);
      if (ratio >= 0.25 && ratio <= 5) this.zoom = Math.round(ratio * 100) / 100;
    }
    const zoom = this.zoom ?? this.origin(frame).zoom;
    this.trim = { left: screenX - x * zoom, top: screenY - y * zoom, zoom };
  }

  origin(frame: Frame): Origin {
    const { screenX, screenY, outerWidth, outerHeight, innerWidth, innerHeight } = frame;
    // Until a pointer sample arrives, use reported window dimensions.
    const zoom = innerWidth > outerWidth + 2 && outerWidth > 0 ? outerWidth / innerWidth : 1;
    const border = Math.max(0, Math.min(8, (outerWidth - innerWidth * zoom) / 2));
    const trim = this.trim ?? {
      left: border,
      top: Math.max(0, outerHeight - innerHeight * zoom - border),
      zoom,
    };
    return { left: screenX + trim.left, top: screenY + trim.top, zoom: trim.zoom };
  }
}

export function relativeTop(origin: Origin, canvas: RectTop, popup: RectTop): RectTop {
  return {
    left: (popup.left - origin.left) / origin.zoom - canvas.left,
    top: (popup.top - origin.top) / origin.zoom - canvas.top,
    width: popup.width / origin.zoom,
  };
}
