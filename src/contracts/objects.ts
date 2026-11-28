import { z } from 'zod';

/** Разбиваемый объект окружения (docs/13 §4). */
export const ObjectSchema = z
  .object({
    act: z.number().int().min(0).max(6),
    x: z.number(),
    y: z.number(),
    kind: z.enum(['crate', 'bin']),
    drop: z.enum(['money', 'mandarin', 'throwable']),
  })
  .strict();
export type WorldObject = z.infer<typeof ObjectSchema>;

export const ObjectsFileSchema = z
  .object({ objects: z.array(ObjectSchema) })
  .strict();
export type ObjectsFile = z.infer<typeof ObjectsFileSchema>;
