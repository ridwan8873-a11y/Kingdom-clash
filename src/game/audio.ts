// Procedural Web Audio API sound & gentle village music engine (zero external files)

export class GameAudio {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private streamDest: MediaStreamAudioDestinationNode | null = null;
  private musicTimer: number | null = null;
  private musicEnabled = true;
  private sfxEnabled = true;
  private mode: 'village' | 'battle' | 'trailer' = 'village';
  private step = 0;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 1;
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private getOutputNode(ctx: AudioContext): AudioNode {
    return this.masterGain ?? ctx.destination;
  }

  getAudioStream(): MediaStream | null {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || typeof ctx.createMediaStreamDestination !== 'function') {
      return null;
    }
    if (!this.streamDest) {
      this.streamDest = ctx.createMediaStreamDestination();
      this.masterGain.connect(this.streamDest);
    }
    return this.streamDest.stream;
  }

  unlock(): void {
    this.ensureContext();
    this.syncMusic();
  }

  setSettings(musicEnabled: boolean, sfxEnabled: boolean): void {
    this.musicEnabled = musicEnabled;
    this.sfxEnabled = sfxEnabled;
    this.syncMusic();
  }

  setMode(mode: 'village' | 'battle' | 'trailer'): void {
    if (this.mode === mode) return;
    this.mode = mode;
    this.step = 0;
  }

  private syncMusic(): void {
    if (!this.musicEnabled) {
      if (this.musicTimer !== null) {
        window.clearInterval(this.musicTimer);
        this.musicTimer = null;
      }
      return;
    }
    if (this.musicTimer !== null) return;
    // Cheerful acoustic harp/lute-style arpeggio for village, energetic pulse for battle, heroic brass/synth for trailer
    const villageNotes = [261.63, 329.63, 392.0, 523.25, 392.0, 329.63, 293.66, 349.23, 440.0, 523.25, 440.0, 349.23];
    const battleNotes = [220.0, 220.0, 261.63, 293.66, 329.63, 261.63, 196.0, 246.94];
    const trailerNotes = [261.63, 392.0, 523.25, 659.25, 587.33, 440.0, 523.25, 783.99, 659.25, 523.25, 440.0, 392.0];
    this.musicTimer = window.setInterval(() => {
      if (!this.musicEnabled || !this.ctx || this.ctx.state !== 'running') return;
      const seq = this.mode === 'village' ? villageNotes : this.mode === 'trailer' ? trailerNotes : battleNotes;
      const freq = seq[this.step % seq.length];
      this.step += 1;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = this.mode === 'village' ? 'triangle' : 'sawtooth';
      osc.frequency.setValueAtTime(freq * (this.mode === 'battle' ? 0.5 : 1), now);
      const peak = this.mode === 'trailer' ? 0.032 : this.mode === 'village' ? 0.025 : 0.018;
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(peak, now + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.48);

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = this.mode === 'trailer' ? 1650 : this.mode === 'village' ? 1400 : 720;

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.getOutputNode(this.ctx));
      osc.start(now);
      osc.stop(now + 0.5);
    }, 460);
  }

  private playTone(
    freq: number,
    endFreq: number,
    duration: number,
    type: OscillatorType,
    volume: number,
    delay = 0
  ): void {
    if (!this.sfxEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(volume, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(this.getOutputNode(ctx));
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  private playNoise(duration: number, volume: number, cutoff = 900): void {
    if (!this.sfxEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const sampleCount = Math.floor(ctx.sampleRate * duration);
    const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / sampleCount);
    }
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = cutoff;
    const gain = ctx.createGain();
    gain.gain.value = volume;
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.getOutputNode(ctx));
    src.start();
  }

  playClick(): void {
    this.playTone(540, 420, 0.06, 'triangle', 0.08);
  }

  playCollectGold(): void {
    this.playTone(784, 1046, 0.12, 'sine', 0.1);
    this.playTone(1046, 1318, 0.16, 'triangle', 0.08, 0.07);
  }

  playCollectElixir(): void {
    this.playTone(440, 659, 0.14, 'sine', 0.09);
    this.playTone(659, 987, 0.18, 'sine', 0.08, 0.08);
  }

  playBuild(): void {
    this.playTone(220, 140, 0.09, 'square', 0.06);
    this.playTone(300, 180, 0.09, 'square', 0.05, 0.11);
  }

  playUpgradeComplete(): void {
    this.playTone(523.25, 523.25, 0.14, 'triangle', 0.1, 0);
    this.playTone(659.25, 659.25, 0.14, 'triangle', 0.1, 0.1);
    this.playTone(783.99, 783.99, 0.16, 'triangle', 0.1, 0.2);
    this.playTone(1046.5, 1046.5, 0.34, 'triangle', 0.11, 0.3);
  }

  playDeploy(): void {
    this.playTone(320, 520, 0.08, 'triangle', 0.08);
  }

  playCannon(): void {
    this.playNoise(0.2, 0.12, 420);
    this.playTone(140, 42, 0.18, 'sine', 0.14);
  }

  playArrow(): void {
    this.playTone(900, 420, 0.07, 'triangle', 0.045);
  }

  playExplosion(): void {
    this.playNoise(0.28, 0.14, 580);
    this.playTone(110, 32, 0.24, 'sawtooth', 0.08);
  }

  playMagic(): void {
    this.playTone(660, 1220, 0.12, 'sine', 0.055);
  }

  playHeroRoar(): void {
    this.playTone(180, 95, 0.35, 'sawtooth', 0.14);
    this.playNoise(0.25, 0.08, 480);
    this.playTone(260, 140, 0.4, 'triangle', 0.1, 0.08);
  }

  playIronFist(): void {
    // Powerful punch boom + triumphal golden chord
    this.playNoise(0.35, 0.18, 380);
    this.playTone(95, 30, 0.32, 'sawtooth', 0.16);
    this.playTone(440, 660, 0.22, 'triangle', 0.12, 0.06);
    this.playTone(660, 880, 0.3, 'triangle', 0.12, 0.12);
  }

  playHeavyMortar(): void {
    this.playNoise(0.4, 0.22, 340);
    this.playTone(120, 24, 0.38, 'sawtooth', 0.16);
    this.playTone(220, 60, 0.2, 'sine', 0.14, 0.05);
  }

  playSwordSlash(): void {
    this.playTone(480, 180, 0.08, 'triangle', 0.07);
    this.playNoise(0.08, 0.06, 1200);
  }

  playVictory(): void {
    this.playTone(392, 392, 0.14, 'triangle', 0.11, 0);
    this.playTone(523.25, 523.25, 0.14, 'triangle', 0.11, 0.12);
    this.playTone(659.25, 659.25, 0.16, 'triangle', 0.11, 0.24);
    this.playTone(783.99, 783.99, 0.42, 'triangle', 0.12, 0.38);
  }

  playDefeat(): void {
    this.playTone(330, 293, 0.18, 'triangle', 0.09, 0);
    this.playTone(261, 220, 0.22, 'triangle', 0.09, 0.18);
    this.playTone(196, 146, 0.35, 'triangle', 0.09, 0.38);
  }

  playTrailerSting(chapterIndex: number): void {
    if (chapterIndex === 0) {
      this.playTone(98, 65.4, 0.75, 'sawtooth', 0.08, 0);
      this.playTone(196, 293.66, 0.55, 'triangle', 0.1, 0.12);
      this.playTone(392, 523.25, 0.6, 'triangle', 0.08, 0.32);
    } else if (chapterIndex === 1) {
      this.playTone(261.63, 392, 0.28, 'triangle', 0.1, 0);
      this.playTone(523.25, 659.25, 0.42, 'triangle', 0.09, 0.1);
    } else if (chapterIndex === 2) {
      this.playTone(392, 523.25, 0.24, 'triangle', 0.1, 0);
      this.playTone(659.25, 783.99, 0.34, 'triangle', 0.09, 0.1);
    } else if (chapterIndex === 3) {
      this.playNoise(0.32, 0.14, 520);
      this.playTone(165, 62, 0.45, 'sawtooth', 0.11, 0);
      this.playTone(523.25, 659.25, 0.32, 'triangle', 0.09, 0.08);
    } else if (chapterIndex === 4) {
      this.playVictory();
    } else {
      this.playTone(130.81, 130.81, 0.9, 'triangle', 0.1, 0);
      this.playTone(261.63, 261.63, 0.85, 'triangle', 0.09, 0.08);
      this.playTone(392.0, 392.0, 0.85, 'triangle', 0.09, 0.16);
      this.playTone(523.25, 659.25, 0.95, 'triangle', 0.1, 0.24);
    }
  }

  dispose(): void {
    if (this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}

export const gameAudio = new GameAudio();
