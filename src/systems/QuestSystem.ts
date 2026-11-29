import type { ActConfig } from '../contracts/act-config';
import type { DialogNode, DialogsFile } from '../contracts/dialog';
import type { EventBus } from '../contracts/events';
import type { SaveState } from '../contracts/save-state';
import { DialogSystem } from './DialogSystem';

/** Стартовое время актов, минуты от 00:00 (docs/06 §2.1, docs/07 §10). */
export const ACT_START_MINUTES: Readonly<Record<number, number>> = {
  0: 1345, // 22:25
  1: 1355, // 22:35
  2: 1385, // 23:05
  3: 1405, // 23:25
  4: 1418, // 23:38
  5: 1428, // 23:48
  6: 1436, // 23:56
};

/**
 * QuestSystem (T3-05, T3-06): триггеры диалоговых узлов акта.
 * - `auto` — на первом update акта;
 * - `zone` — playerX внутри зоны из ActConfig (по trigger.id);
 * - `interactable`/`boss` — по interactId (trigger.id узла или dialogId из ActConfig.interactables).
 * Каждый узел срабатывает один раз за акт (fired-set, сброс в actTransition).
 */
export class QuestSystem {
  private readonly actConfigs = new Map<number, ActConfig>();
  private readonly dialog: DialogSystem;
  private readonly nodes: DialogNode[];
  private fired = new Set<string>();
  private autoCheckedAct: number | null = null;

  constructor(
    acts: ActConfig[],
    dialogs: DialogsFile,
    private readonly bus: EventBus,
  ) {
    for (const cfg of acts) this.actConfigs.set(cfg.actId, cfg);
    this.nodes = dialogs.dialogs;
    this.dialog = new DialogSystem(dialogs, bus);
  }

  /** Проверить триггеры; вернуть id узлов, сработавших сейчас. */
  update(save: SaveState, playerX: number, interactId?: string): string[] {
    const act = save.currentAct;
    const cfg = this.actConfigs.get(act);
    const firedNow: string[] = [];

    // auto — один раз на старте акта
    if (this.autoCheckedAct !== act) {
      this.autoCheckedAct = act;
      for (const node of this.nodesOfAct(act)) {
        if (node.trigger?.type === 'auto') this.tryFire(node, save, firedNow);
      }
    }
    if (!cfg) return firedNow;

    // zone — вход в зону акта
    for (const node of this.nodesOfAct(act)) {
      const t = node.trigger;
      if (t?.type !== 'zone' || !t.id) continue;
      const zone = cfg.zones.find((z) => z.id === t.id);
      if (zone && playerX >= zone.x && playerX <= zone.x + zone.w) {
        this.tryFire(node, save, firedNow);
      }
    }

    // interactable / boss — по id взаимодействия
    if (interactId) {
      for (const node of this.nodesOfAct(act)) {
        const t = node.trigger;
        if (t && (t.type === 'interactable' || t.type === 'boss') && t.id === interactId) {
          this.tryFire(node, save, firedNow);
        }
      }
      // dialogId из ActConfig.interactables
      const ia = cfg.interactables.find((i) => i.id === interactId);
      const linked = ia?.dialogId ? this.dialog.getNode(ia.dialogId) : undefined;
      if (linked) this.tryFire(linked, save, firedNow);
    }

    return firedNow;
  }

  /** Сработал ли узел (отложенные реплики не открываем повторно). */
  hasFired(dialogId: string): boolean {
    return this.fired.has(dialogId);
  }

  /**
   * Отменить «срабатывание» зонного узла: зона вошла в кадр раньше врага —
   * реплику откроем позже, когда подошедший враг окажется рядом.
   */
  unfire(dialogId: string): void {
    this.fired.delete(dialogId);
  }

  /** Переход в акт n: новый сейв с currentAct и стартовым временем, сброс триггеров. */
  actTransition(save: SaveState, n: number): SaveState {
    this.fired.clear();
    this.autoCheckedAct = null;
    const next: SaveState = {
      ...save,
      currentAct: n,
      timeMinutes: ACT_START_MINUTES[n] ?? save.timeMinutes,
    };
    this.bus.emit('act:transition', { act: n });
    return next;
  }

  private nodesOfAct(act: number): DialogNode[] {
    return this.nodes.filter((n) => n.act === act);
  }

  private tryFire(node: DialogNode, save: SaveState, firedNow: string[]): void {
    if (this.fired.has(node.id)) return;
    if (!this.dialog.nodeAvailable(node, save)) return; // гейт по requires
    this.fired.add(node.id);
    firedNow.push(node.id);
  }
}
