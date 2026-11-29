/** Звук (docs/09 §3, T6): Web Audio, процедурные SFX без внешних зависимостей. */

export interface SfxPreset {
  type: 'osc' | 'noise';
  freq?: number;
  freqEnd?: number;
  dur: number;
  vol: number;
}

/** Категории SFX (docs/03 §5). */
export const SFX_PRESETS: Record<string, SfxPreset> = {
  hit: { type: 'osc', freq: 180, freqEnd: 90, dur: 0.08, vol: 0.5 },
  hit_heavy: { type: 'osc', freq: 120, freqEnd: 55, dur: 0.18, vol: 0.7 },
  box: { type: 'noise', dur: 0.12, vol: 0.6 },
  cash: { type: 'osc', freq: 880, freqEnd: 1320, dur: 0.06, vol: 0.3 },
  step: { type: 'noise', dur: 0.05, vol: 0.15 },
  step_run: { type: 'noise', dur: 0.07, vol: 0.22 },
  jump: { type: 'osc', freq: 300, freqEnd: 520, dur: 0.1, vol: 0.3 },
  ui: { type: 'osc', freq: 660, dur: 0.05, vol: 0.25 },
  siren: { type: 'osc', freq: 700, freqEnd: 500, dur: 0.6, vol: 0.2 },
  door: { type: 'noise', dur: 0.2, vol: 0.4 },
  heartbeat: { type: 'osc', freq: 70, freqEnd: 50, dur: 0.25, vol: 0.4 },
  // диалоговые/сценовые SFX (docs/05): имена из content/dialogs.json
  app_ping: { type: 'osc', freq: 880, freqEnd: 1180, dur: 0.08, vol: 0.2 },
  phone_sms: { type: 'osc', freq: 740, freqEnd: 1040, dur: 0.07, vol: 0.18 },
  phone_ring: { type: 'osc', freq: 520, freqEnd: 520, dur: 0.4, vol: 0.22 },
  phone_hangup: { type: 'osc', freq: 400, freqEnd: 200, dur: 0.06, vol: 0.2 },
  phone_crack: { type: 'noise', dur: 0.18, vol: 0.35 },
  metro_announce: { type: 'noise', dur: 0.4, vol: 0.16 },
  elevator_ding: { type: 'osc', freq: 940, freqEnd: 940, dur: 0.14, vol: 0.22 },
  tray_clang: { type: 'noise', dur: 0.16, vol: 0.4 },
  glass_break: { type: 'noise', dur: 0.22, vol: 0.42 },
  knuckles_crack: { type: 'noise', dur: 0.06, vol: 0.4 },
  fire_whoosh: { type: 'noise', dur: 0.5, vol: 0.35 },
  fireworks: { type: 'noise', dur: 0.4, vol: 0.4 },
  fireworks_far: { type: 'noise', dur: 0.5, vol: 0.18 },
  police_sirens: { type: 'osc', freq: 700, freqEnd: 500, dur: 0.9, vol: 0.22 },
  police_siren_far: { type: 'osc', freq: 680, freqEnd: 480, dur: 0.9, vol: 0.12 },
  alarm_far: { type: 'osc', freq: 620, freqEnd: 460, dur: 0.5, vol: 0.12 },
  helicopter: { type: 'osc', freq: 90, freqEnd: 70, dur: 0.7, vol: 0.2 },
  engine_roar: { type: 'osc', freq: 70, freqEnd: 110, dur: 0.6, vol: 0.3 },
  car_stall: { type: 'noise', dur: 0.3, vol: 0.3 },
  suv_pass: { type: 'noise', dur: 0.5, vol: 0.3 },
  gate_open: { type: 'noise', dur: 0.3, vol: 0.3 },
  river_wind: { type: 'noise', dur: 0.9, vol: 0.12 },
  radio_chatter: { type: 'noise', dur: 0.35, vol: 0.14 },
  street_music: { type: 'osc', freq: 330, freqEnd: 260, dur: 0.5, vol: 0.08 },
  rage_heartbeat: { type: 'osc', freq: 70, freqEnd: 50, dur: 0.25, vol: 0.4 },
  // боевые SFX (docs/16 §8.1)
  shield_clang: { type: 'osc', freq: 1200, freqEnd: 700, dur: 0.12, vol: 0.35 },
  throw_whoosh: { type: 'noise', dur: 0.14, vol: 0.3 },
  bell: { type: 'osc', freq: 220, freqEnd: 110, dur: 0.8, vol: 0.35 },
};

/** Приглушение музыки в диалоге (docs/03 §6.7: −6 дБ ≈ 0.5). */
export function duckGain(dialogActive: boolean): number {
  return dialogActive ? 0.5 : 1;
}

export class AudioSystem {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private muted = false;
  private dialogActive = false;
  private musicEl: HTMLAudioElement | null = null;

  /** Инициализация по первому жесту (политика браузеров, docs/04 §5). */
  unlock(): void {
    if (!this.ctx) {
      this.ctx = new AudioContext();
      this.master = this.ctx.createGain();
      this.master.connect(this.ctx.destination);
      this.musicGain = this.ctx.createGain();
      this.musicGain.connect(this.master);
      this.applyMaster();
      this.applyMusicDuck();
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
  }

  setMuted(m: boolean): void {
    this.muted = m;
    this.applyMaster();
    if (m) this.musicEl?.pause();
  }

  setDialogActive(active: boolean): void {
    this.dialogActive = active;
    this.applyMusicDuck();
  }

  playSfx(name: string): void {
    if (!this.ctx || !this.master || this.muted) return;
    const preset = SFX_PRESETS[name];
    if (!preset) return;
    this.synth(preset);
  }

  /** Проигрывать зацикленный музыкальный трек (.ogg). */
  playMusic(url: string): void {
    if (this.muted) return;
    this.stopMusic();
    const el = new Audio(url);
    el.loop = true;
    el.volume = 0.6;
    el.play().catch(() => undefined); // autoplay: сработает после первого жеста
    this.musicEl = el;
  }

  stopMusic(): void {
    if (this.musicEl) {
      this.musicEl.pause();
      this.musicEl = null;
    }
  }

  private synth(p: SfxPreset): void {
    const ctx = this.ctx!;
    const master = this.master!;
    const t = ctx.currentTime;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(p.vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + p.dur);
    gain.connect(master);

    if (p.type === 'osc') {
      const osc = ctx.createOscillator();
      osc.type = 'square';
      osc.frequency.setValueAtTime(p.freq ?? 440, t);
      if (p.freqEnd) osc.frequency.exponentialRampToValueAtTime(p.freqEnd, t + p.dur);
      osc.connect(gain);
      osc.start(t);
      osc.stop(t + p.dur);
    } else {
      const length = Math.max(1, Math.floor(ctx.sampleRate * p.dur));
      const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i++) {
        data[i] = (Math.random() * 2 - 1) * (1 - i / length);
      }
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      src.connect(gain);
      src.start(t);
    }
  }

  private applyMaster(): void {
    if (this.master) this.master.gain.value = this.muted ? 0 : 1;
  }

  private applyMusicDuck(): void {
    if (this.musicGain) this.musicGain.gain.value = duckGain(this.dialogActive);
  }
}
