import './style.css';
import { landscape } from './sky';
import { Renderer } from './render';
import { Board, W, H, levels, PADDLE_Y, R, interpolateEdge, type Edge } from './game';
import { PaddleWindow } from './popup';
import { Synth } from './audio';

const get = (id: string) => document.getElementById(id)!;
const canvas = get('game') as HTMLCanvasElement;
const renderer = new Renderer(canvas);
const audio = new Synth();
const dialog = document.querySelector('dialog')!;
const two = (n: number) => String(n).padStart(2, '0');
const digits = (n: number) => String(n).padStart(6, '0');
const keys = new Set<string>();

type Phase = 'ready' | 'playing' | 'paused' | 'over' | 'won';
let phase: Phase = 'ready';
let board: Board;
let mini: Board | undefined;
let popup: PaddleWindow | undefined;
let savedMini: Board | undefined;
let score = 0,
  lives = 3,
  best = 0,
  level = 0,
  target = W / 2;
let toastTimer = 0;
try {
  best = Number(localStorage.getItem('brickception-best')) || 0;
  audio.muted = localStorage.getItem('brickception-muted') === 'true';
} catch {
  /* Storage may be unavailable in private windows. */
}

function toast(text: string) {
  get('note').textContent = text;
  get('note').hidden = false;
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => (get('note').hidden = true), 3400);
}

function stats() {
  get('score').textContent = digits(score);
  get('score').title = 'Best score ' + digits(best);
  get('lives').setAttribute('aria-label', lives + ' lives');
  [...get('lives').children].forEach((heart, i) => heart.classList.toggle('lost', i >= lives));
  get('number').textContent = two(level + 1);
  get('name').textContent = levels[level].name;
  get('sky').style.filter = 'hue-rotate(' + [0, 32, -35, 68, -67, 122][level] + 'deg)';
  get('popup').setAttribute('aria-pressed', String(!!popup));
  get('start').hidden = phase !== 'ready';
  get('pauseButton').hidden = phase !== 'playing';
  get('levelButton').hidden = phase === 'playing';
}

function setPhase(next: Phase) {
  phase = next;
  keys.clear();
  stats();
}

function createBoard(small: boolean) {
  return new Board(level, small, (cue, pos, color, points) => {
    const view = small ? popup?.renderer : renderer;
    view?.effect(cue, pos, color, points);
    audio.play(cue, cue === 'brick' ? (color || 0) * 2 : 0);
    if (!small && popup && (cue === 'perfect' || cue === 'bounce')) {
      popup.flash(cue === 'perfect');
      if (cue === 'perfect' && mini && !mini.clear) mini.shield = true;
    }
    if (points) {
      score += points;
      if (score > best) {
        best = score;
        try {
          localStorage.setItem('brickception-best', String(best));
        } catch {}
      }
      stats();
    }
  });
}

function reset(index: number, advance = false) {
  dialog.close();
  level = index;
  if (!advance) {
    lives = 3;
    score = 0;
  } else lives = Math.min(3, lives + 1);
  target = W / 2;
  board = createBoard(false);
  savedMini = undefined;
  mini = popup ? createBoard(true) : undefined;
  get('message').textContent = '';
  setPhase('ready');
  popup?.win?.focus();
}

function launch() {
  if (phase !== 'ready' || dialog.open) return;
  if (popup) {
    popup.win?.focus();
    const edge = popup.measure();
    if (!canServe(edge)) {
      popup.center();
      return;
    }
    board.place(edge, true);
    mini?.move(edge.x, true);
  }
  audio.unlock();
  audio.play('launch');
  setPhase('playing');
}

type Action = [string, () => void];
function modal(title: string, tag: string, content: string, buttons: Action[], closable = true) {
  get('eyebrow').textContent = tag;
  dialog.querySelector('h2')!.textContent = title;
  get('contents').innerHTML = content;
  get('closeButton').hidden = !closable;
  get('actions').replaceChildren();
  buttons.forEach(([text, fn], i) => {
    const button = document.createElement('button');
    button.className = i === 0 ? 'primary' : 'secondary';
    button.textContent = text;
    button.onclick = fn;
    get('actions').append(button);
  });
  if (!dialog.open) dialog.showModal();
}

