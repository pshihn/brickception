import type { Cue } from './game';

const tones = {
  wall: [260],
  perfect: [523, 784, 1047],
  slow: [880, 660, 440],
  bounce: [350, 525],
  brick: [700],
  blast: [200, 132, 75],
  armor: [190],
  wide: [440, 660, 880],
  split: [550, 825, 1100],
  shield: [660, 990, 1320],
  launch: [330, 495, 660],
  lost: [330, 247, 165],
  win: [440, 554, 660, 880, 1108, 1320],
  over: [392, 330, 247, 165, 110],
  on: [660, 990],
};

export class Synth {
  private ctx?: AudioContext;
  muted = false;

  unlock() {
    if (this.muted || !window.AudioContext) return;
    this.ctx ??= new AudioContext();
    if (this.ctx.state === 'suspended') void this.ctx.resume();
  }

  play(cue: Cue | 'launch' | 'lost' | 'win' | 'over' | 'on', pitch = 0) {
    const ctx = this.ctx;
    if (!ctx || this.muted) return;
    const soft = cue === 'wall' || cue === 'bounce';
    const duration = soft ? 0.08 : cue === 'win' || cue === 'over' ? 0.36 : 0.18;
    tones[cue].forEach((note, i) => {
      const start = ctx.currentTime + i * duration * 0.38;
      const gain = ctx.createGain();
      const osc = ctx.createOscillator();
      osc.type = soft || cue === 'brick' ? 'sine' : 'triangle';
      osc.frequency.value = note * Math.pow(2, pitch / 12);
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(soft ? 0.046 : 0.105, start + 0.005);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
      osc.connect(gain).connect(ctx.destination);
      osc.start(start);
      osc.stop(start + duration);
    });
  }
}
