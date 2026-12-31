/**
 * Centralized procedural Web Audio synthesizer for NEXORA PARTY.
 * Original royalty-free sound synthesis respecting browser autoplay rules.
 */
class NexoraAudioManager {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private volume = 0.65;
  private muted = false;
  private musicEnabled = false;
  private musicTimer: number | null = null;
  private musicStep = 0;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : this.volume;
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  unlock(): void {
    this.ensureContext();
  }

  setVolume(v: number): void {
    this.volume = Math.max(0, Math.min(1, v));
    if (this.masterGain) {
      this.masterGain.gain.value = this.muted ? 0 : this.volume;
    }
  }

  getVolume(): number {
    return this.volume;
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain) {
      this.masterGain.gain.value = this.muted ? 0 : this.volume;
    }
  }

  isMuted(): boolean {
    return this.muted;
  }

  startMenuMusic(): void {
    if (this.musicEnabled) return;
    this.musicEnabled = true;
    const scale = [261.63, 329.63, 392.0, 493.88, 392.0, 329.63, 293.66, 349.23];
    this.musicTimer = window.setInterval(() => {
      if (!this.musicEnabled || this.muted || !this.ctx || this.ctx.state !== 'running') return;
      const freq = scale[this.musicStep % scale.length];
      this.musicStep += 1;
      this.playTone(freq * 0.5, 0.28, 'triangle', 0.08);
    }, 360);
  }

  stopMenuMusic(): void {
    this.musicEnabled = false;
    if (this.musicTimer !== null) {
      clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }

  playTone(freq: number, durationSec: number, type: OscillatorType = 'sine', gainLevel = 0.22): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || this.muted) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    g.gain.setValueAtTime(0.001, now);
    g.gain.exponentialRampToValueAtTime(gainLevel, now + 0.015);
    g.gain.exponentialRampToValueAtTime(0.001, now + durationSec);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + durationSec + 0.02);
  }

  playMelody(notes: number[], bpm = 120): void {
    const stepMs = Math.round((60 / bpm) * 500);
    notes.forEach((freq, idx) => {
      window.setTimeout(() => {
        this.playTone(freq, 0.24, 'sawtooth', 0.16);
      }, idx * stepMs);
    });
  }

  playSfx(name: string): void {
    switch (name) {
      case 'tap':
      case 'click':
        this.playTone(540, 0.06, 'sine', 0.14);
        break;
      case 'connect':
        this.playTone(523.25, 0.1, 'triangle', 0.18);
        window.setTimeout(() => this.playTone(783.99, 0.14, 'triangle', 0.2), 70);
        break;
      case 'score':
        this.playTone(587.33, 0.09, 'triangle', 0.22);
        window.setTimeout(() => this.playTone(880, 0.16, 'triangle', 0.22), 75);
        break;
      case 'jump':
        this.playTone(320, 0.11, 'square', 0.12);
        window.setTimeout(() => this.playTone(510, 0.11, 'square', 0.12), 50);
        break;
      case 'boost':
        this.playTone(330, 0.15, 'sawtooth', 0.15);
        window.setTimeout(() => this.playTone(660, 0.2, 'sawtooth', 0.16), 80);
        break;
      case 'laser':
        this.playTone(860, 0.08, 'sawtooth', 0.12);
        break;
      case 'hit':
        this.playTone(135, 0.14, 'sawtooth', 0.24);
        break;
      case 'victory':
        [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
          window.setTimeout(() => this.playTone(f, 0.22, 'triangle', 0.22), i * 95);
        });
        break;
      case 'defeat':
        [392.0, 349.23, 293.66, 220.0].forEach((f, i) => {
          window.setTimeout(() => this.playTone(f, 0.22, 'sawtooth', 0.16), i * 110);
        });
        break;
      case 'note_0':
        this.playTone(261.63, 0.18, 'triangle', 0.24);
        break;
      case 'note_1':
        this.playTone(329.63, 0.18, 'triangle', 0.24);
        break;
      case 'note_2':
        this.playTone(392.0, 0.18, 'triangle', 0.24);
        break;
      case 'note_3':
        this.playTone(523.25, 0.18, 'triangle', 0.24);
        break;
      case 'drum_kick':
        this.playTone(95, 0.16, 'sine', 0.35);
        break;
      case 'drum_snare':
        this.playTone(220, 0.1, 'square', 0.2);
        break;
      case 'drum_hihat':
        this.playTone(1200, 0.05, 'triangle', 0.15);
        break;
      case 'drum_crash':
        this.playTone(880, 0.26, 'sawtooth', 0.16);
        break;
      default:
        this.playTone(440, 0.08, 'sine', 0.14);
        break;
    }
  }
}

export const audioManager = new NexoraAudioManager();
