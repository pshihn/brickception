import './style.css';
import { landscape } from './sky';
import { Renderer } from './render';
import { Board, W, levels, PADDLE_Y } from './game';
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
}

function launch() {
  if (phase !== 'ready' || dialog.open) return;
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
    <p><strong>Popup Mode</strong> adds a second board on desktop. Move the popup window or use either board’s controls to steer both paddles. Clear both boards with shared lives. Finishing the popup first gives you multiball.</p>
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
    if (e.code === 'KeyP' && !e.repeat && phase === 'paused') {
      e.preventDefault();
      dismiss();
    }
    return;
  }
  if (['ArrowLeft', 'ArrowRight', 'KeyA', 'KeyD'].includes(e.code)) {
    e.preventDefault();
    keys.add(e.code);
  } else if (e.code === 'Space' || e.code === 'KeyP' || e.code === 'Escape') {
    if (e.code === 'Space' && keyboardNavigation && document.activeElement?.matches('button')) return;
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
  if (!dialog.open) target = x;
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
  move(renderer.pointer(e.clientX));
  tapStart = phase === 'ready' ? e.clientX : undefined;
};
canvas.onpointercancel = () => (tapStart = undefined);
canvas.onpointerup = () => {
  if (tapStart !== undefined && phase === 'ready') {
    tapStart = undefined;
    board.move(target, true);
    mini?.move(target, true);
    launch();
  }
};

function detach() {
  if (popup?.connected()) popup.win.close();
  popup = undefined;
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
  if (matchMedia('(pointer: coarse) and (max-width: 900px)').matches) {
    toast('Popup Mode needs two visible windows. Play on desktop to use it.');
    return;
  }
  popup = PaddleWindow.open({ move, action, key, up, blur });
  if (!popup) {
    if (phase === 'playing') pause();
    toast('Popup blocked. Allow popups for this site, then try again.');
    return;
  }
  mini = savedMini ?? createBoard(true);
  if (phase === 'playing') pause();
  toast('Clear both boards. Drag the popup window or use arrows to steer both paddles.');
  stats();
};
window.addEventListener('pagehide', () => {
  if (popup?.connected()) popup.win.close();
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

function step(dt: number) {
  if (dialog.open) return;
  const left = keys.has('ArrowLeft') || keys.has('KeyA');
  const right = keys.has('ArrowRight') || keys.has('KeyD');
  if (left !== right) target = board.paddle + (right ? 1 : -1) * dt * 950;
  board.move(target, phase === 'ready');
  mini?.move(target, phase === 'ready');
  if (phase !== 'playing') return;
  const playingMini = mini && !mini.clear;
  const playingMain = !board.clear;
  board.step(dt);
  mini?.step(dt);
  if (playingMini && mini?.clear && !board.clear) {
    board.collect({ kind: 'split', x: board.paddle, y: PADDLE_Y });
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
  landscape(get('sky') as HTMLCanvasElement);
  renderer.resize();
}
window.onresize = resize;
let last = performance.now(),
  accumulator = 0;
function frame(now: number) {
  const dt = Math.max(0, Math.min((now - last) / 1000, 0.065));
  last = now;
  if (popup && !popup.connected()) detach();
  popup?.track();
  accumulator += dt;
  while (accumulator >= 1 / 120) {
    step(1 / 120);
    accumulator -= 1 / 120;
  }
  const idle = phase === 'ready' ? Math.sin(now * 0.003) : 0;
  renderer.draw(board, dialog.open ? 0 : dt, idle);
  if (popup && mini) {
    const caption = dialog.open
      ? 'Return to main window'
      : phase === 'ready'
        ? '▶ Launch  ·  Space'
        : 'Ⅱ Pause  ·  P';
    popup.draw(mini, dialog.open ? 0 : dt, idle, lives, caption);
  }
  requestAnimationFrame(frame);
}
reset(0);
soundIcon();
resize();
requestAnimationFrame(frame);
