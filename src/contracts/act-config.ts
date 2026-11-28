import { z } from 'zod';

export const SpawnSchema = z
  .object({
    /** Тип врага или DYNAMIC_BY_HEAT (docs/07 §6). */
    type: z.string().min(1),
    offsetX: z.number(),
    y: z.number(),
  })
  .strict();
export type Spawn = z.infer<typeof SpawnSchema>;

export const WaveSchema = z
  .object({
    triggerX: z.number(),
    lockCamera: z.boolean().optional(),
    spawns: z.array(SpawnSchema).min(1),
  })
  .strict();
export type Wave = z.infer<typeof WaveSchema>;

export const BuildingSchema = z
  .object({
    x: z.number(),
    sprite: z.string().min(1),
    hasChristmasTree: z.boolean().optional(),
  })
  .strict();
export type Building = z.infer<typeof BuildingSchema>;

export const InteractableSchema = z
  .object({
    id: z.string().min(1),
    x: z.number(),
    y: z.number().optional(),
    dialogId: z.string().optional(),
  })
  .strict();
export type Interactable = z.infer<typeof InteractableSchema>;

/** Зона-триггер (например, COURTYARD, ESCALATOR, ROUTE_SWITCH_1). */
export const ZoneSchema = z
  .object({
    id: z.string().min(1),
    x: z.number(),
    w: z.number().positive(),
  })
  .strict();
export type Zone = z.infer<typeof ZoneSchema>;

/** Декларативный конфиг акта (docs/04 §4). */
export const ActConfigSchema = z
  .object({
    actId: z.number().int().min(0).max(6),
    title: z.string().min(1),
    tutorial: z.boolean().optional(),
    length: z.number().positive(),
    walkBoundsY: z.tuple([z.number(), z.number()]),
    musicTrack: z.string().optional(),
    buildings: z.array(BuildingSchema).default([]),
    interactables: z.array(InteractableSchema).default([]),
    waves: z.array(WaveSchema).default([]),
    zones: z.array(ZoneSchema).default([]),
  })
  .strict();
export type ActConfig = z.infer<typeof ActConfigSchema>;