function dismiss() {
  if (phase === 'paused') setPhase('playing');
  dialog.close();
  popup?.win?.focus();
}

function pause() {
  if (phase !== 'playing') return;
  setPhase('paused');
  modal('Paused', levels[level].name, 'Score ' + digits(score) + ' &nbsp; • &nbsp; Best ' + digits(best), [
    ['Resume', dismiss],
    ['Restart level', () => reset(level)],
    ['Select level', chooseLevel],
  ]);
}

function end(won: boolean) {
  const final = level === levels.length - 1;
  setPhase(won ? 'won' : 'over');
  if (!dialog.open) audio.play(won ? 'win' : 'over');
  modal(
    won ? (final ? 'Arcade cleared' : 'Level clear') : 'Game over',
    'Level ' + two(level + 1) + ' • ' + levels[level].name,
    'Score ' + digits(score) + ' &nbsp; • &nbsp; Best ' + digits(best),
    [
      won
        ? final
          ? ['Play again', () => reset(0)]
          : ['Next level', () => reset(level + 1, true)]
        : ['Retry level', () => reset(level)],
      ['Select level', chooseLevel],
    ],
    false,
  );
}

function chooseLevel() {
  if (phase === 'playing') setPhase('paused');
  modal('Select level', 'Brickception', 'Start a new run with three lives.', [], true);
  levels.forEach(({ name }, index) => {
    const button = document.createElement('button');
    button.innerHTML = '<b>' + two(index + 1) + '</b>' + name + '<span>→</span>';
    if (index === level) button.className = 'selected';
    button.onclick = () => reset(index);
    get('contents').append(button);
  });
}

function help() {
  if (phase === 'playing') setPhase('paused');
  modal(
    'How to play',
    'Brickception',
    `
    <p><strong>Clear the bricks.</strong> Launch with Space or a tap. Move with the mouse, a drag, or ← and →. Catch the ball near a paddle edge to send it sideways. Press P to pause.</p>
    <p><strong>Chain hits</strong> between returns for up to 5× points. Lightning bricks explode. Silver bricks take two hits.</p>
    <p><strong>Catch power-ups</strong> for extra balls (×3), a wider paddle (↔) or a one-use shield (S).</p>
    <p><strong>The window is the paddle.</strong> Drag its title bar or the mini board. Catch the big ball on the top edge. Arrow keys move the window and R recenters it. Sideways motion steers the mini paddle too.</p>
    <p><strong>Hit the gold center</strong> for 250 points and a mini shield. Catch above the pink marks for double brick points until the next return. Catch Ⅱ for slow motion. Clear both boards with shared lives. Finish the mini board first for multiball.</p>
  `,
    [['Got it', dismiss]],
  );
}

function closeModal() {
  if (phase === 'won' || phase === 'over') end(phase === 'won');
  else dismiss();
}
get('closeButton').onclick = closeModal;
dialog.oncancel = (e) => {
  e.preventDefault();
  closeModal();
};
get('help').onclick = help;
get('levelButton').onclick = get('current').onclick = chooseLevel;
get('pauseButton').onclick = pause;
get('launch').onclick = launch;

function action() {
  if (dialog.open) {
    window.focus();
  } else if (phase === 'ready') launch();
  else pause();
}
let keyboardNavigation = false;
window.addEventListener('pointerdown', () => (keyboardNavigation = false));
function key(e: KeyboardEvent) {
  if (e.code === 'Tab') keyboardNavigation = true;
  if (e.altKey || e.ctrlKey || e.metaKey) return;
  if (dialog.open) {
    if (
      (e.code === 'KeyP' || (e.view !== window && e.code === 'Escape')) &&
      !e.repeat &&
      phase === 'paused'
    ) {
      e.preventDefault();
      dismiss();
    }
    return;
  }
  if (popup && e.code === 'KeyR') {
    e.preventDefault();
    if (!e.repeat) popup.center();
  } else if (
    ['ArrowLeft', 'ArrowRight', 'KeyA', 'KeyD'].includes(e.code) ||
    (popup && ['ArrowUp', 'ArrowDown', 'KeyW', 'KeyS'].includes(e.code))
  ) {
    e.preventDefault();
    keys.add(e.code);
  } else if (e.code === 'Space' || e.code === 'KeyP' || e.code === 'Escape') {
    if (
      e.code === 'Space' &&
      keyboardNavigation &&
      e.view === window &&
      document.activeElement?.matches('button')
    )
      return;
    e.preventDefault();
    if (!e.repeat) {
      if (e.code === 'Space') launch();
      else pause();
    }
  }
}
const up = (e: KeyboardEvent) => keys.delete(e.code);
const blur = () => keys.clear();
const move = (x: number) => {
  if (!popup && !dialog.open) target = x;
};
window.onkeydown = key;
window.onkeyup = up;
window.onblur = blur;

