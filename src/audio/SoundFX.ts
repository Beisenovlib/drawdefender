export class SoundFX {
  private ctx: AudioContext | null = null;
  public enabled = true;

  private ensureContext(): AudioContext | null {
    if (!this.enabled) return null;
    if (!this.ctx && typeof window !== 'undefined' && 'AudioContext' in window) {
      this.ctx = new AudioContext();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private playTone(
    freq: number,
    endFreq: number,
    durationSec: number,
    type: OscillatorType = 'triangle',
    gainVal = 0.14
  ): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), ctx.currentTime + durationSec);

    gain.gain.setValueAtTime(gainVal, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + durationSec);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + durationSec);
  }

  speakLetter(letter: string): void {
    this.speakPhrase(letter, 1.05, 1.1);
  }

  speakPhrase(phrase: string, rate = 0.95, pitch = 1.05): void {
    if (!this.enabled || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(phrase);
      utter.lang = 'en-US';
      utter.rate = rate;
      utter.pitch = pitch;
      utter.volume = 0.85;
      window.speechSynthesis.speak(utter);
    } catch {
      // Ignore speech synthesis errors on restricted browsers
    }
  }

  playThrow(isCrit: boolean): void {
    if (isCrit) {
      this.playTone(360, 780, 0.16, 'sawtooth', 0.12);
    } else {
      this.playTone(260, 480, 0.12, 'triangle', 0.12);
    }
  }

  playHit(isCrit: boolean): void {
    if (isCrit) {
      this.playTone(220, 75, 0.22, 'square', 0.15);
    } else {
      this.playTone(170, 65, 0.14, 'triangle', 0.14);
    }
  }

  playShield(): void {
    this.playTone(420, 840, 0.2, 'sine', 0.14);
  }

  playClash(): void {
    this.playTone(520, 180, 0.15, 'sawtooth', 0.12);
  }

  playDamage(): void {
    this.playTone(140, 55, 0.28, 'sawtooth', 0.16);
  }

  playWin(): void {
    this.playTone(440, 880, 0.28, 'triangle', 0.16);
  }
}
