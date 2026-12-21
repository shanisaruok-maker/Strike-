import type { GameSettings } from './types';

/**
 * Procedural Web Audio synthesizer for TYPE STRIKE.
 * Zero external files required — works 100% offline.
 */
export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterMusicGain: GainNode | null = null;
  private masterSfxGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private musicVolume = 0.45;
  private sfxVolume = 0.72;
  private muted = false;
  private musicTimer: number | null = null;
  private musicStep = 0;
  private musicActive = false;
  private currentIntensity = 1;

  public applySettings(settings: Pick<GameSettings, 'musicVolume' | 'sfxVolume' | 'muted'>): void {
    this.musicVolume = settings.musicVolume;
    this.sfxVolume = settings.sfxVolume;
    this.muted = settings.muted;
    this.updateGains();
  }

  public unlock(): void {
    if (typeof window === 'undefined') return;
    if (
      !this.ctx &&
      typeof navigator !== 'undefined' &&
      'userActivation' in navigator &&
      !(navigator as Navigator & { userActivation: { hasBeenActive: boolean } }).userActivation.hasBeenActive
    ) {
      return;
    }
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterMusicGain = this.ctx.createGain();
      this.masterSfxGain = this.ctx.createGain();
      this.masterMusicGain.connect(this.ctx.destination);
      this.masterSfxGain.connect(this.ctx.destination);
      this.buildNoiseBuffer();
      this.updateGains();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    if (this.musicActive && this.musicTimer === null) {
      this.ensureMusicTimer();
    }
  }

  private buildNoiseBuffer(): void {
    if (!this.ctx) return;
    const len = Math.floor(this.ctx.sampleRate * 0.6);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buf;
  }

  private updateGains(): void {
    if (!this.ctx || !this.masterMusicGain || !this.masterSfxGain) return;
    const now = this.ctx.currentTime;
    const musicTarget = this.muted ? 0 : this.musicVolume * 0.22;
    const sfxTarget = this.muted ? 0 : this.sfxVolume * 0.42;
    this.masterMusicGain.gain.setTargetAtTime(musicTarget, now, 0.04);
    this.masterSfxGain.gain.setTargetAtTime(sfxTarget, now, 0.02);
  }

  public setIntensity(level: number): void {
    this.currentIntensity = Math.max(1, Math.min(4, level));
  }

  public startMusic(): void {
    this.musicActive = true;
    this.unlock();
    if (!this.ctx || this.musicTimer !== null) return;
    this.ensureMusicTimer();
  }

  private ensureMusicTimer(): void {
    if (!this.ctx || this.musicTimer !== null) return;

    // Deep space D-minor pentatonic arpeggio + sub pulse
    const bassNotes = [73.42, 73.42, 58.27, 65.41]; // D2, D2, Bb1, C2
    const arpNotes = [
      293.66, 349.23, 440.0, 523.25, 440.0, 349.23, 329.63, 293.66,
      233.08, 293.66, 349.23, 440.0, 392.0, 349.23, 329.63, 261.63,
    ];

    const tick = () => {
      if (!this.musicActive || !this.ctx || !this.masterMusicGain) return;
      if (this.ctx.state !== 'running') return;

      const now = this.ctx.currentTime;
      const step = this.musicStep;
      const bar = Math.floor(step / 4) % bassNotes.length;

      // Sub pulse on every quarter beat
      if (step % 2 === 0) {
        const osc = this.ctx.createOscillator();
        const filter = this.ctx.createBiquadFilter();
        const gain = this.ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(bassNotes[bar], now);
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(160 + this.currentIntensity * 55, now);
        filter.frequency.exponentialRampToValueAtTime(90, now + 0.34);
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(0.45, now + 0.025);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
        osc.connect(filter);
        filter.connect(gain);
        gain.connect(this.masterMusicGain);
        osc.start(now);
        osc.stop(now + 0.38);
      }

      // Soft analog space arp
      if (this.currentIntensity >= 1) {
        const note = arpNotes[step % arpNotes.length];
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        const filter = this.ctx.createBiquadFilter();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(note, now);
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(900 + this.currentIntensity * 300, now);
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(0.16, now + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
        osc.connect(filter);
        filter.connect(gain);
        gain.connect(this.masterMusicGain);
        osc.start(now);
        osc.stop(now + 0.26);
      }

      // Shimmer hi-hat pulse at higher levels
      if (this.currentIntensity >= 2 && this.noiseBuffer && step % 2 === 1) {
        const src = this.ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        const hp = this.ctx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.setValueAtTime(5200, now);
        const gain = this.ctx.createGain();
        gain.gain.setValueAtTime(0.04, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
        src.connect(hp);
        hp.connect(gain);
        gain.connect(this.masterMusicGain);
        src.start(now);
        src.stop(now + 0.05);
      }

      this.musicStep = (this.musicStep + 1) % 64;
    };

    tick();
    this.musicTimer = window.setInterval(tick, 220);
  }

  public stopMusic(): void {
    this.musicActive = false;
    if (this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }

  public playKeyClick(combo = 0): void {
    if (!this.ctx || !this.masterSfxGain || this.muted || this.sfxVolume <= 0) return;
    if (this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const jitter = 0.94 + Math.random() * 0.12;
    const comboLift = Math.min(combo, 20) * 14;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime((640 + comboLift) * jitter, now);
    osc.frequency.exponentialRampToValueAtTime((310 + comboLift * 0.5) * jitter, now + 0.045);
    gain.gain.setValueAtTime(0.32, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
    osc.connect(gain);
    gain.connect(this.masterSfxGain);
    osc.start(now);
    osc.stop(now + 0.055);
  }

  public playError(): void {
    if (!this.ctx || !this.masterSfxGain || this.muted || this.sfxVolume <= 0) return;
    if (this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(165, now);
    osc.frequency.linearRampToValueAtTime(118, now + 0.085);
    gain.gain.setValueAtTime(0.24, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.095);
    osc.connect(gain);
    gain.connect(this.masterSfxGain);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  public playLaser(heavy = false): void {
    if (!this.ctx || !this.masterSfxGain || this.muted || this.sfxVolume <= 0) return;
    if (this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const jitter = 0.93 + Math.random() * 0.14;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = heavy ? 'sawtooth' : 'sine';
    const startFreq = (heavy ? 520 : 1080) * jitter;
    const endFreq = (heavy ? 120 : 210) * jitter;
    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(endFreq, now + (heavy ? 0.18 : 0.11));
    gain.gain.setValueAtTime(heavy ? 0.42 : 0.28, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (heavy ? 0.2 : 0.12));
    osc.connect(gain);
    gain.connect(this.masterSfxGain);
    osc.start(now);
    osc.stop(now + (heavy ? 0.22 : 0.13));
  }

  public playExplosion(weight: 'light' | 'heavy' | 'boss' = 'light'): void {
    if (!this.ctx || !this.masterSfxGain || this.muted || this.sfxVolume <= 0) return;
    if (this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const dur = weight === 'boss' ? 0.58 : weight === 'heavy' ? 0.36 : 0.2;

    if (this.noiseBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(weight === 'boss' ? 1400 : weight === 'heavy' ? 1100 : 1500, now);
      filter.frequency.exponentialRampToValueAtTime(110, now + dur);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(weight === 'boss' ? 0.65 : weight === 'heavy' ? 0.48 : 0.28, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterSfxGain);
      src.start(now);
      src.stop(now + dur + 0.02);
    }

    const sub = this.ctx.createOscillator();
    const subGain = this.ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(weight === 'boss' ? 110 : 140, now);
    sub.frequency.exponentialRampToValueAtTime(34, now + dur * 0.9);
    subGain.gain.setValueAtTime(weight === 'boss' ? 0.55 : weight === 'heavy' ? 0.36 : 0.22, now);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    sub.connect(subGain);
    subGain.connect(this.masterSfxGain);
    sub.start(now);
    sub.stop(now + dur + 0.02);
  }

  public playEmp(): void {
    if (!this.ctx || !this.masterSfxGain || this.muted || this.sfxVolume <= 0) return;
    if (this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(920, now);
    osc.frequency.exponentialRampToValueAtTime(52, now + 0.45);
    gain.gain.setValueAtTime(0.45, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.48);
    osc.connect(gain);
    gain.connect(this.masterSfxGain);
    osc.start(now);
    osc.stop(now + 0.5);
    this.playExplosion('heavy');
  }

  public playWarning(): void {
    if (!this.ctx || !this.masterSfxGain || this.muted || this.sfxVolume <= 0) return;
    if (this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    for (let i = 0; i < 2; i++) {
      const t = now + i * 0.14;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(480, t);
      gain.gain.setValueAtTime(0.11, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
      osc.connect(gain);
      gain.connect(this.masterSfxGain);
      osc.start(t);
      osc.stop(t + 0.1);
    }
  }

  public playBreach(): void {
    if (!this.ctx || !this.masterSfxGain || this.muted || this.sfxVolume <= 0) return;
    if (this.ctx.state !== 'running') return;
    this.playExplosion('heavy');
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.linearRampToValueAtTime(85, now + 0.34);
    gain.gain.setValueAtTime(0.32, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
    osc.connect(gain);
    gain.connect(this.masterSfxGain);
    osc.start(now);
    osc.stop(now + 0.38);
  }

  public playLevelUp(): void {
    if (!this.ctx || !this.masterSfxGain || this.muted || this.sfxVolume <= 0) return;
    if (this.ctx.state !== 'running') return;
    const notes = [440, 554.37, 659.25, 880];
    const now = this.ctx.currentTime;
    notes.forEach((freq, i) => {
      if (!this.ctx || !this.masterSfxGain) return;
      const t = now + i * 0.07;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.26, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
      osc.connect(gain);
      gain.connect(this.masterSfxGain);
      osc.start(t);
      osc.stop(t + 0.26);
    });
  }

  public playVictory(): void {
    if (!this.ctx || !this.masterSfxGain || this.muted || this.sfxVolume <= 0) return;
    if (this.ctx.state !== 'running') return;
    const notes = [392, 523.25, 659.25, 783.99, 1046.5];
    const now = this.ctx.currentTime;
    notes.forEach((freq, i) => {
      if (!this.ctx || !this.masterSfxGain) return;
      const t = now + i * 0.095;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.28, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.42);
      osc.connect(gain);
      gain.connect(this.masterSfxGain);
      osc.start(t);
      osc.stop(t + 0.44);
    });
  }

  public playGameOver(): void {
    if (!this.ctx || !this.masterSfxGain || this.muted || this.sfxVolume <= 0) return;
    if (this.ctx.state !== 'running') return;
    const notes = [329.63, 293.66, 233.08, 196.0];
    const now = this.ctx.currentTime;
    notes.forEach((freq, i) => {
      if (!this.ctx || !this.masterSfxGain) return;
      const t = now + i * 0.14;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(900, t);
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.22, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.34);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterSfxGain);
      osc.start(t);
      osc.stop(t + 0.36);
    });
  }

  public dispose(): void {
    this.stopMusic();
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
