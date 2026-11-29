/**
 * Звук шагов Курьера, синхронизированный с фазами постановки стопы в цикле `walk`/`run`.
 *
 * Рендер считает кадр как `computeAnimFrame(anim, time * 6)`; в 4-кадровом цикле
 * проносы в воздухе — кадры 0 и 2, постановка стопы — кадры 1 и 3.
 * Rig подтверждает: `s = sin(phase * 2π)`, при кадрах 1/3 синус в нуле — ноги на земле.
 */

/** Кадры постановки стопы в 4-кадровом цикле `walk`/`run`. */
export const STEP_FRAMES: readonly number[] = [1, 3];

/** Позы, в которых играет звук шага. */
export type FootstepPose = 'walk' | 'run';

export interface FootstepInput {
  /** Поза движения: `walk`/`run`, либо `null` для любой другой позы. */
  pose: FootstepPose | null;
  /** Индекс текущего кадра `col` (из `computeAnimFrame`). */
  col: number;
  /** Курьер на земле (не в прыжке/уклонении). */
  grounded: boolean;
  /** Кадр предыдущего шага; `-1` — цикла нет. */
  lastStepFrame: number;
}

export interface FootstepResult {
  /** Есть ли удар стопы в этом кадре. */
  step: boolean;
  /** Новое значение `lastStepFrame` для следующего тика. */
  lastStepFrame: number;
}

/**
 * Чистое решение о шаге: звук ровно один раз в момент смены кадра на 1 или 3.
 * Кадр не менялся — шага нет (защита от повторов в рамках одного кадра).
 */
export function resolveFootstep(input: FootstepInput): FootstepResult {
  const { pose, col, grounded, lastStepFrame } = input;
  if (pose === null || !grounded) return { step: false, lastStepFrame: -1 };
  if (col === lastStepFrame) return { step: false, lastStepFrame };
  return { step: STEP_FRAMES.includes(col), lastStepFrame: col };
}

/** Имя SFX шага: на бегу шаг плотнее и громче. */
export function stepSfx(pose: FootstepPose): 'step' | 'step_run' {
  return pose === 'run' ? 'step_run' : 'step';
}