let tapStart: number | undefined;
canvas.onpointermove = (e) => {
  if (tapStart !== undefined && Math.abs(tapStart - e.clientX) > 6) tapStart = undefined;
  move(renderer.pointer(e.clientX));
};
canvas.onpointerdown = (e) => {
  canvas.setPointerCapture(e.pointerId);
  if (phase === 'playing') popup?.win?.focus();
  move(renderer.pointer(e.clientX));
  tapStart = phase === 'ready' ? e.clientX : undefined;
};
canvas.onpointercancel = () => (tapStart = undefined);
canvas.onpointerup = () => {
  if (tapStart !== undefined && phase === 'ready') {
    tapStart = undefined;
    if (!popup) board.move(target, true);
    launch();
  }
};

function detach() {
  popup?.close();
  popup = undefined;
  target = board.paddle;
  board.place(undefined, phase === 'ready');
  document.body.classList.remove('linked', 'compact-launch', 'mini-launch');
  get('arena').style.removeProperty('--room');
  renderer.resize();
  get('launch').querySelector('span')!.textContent = 'Launch Ball';
  get('note').hidden = true;
  savedMini = mini;
  mini = undefined;
  if (board.clear && (phase === 'playing' || phase === 'ready' || phase === 'paused')) end(true);
  else if (phase === 'playing') pause();
  stats();
}

get('popup').onclick = () => {
  if (popup) {
    detach();
    return;
  }
  if (document.fullscreenElement) {
    toast('Exit fullscreen to play across windows.');
    return;
  }
  document.body.classList.add('linked');
  renderer.resize();
  popup = PaddleWindow.open(renderer, { action, key, up, blur, close: detach });
  // Wait for the actual OS window frame (including its title bar) to settle.
  const opened = popup;
  requestAnimationFrame(() => {
    if (popup !== opened || !opened.connected()) return;
    get('arena').style.setProperty('--room', opened.initialRoom() + 'px');
    renderer.resize();
    board.place(opened.measure(), phase === 'ready');
  });
  mini = savedMini ?? createBoard(true);
  board.place(popup.measure(), phase === 'ready');
  if (phase === 'playing') pause();
  get('popupHint').textContent = popup.win
    ? 'Catch the ball on the window’s top edge'
    : 'Drag the mini board to catch the ball on top';
  stats();
};
window.addEventListener('pagehide', () => {
  popup?.close();
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden) pause();
});

function icon(id: string, symbol: string, label: string) {
  const button = get(id);
  button.title = label;
  button.setAttribute('aria-label', label);
  button.querySelector('use')!.setAttribute('href', '#' + symbol);
}
function soundIcon() {
  if (audio.muted) icon('sound', 'mute', 'Enable sound');
  else icon('sound', 'volume', 'Mute sound');
}
get('sound').onclick = () => {
  audio.muted = !audio.muted;
  try {
    localStorage.setItem('brickception-muted', String(audio.muted));
  } catch {}
  audio.unlock();
  audio.play('on');
  soundIcon();
};
get('fullscreen').hidden = !document.fullscreenEnabled;
get('fullscreen').onclick = async () => {
  if (popup) return toast('Turn off Popup Mode to use fullscreen.');
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch {
    toast('Fullscreen is unavailable in this browser.');
  }
};
document.onfullscreenchange = () => {
  if (document.fullscreenElement) icon('fullscreen', 'shrink', 'Exit fullscreen');
  else icon('fullscreen', 'expand', 'Fullscreen');
};

