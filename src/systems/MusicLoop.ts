/**
 * Процедурный чиптюн-луп (docs/03 §6.5, docs/04 §5): Web Audio без файлов —
 * 8-нотное бас-арпеджио + периодический шумовой «удар». Чистая логика вынесена
 * в `melody`/`NOTE_TABLE`, чтобы node-тесты не трогали `AudioContext`.
 */

/** Настроение лупа (docs/03 §6.5). */
export type MusicMood = 'calm' | 'dark' | 'boss';

/**
 * Частоты (Гц) 8-нотной последовательности по настроению.
 * calm — ля-минор (A2 C3 E3 G3…), dark — хроматический спуск с тритоном,
 * boss — низкий драйвовый минор.
 */
const NOTE_TABLE: Record<MusicMood, number[]> = {
  calm: [110.0, 130.81, 164.81, 196.0, 164.81, 130.81, 110.0, 87.31],
  dark: [110.0, 103.83, 98.0, 92.5, 98.0, 103.83, 110.0, 116.54],
  boss: [110.0, 110.0, 130.81, 110.0, 164.81, 130.81, 110.0, 98.0],
};

/** Частоты последовательности (копия — вызывающий не мутирует таблицу). */
export function melody(mood: MusicMood): number[] {
  return [...NOTE_TABLE[mood]];
}

/** Длительность шага (мс) и период «удара» в шагах. */
const STEP_MS = 200;
const HIT_EVERY = 4;

/** Чиптюн-луп: unlock по первому жесту, start/stop/мут. */
export class MusicLoop {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private muted = false;
  private mood: MusicMood = 'calm';
  private step = 0;

  /** Инициализация по первому пользовательскому жесту (политика браузеров). */
  unlock(): void {
    if (!this.ctx) {
      this.ctx = new AudioContext();
      this.master = this.ctx.createGain();
      this.master.connect(this.ctx.destination);
      this.applyGain();
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
  }

  /** Запуск/перезапуск лупа с новым настроением. */
  start(mood: MusicMood): void {
    this.unlock();
    this.mood = mood;
    this.step = 0;
    if (this.timer === null) {
      this.timer = setInterval(() => this.tick(), STEP_MS);
    }
  }

  /** Остановка лупа (контекст не закрываем — unlock дешевле). */
  stop(): void {
    if (this.timer !== null) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  setMuted(b: boolean): void {
    this.muted = b;
    this.applyGain();
  }

  /** Один шаг: нота арпеджио; каждые HIT_EVERY шагов — шумовой «удар». */
  private tick(): void {
    if (!this.ctx || !this.master || this.muted) {
      this.step = (this.step + 1) % NOTE_TABLE[this.mood].length;
      return;
    }
    const notes = NOTE_TABLE[this.mood];
    this.note(this.ctx, this.master, notes[this.step % notes.length]);
    if (this.step % HIT_EVERY === 0) this.hit(this.ctx, this.master);
    this.step = (this.step + 1) % notes.length;
  }

  /** Квадратная нота с коротким затуханием. */
  private note(ctx: AudioContext, master: GainNode, freq: number): void {
    const t = ctx.currentTime;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.12, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
    gain.connect(master);
    const osc = ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.setValueAtTime(freq, t);
    osc.connect(gain);
    osc.start(t);
    osc.stop(t + 0.18);
  }

  /** Короткий шумовой «удар» (кик). */
  private hit(ctx: AudioContext, master: GainNode): void {
    const t = ctx.currentTime;
    const length = Math.max(1, Math.floor(ctx.sampleRate * 0.06));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    }
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.25, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.06);
    gain.connect(master);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.connect(gain);
    src.start(t);
  }

  private applyGain(): void {
    if (this.master) this.master.gain.value = this.muted ? 0 : 1;
  }
}
