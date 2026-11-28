/** Типизированная шина событий (docs/09 §11.2). */

export interface GameEventMap {
  'dialog:start': { id: string };
  'dialog:end': { id: string };
  'effect:applied': { sourceId: string };
  'act:transition': { act: number };
  'checkpoint:reached': { id: string };
  'player:death': Record<string, never>;
  'timer:fail': Record<string, never>;
  'memory:viewed': { id: string };
  'ending:reached': { ending: 'light' | 'neutral' | 'dark' };
}

export type GameEventType = keyof GameEventMap;
export type Handler<K extends GameEventType> = (payload: GameEventMap[K]) => void;

export class EventBus {
  private handlers = new Map<GameEventType, Set<Handler<GameEventType>>>();

  on<K extends GameEventType>(type: K, fn: Handler<K>): () => void {
    let set = this.handlers.get(type);
    if (!set) {
      set = new Set();
      this.handlers.set(type, set);
    }
    set.add(fn as Handler<GameEventType>);
    return () => this.off(type, fn);
  }

  off<K extends GameEventType>(type: K, fn: Handler<K>): void {
    this.handlers.get(type)?.delete(fn as Handler<GameEventType>);
  }

  emit<K extends GameEventType>(type: K, payload: GameEventMap[K]): void {
    const set = this.handlers.get(type);
    if (!set) return;
    for (const fn of set) {
      (fn as Handler<K>)(payload);
    }
  }

  clear(): void {
    this.handlers.clear();
  }
}