function canServe(edge: Edge) {
  return (
    board.clear ||
    (edge.y > Math.max(0, ...board.bricks.map((b) => b.y + b.h / 2)) + 38 &&
      edge.y <= H &&
      edge.x + edge.width / 2 > R &&
      edge.x - edge.width / 2 < W - R)
  );
}

function axis(positive: string, key1: string, negative: string, key2: string) {
  return Number(keys.has(positive) || keys.has(key1)) - Number(keys.has(negative) || keys.has(key2));
}

function step(dt: number, edge?: Edge) {
  if (dialog.open) return;
  if (edge) {
    if (phase === 'ready') board.place(edge, true);
    mini?.move(edge.x, phase === 'ready');
  } else {
    const vx = axis('ArrowRight', 'KeyD', 'ArrowLeft', 'KeyA');
    if (vx) target = board.paddle + vx * dt * 950;
    board.move(target, phase === 'ready');
  }
  if (phase !== 'playing') return;
  const playingMini = mini && !mini.clear;
  const playingMain = !board.clear;
  board.step(dt, edge);
  mini?.step(dt);
  if (playingMini && mini?.clear && !board.clear) {
    board.collect({ kind: 'split', x: board.paddle, y: edge?.y ?? PADDLE_Y });
    toast('Popup cleared! Multiball bonus');
  }
  if (playingMain && board.clear && mini && !mini.clear) toast('Main board clear! Finish the popup.');
  if (board.clear && (!mini || mini.clear)) {
    end(true);
  } else if ((!board.clear && !board.balls.length) || (mini && !mini.clear && !mini.balls.length)) {
    if (--lives === 0) return end(false);
    audio.play('lost');
    board.serve();
    mini?.serve();
    if (!mini) savedMini?.serve();
    get('message').textContent = lives === 1 ? 'Last life' : 'Ball lost';
    setPhase('ready');
  }
}

function resize() {
  get('arena').style.removeProperty('--room');
  landscape(get('sky') as HTMLCanvasElement);
  renderer.resize();
  if (popup && !popup.win) popup.center();
}
window.onresize = resize;
let last = performance.now(),
  accumulator = 0;
function frame(now: number) {
  const dt = Math.max(0, Math.min((now - last) / 1000, 0.065));
  last = now;
  if (popup && !popup.connected()) detach();
  if (popup && keys.size && !dialog.open) {
    const vx = axis('ArrowRight', 'KeyD', 'ArrowLeft', 'KeyA');
    const vy = axis('ArrowDown', 'KeyS', 'ArrowUp', 'KeyW');
    if (vx || vy) popup.nudge(vx, vy, dt);
  }
  const edge = popup?.measure();
  if (edge && dialog.open) board.place(edge, false);
  const previous = board.edge;
  accumulator += dt;
  const ticks = Math.floor(accumulator * 120);
  for (let i = 1; i <= ticks; i++) {
    step(1 / 120, previous && edge ? interpolateEdge(previous, edge, i / ticks) : edge);
    accumulator -= 1 / 120;
  }
  const idle = phase === 'ready' ? Math.sin(now * 0.003) : 0;
  renderer.draw(board, dialog.open ? 0 : dt, idle);
  if (popup && mini) {
    const aligned = phase !== 'ready' || (edge && canServe(edge));
    if (phase === 'ready' && edge) {
      // If the user drags the real window over the launch button, keep
      // the waiting ball visible and use the launch button inside the popup.
      const y = renderer.project(edge.x, edge.y, R)[1] / canvas.clientHeight;
      document.body.classList.toggle('compact-launch', y < 0.675);
      document.body.classList.toggle('mini-launch', y < 0.61);
      const label = get('launch').querySelector('span')!;
      const next = aligned ? 'Launch Ball' : 'Recenter';
      if (label.textContent !== next) label.textContent = next;
    }
    const caption = dialog.open
      ? 'Return to main window'
      : phase === 'ready'
        ? aligned
          ? '▶ Launch  ·  Space'
          : '⌖ Recenter  ·  R'
        : 'Ⅱ Pause  ·  P';
    popup.draw(mini, dialog.open ? 0 : dt, idle, lives, caption);
  }
  requestAnimationFrame(frame);
}
reset(0);
soundIcon();
resize();
requestAnimationFrame(frame);
