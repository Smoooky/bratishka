import type { MemoryScene, MemoriesFile } from '../contracts/memory';
import type { SaveState } from '../contracts/save-state';
import type { EventBus } from '../contracts/events';
import { evaluateCondition } from './conditions';
import { applyEffect } from './effects';

/**
 * Воспоминания (docs/08): триггеры по предмету/месту, разовый бонус,
 * отметка в save.memories, галерея.
 */
export class MemorySystem {
  private readonly scenes = new Map<string, MemoryScene>();

  constructor(memories: MemoriesFile, private readonly bus: EventBus) {
    for (const scene of memories.memories) this.scenes.set(scene.id, scene);
  }

  get(id: string): MemoryScene | undefined {
    return this.scenes.get(id);
  }

  all(): MemoryScene[] {
    return [...this.scenes.values()];
  }

  /** Сцена, срабатывающая на триггер акта (interactable/zone/auto) и ещё не виденная. */
  tryTrigger(save: SaveState, act: number, trigger: { type: string; id?: string }): MemoryScene | null {
    for (const scene of this.scenes.values()) {
      if (scene.act !== act) continue;
      if (save.memories.includes(scene.id)) continue;
      if (scene.trigger.type !== trigger.type) continue;
      if (scene.trigger.id && scene.trigger.id !== trigger.id) continue;
      if (scene.requires && !evaluateCondition(scene.requires, save)) continue;
      return scene;
    }
    return null;
  }

  /** Просмотр: применяет бонус один раз и помечает как увиденное. */
  view(save: SaveState, id: string): SaveState {
    const scene = this.scenes.get(id);
    if (!scene) return save;
    let next = save;
    if (scene.bonus) next = applyEffect(save, scene.bonus).save;
    if (!next.memories.includes(id)) {
      next = { ...next, memories: [...next.memories, id] };
    }
    this.bus.emit('memory:viewed', { id });
    return next;
  }
}
