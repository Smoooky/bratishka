import { z } from 'zod';

/** Транспорт курьера (docs/02 §7). */
export const VehicleSchema = z.enum(['scooter', 'bike']);
export type Vehicle = z.infer<typeof VehicleSchema>;

/**
 * Атомарный эффект диалога/выбора/воспоминания (docs/05 §1).
 * Все поля — дельты, кроме moneySet (установка значения) и флагов.
 */
export const EffectSchema = z
  .object({
    money: z.number().int().optional(),
    moneySet: z.number().int().min(0).optional(),
    moneyCounterBroken: z.boolean().optional(),
    karma: z.number().int().optional(),
    heat: z.number().int().optional(),
    hp: z.number().int().optional(),
    stamina: z.number().int().optional(),
    hunger: z.number().int().optional(),
    timeMinutes: z.number().int().optional(),
    timeDelta: z.number().optional(),
    vehicle: VehicleSchema.nullable().optional(),
    unlock: z.string().optional(),
    flags: z.array(z.string()).optional(),
    give: z.array(z.string()).optional(),
    take: z.array(z.string()).optional(),
  })
  .strict();

export type Effect = z.infer<typeof EffectSchema>;
