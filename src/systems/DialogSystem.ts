import type { DialogChoice, DialogLine, DialogNode, DialogsFile } from '../contracts/dialog';
import type { EventBus } from '../contracts/events';
import type { SaveState } from '../contracts/save-state';
import { evaluateCondition } from './conditions';
import { applyEffect } from './effects';

/**
 * DialogSystem (T3-01, T3-04): узлы, реплики, выборы, переходы `next`.
 * Фильтрует lines/choices по `requires`, применяет эффекты выборов,
 * эмитит `dialog:start` / `dialog:end` / `effect:applied`.
 */
export class DialogSystem {
  private readonly nodes = new Map<string, DialogNode>();

  constructor(
    dialogs: DialogsFile,
    private readonly bus: EventBus,
  ) {
    for (const node of dialogs.dialogs) this.nodes.set(node.id, node);
  }

  getNode(id: string): DialogNode | undefined {
    return this.nodes.get(id);
  }

  /** Узел показывается, если выполнено его requires. */
  nodeAvailable(node: DialogNode, save: SaveState): boolean {
    return !node.requires || evaluateCondition(node.requires, save);
  }

  /** Реплики, прошедшие фильтр requires. */
  visibleLines(node: DialogNode, save: SaveState): DialogLine[] {
    return node.lines.filter((l) => !l.requires || evaluateCondition(l.requires, save));
  }

  /** Выборы, прошедшие фильтр requires. */
  availableChoices(node: DialogNode, save: SaveState): DialogChoice[] {
    return (node.choices ?? []).filter(
      (c) => !c.requires || evaluateCondition(c.requires, save),
    );
  }

  /** Открыть диалог: эмитит dialog:start, возвращает узел. */
  start(id: string): DialogNode {
    const node = this.getNode(id);
    if (!node) throw new Error(`Неизвестный узел диалога: ${id}`);
    this.bus.emit('dialog:start', { id });
    return node;
  }

  /** Закрыть диалог: эмитит dialog:end. */
  end(id: string): void {
    this.bus.emit('dialog:end', { id });
  }

  /**
   * Завершить узел: применяет узловые effects (для узлов без выборов),
   * эмитит effect:applied и dialog:end, возвращает новый сейв.
   */
  complete(save: SaveState, id: string): SaveState {
    const node = this.getNode(id);
    let next = save;
    if (node?.effects) {
      next = applyEffect(save, node.effects).save;
      this.bus.emit('effect:applied', { sourceId: id });
    }
    this.bus.emit('dialog:end', { id });
    return next;
  }

  /** Выбор игрока: применить эффекты атомарно, вернуть next (null = закрыть). */
  choose(
    save: SaveState,
    nodeId: string,
    choiceId: string,
  ): { save: SaveState; next: string | null } {
    const node = this.getNode(nodeId);
    if (!node) throw new Error(`Неизвестный узел диалога: ${nodeId}`);
    const choice = node.choices?.find((c) => c.id === choiceId);
    if (!choice) throw new Error(`Неизвестный выбор ${choiceId} в узле ${nodeId}`);

    let nextSave = save;
    if (choice.effects) {
      nextSave = applyEffect(save, choice.effects).save;
      this.bus.emit('effect:applied', { sourceId: `${nodeId}:${choiceId}` });
    }
    return { save: nextSave, next: choice.next ?? null };
  }
}
