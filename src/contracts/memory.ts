import { z } from 'zod';
import { ConditionSchema, DialogLineSchema, TriggerSchema } from './dialog';
import { EffectSchema } from './effects';

/** Воспоминание — короткая кат-сцена по предмету/месту (docs/08). */
export const MemorySceneSchema = z
  .object({
    id: z.string().regex(/^mem_[a-z0-9_]+$/, 'id воспоминания должен начинаться с mem_'),
    act: z.number().int().min(0).max(6),
    title: z.string().min(1),
    trigger: TriggerSchema,
    requires: ConditionSchema.nullable().optional(),
    lines: z.array(DialogLineSchema).min(1),
    /** Одноразовый лечебный бонус, без Кармы/Розыска (docs/08 §3). */
    bonus: EffectSchema,
  })
  .strict();
export type MemoryScene = z.infer<typeof MemorySceneSchema>;

export const MemoriesFileSchema = z
  .object({ memories: z.array(MemorySceneSchema) })
  .strict()
  .superRefine((file, ctx) => {
    const seen = new Set<string>();
    for (const scene of file.memories) {
      if (seen.has(scene.id)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `Дубликат id воспоминания: ${scene.id}`,
        });
      }
      seen.add(scene.id);
    }
  });
export type MemoriesFile = z.infer<typeof MemoriesFileSchema>;
