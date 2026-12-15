import { Renderer } from './render';
import { W, type Board } from './game';

interface Controls {
  move: (x: number) => void;
  action: () => void;
  key: (e: KeyboardEvent) => void;
  up: (e: KeyboardEvent) => void;
  blur: () => void;
}

// A single owner for physics means both windows pause, score and serve on the same tick.
export class PaddleWindow {
  readonly renderer: Renderer;
  private lastX: number;
  private label: HTMLElement;
  private button: HTMLButtonElement;

  static open(controls: Controls) {
    const width = Math.round(Math.min(380, Math.max(280, screen.availWidth * 0.225)));
    const height = Math.round(width * 0.82);
    const left = screen.availWidth - width - 12;
    const top = screen.availHeight - height - 105;
    const win = window.open(
      '',
      '_blank',
      `popup=yes,width=${width},height=${height},left=${left},top=${top}`,
    );
    if (!win || win.closed) return;
    return new PaddleWindow(win, controls);
  }

  private constructor(
    readonly win: Window,
    private controls: Controls,
  ) {
    this.lastX = win.screenX;
    const doc = win.document;
    doc.title = 'Brickception • Paddle window';
    doc.body.innerHTML = `
      <style>
        body{margin:0;background:radial-gradient(ellipse at top,#331453,#07051f);color:white;
          display:grid;grid-template-rows:14% 72% 14%;height:100dvh;text-align:center;
          font:bold clamp(10px,4vh,16px) system-ui;user-select:none}
        span,button{margin:auto}
        span{letter-spacing:.06em;color:#52faff}
        canvas{width:96%;height:100%;margin:auto;touch-action:none}
        button{border:0;background:none;color:white;font:inherit;cursor:pointer}
      </style>
      <span></span><canvas aria-label="Second game board"></canvas><button></button>`;
    this.label = doc.querySelector('span')!;
    this.button = doc.querySelector('button')!;
    const canvas = doc.querySelector('canvas')!;
    this.renderer = new Renderer(canvas);
    this.button.onclick = controls.action;
    canvas.onpointermove = (e) => controls.move(this.renderer.pointer(e.clientX));
    canvas.onpointerdown = (e) => {
      canvas.setPointerCapture(e.pointerId);
      controls.move(this.renderer.pointer(e.clientX));
    };
    win.onkeydown = controls.key;
    win.onkeyup = controls.up;
    win.onblur = controls.blur;
    win.onresize = () => this.renderer.resize();
  }

  connected() {
    // The player can close, reload or navigate the standalone window.
    try {
      return !this.win.closed && this.label.ownerDocument === this.win.document && this.label.isConnected;
    } catch {
      return false;
    }
  }

  track() {
    const x = this.win.screenX;
    if (x !== this.lastX) {
      this.lastX = x;
      const left = (screen as Screen & { availLeft?: number }).availLeft ?? 0;
      this.controls.move((W * (x - left)) / Math.max(1, screen.availWidth - this.win.outerWidth));
    }
  }

  draw(board: Board, dt: number, idle: number, lives: number, action: string) {
    this.renderer.draw(board, dt, idle);
    const label = board.clear ? 'BOARD CLEAR!' : `PADDLE WINDOW   •   ${lives} ♥`;
    if (this.label.textContent !== label) this.label.textContent = label;
    if (this.button.textContent !== action) this.button.textContent = action;
  }
}
