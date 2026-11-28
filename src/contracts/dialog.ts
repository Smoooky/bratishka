import { z } from 'zod';
import { EffectSchema } from './effects';

/** Триггер узла (docs/05 §1). */
export const TriggerSchema = z
  .object({
    type: z.enum(['interactable', 'zone', 'auto', 'cutscene', 'boss']),
    id: z.string().optional(),
  })
  .strict();
export type Trigger = z.infer<typeof TriggerSchema>;

/**
 * Мини-язык условий (docs/05 §1):
 * `karma >= 20`, `heat == 0`, `money >= 10000`, `flag:x`, `has:ITEM`, `not ...`.
 */
const CONDITION_RE =
  /^(not\s+)?((karma|heat|money)\s*(>=|<=|==|>|<)\s*-?\d+|(flag|has):[A-Za-z0-9_]+)$/;

export const ConditionSchema = z
  .string()
  .regex(CONDITION_RE, 'requires: недопустимое условие');
export type Condition = z.infer<typeof ConditionSchema>;

export const DialogLineSchema = z
  .object({
    speaker: z.string().min(1),
    /** Канон: одна реплика ≤ 110 символов (docs/05 §1). */
    text: z.string().min(1).max(110),
    portrait: z.string().nullable().optional(),
    voice: z.string().nullable().optional(),
    sfx: z.string().nullable().optional(),
    requires: ConditionSchema.nullable().optional(),
  })
  .strict();
export type DialogLine = z.infer<typeof DialogLineSchema>;

export const DialogChoiceSchema = z
  .object({
    id: z.string().min(1),
    text: z.string().min(1).max(60),
    requires: ConditionSchema.nullable().optional(),
    effects: EffectSchema.optional(),
    next: z.string().nullable().optional(),
  })
  .strict();
export type DialogChoice = z.infer<typeof DialogChoiceSchema>;

export const DialogNodeSchema = z
  .object({
    id: z.string().regex(/^dlg_[a-z0-9_]+$/, 'id узла должен начинаться с dlg_'),
    act: z.number().int().min(0).max(6),
    location: z.string().optional(),
    trigger: TriggerSchema.optional(),
    /** Условие показа узла целиком (например, кордон при heat >= 2). */
    requires: ConditionSchema.nullable().optional(),
    /** Узловые эффекты, применяются при закрытии узла (для узлов без выборов). */
    effects: EffectSchema.optional(),
    /** Узловые звуки, проигрываются при закрытии узла. */
    sfx: z.array(z.string()).optional(),
    lines: z.array(DialogLineSchema),
    choices: z.array(DialogChoiceSchema).optional(),
    onEnd: z.string().nullable().optional(),
  })
  .strict();
export type DialogNode = z.infer<typeof DialogNodeSchema>;

export const DialogsFileSchema = z
  .object({ dialogs: z.array(DialogNodeSchema) })
  .strict()
  .superRefine((file, ctx) => {
    const seen = new Set<string>();
    for (const node of file.dialogs) {
      if (seen.has(node.id)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `Дубликат id узла: ${node.id}`,
        });
      }
      seen.add(node.id);
    }
  });
export type DialogsFile = z.infer<typeof DialogsFileSchema>;
