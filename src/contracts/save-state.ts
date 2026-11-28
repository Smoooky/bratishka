import { z } from 'zod';
import { VehicleSchema } from './effects';

export const EndingSchema = z.enum(['light', 'neutral', 'dark']);
export type Ending = z.infer<typeof EndingSchema>;

export const CheckpointSchema = z
  .object({
    act: z.number().int().min(0).max(6),
    x: z.number(),
    /** Минуты от 00:00 на момент чекпоинта — для отката таймера после смерти. */
    timeMinutes: z.number().int(),
  })
  .strict();
export type Checkpoint = z.infer<typeof CheckpointSchema>;

/** Сквозной сейв (docs/04 §3, docs/06 §3.1). */
export const SaveStateSchema = z
  .object({
    version: z.string(),
    currentAct: z.number().int().min(0).max(6),
    hp: z.number().min(0).max(100),
    stamina: z.number().min(0).max(100),
    hunger: z.number().min(0).max(100),
    money: z.number().int().min(0),
    moneyCounterBroken: z.boolean(),
    karma: z.number().min(-100).max(100),
    policeHeat: z.number().int().min(0).max(3),
    timeMinutes: z.number().int(),
    vehicle: VehicleSchema.nullable(),
    checkpoint: CheckpointSchema,
    inventory: z.array(z.string()),
    flags: z.record(z.boolean()),
    completed: z.boolean(),
    ending: EndingSchema.nullable(),
    seenCutscenes: z.array(z.string()),
    memories: z.array(z.string()),
  })
  .strict();
export type SaveState = z.infer<typeof SaveStateSchema>;

export const SAVE_VERSION = '1.0.0';

/** Дефолтный сейв на старте Акта 0 (docs/04 §3). */
export function createDefaultSaveState(): SaveState {
  return {
    version: SAVE_VERSION,
    currentAct: 0,
    hp: 100,
    stamina: 100,
    hunger: 100,
    money: 1500,
    moneyCounterBroken: false,
    karma: 0,
    policeHeat: 0,
    timeMinutes: 1345, // 22:25, Акт 0 без таймера
    vehicle: null,
    checkpoint: { act: 0, x: 0, timeMinutes: 1345 },
    inventory: ['FATHER_WATCH'],
    flags: {},
    completed: false,
    ending: null,
    seenCutscenes: [],
    memories: [],
  };
}
