/**
 * Dialog runtime (04-tech-spec §2 DialogSystem, 05-dialogues §1).
 *
 * Walks a node: shows lines whose `requires` holds, applies the node's own
 * `effects` when its lines end, offers the choices whose `requires` holds,
 * applies the picked choice's effects and follows `next`. When the whole
 * conversation closes, the collected `onEnd` hooks run in order; a hook that
 * names another dialog chains straight into it.
 *
 * Rendering and input live in DialogScene; this class is pure logic.
 */

import { applyEffects } from '../data/effects';
import type { DialogChoice, DialogDB, Hook, CompiledDialog } from '../data/schema/Dialogs';
import type { SaveState } from '../state/SaveState';
import type { KarmaSystem } from './KarmaSystem';

export type CallHook = Extract<Hook, { kind: 'call' }>;

export interface DialogHost {
  readonly state: SaveState;
  readonly karma: KarmaSystem;
  sfx(name: string): void;
  /** Runs an engine hook (`tutorial`, `spawn`, `act_transition`, ...) after the dialog closes. */
  runHook(hook: CallHook): void;
}

export type DialogView =
  | { kind: 'line'; dialogId: string; speaker: string; text: string; portrait: string | null }
  | { kind: 'choices'; dialogId: string; options: { id: string; text: string }[] };

export class DialogRunner {
  private current: CompiledDialog | null = null;
  private lineIndex = -1;
  private visibleChoices: DialogChoice[] = [];
  private pendingHooks: Hook[] = [];
  private _view: DialogView | null = null;
  /** Every node visited in this conversation, in order (for tests and debugging). */
  readonly visited: string[] = [];

  constructor(
    private readonly db: DialogDB,
    private readonly host: DialogHost,
  ) {}

  get active(): boolean {
    return this._view !== null;
  }

  get view(): DialogView | null {
    return this._view;
  }

  start(dialogId: string): void {
    const d = this.db.get(dialogId);
    if (!d) throw new Error(`Нет диалога ${dialogId}`);
    this.current = d;
    this.lineIndex = -1;
    this.visibleChoices = [];
    this.visited.push(dialogId);
    this.nextLine();
  }

  /** Moves past the current line. No-op while choices are shown. */
  advance(): void {
    if (this._view?.kind !== 'line') return;
    this.nextLine();
  }

  choose(index: number): void {
    if (this._view?.kind !== 'choices') return;
    const choice = this.visibleChoices[index];
    if (!choice) return;
    applyEffects(this.host.state, choice.effects, this.host.karma);
    this.closeNode(choice.next ?? null);
  }

  private nextLine(): void {
    const d = this.current!;
    const lines = d.node.lines;
    for (let i = this.lineIndex + 1; i < lines.length; i++) {
      if (!d.lineConditions[i]!(this.host.state)) continue;
      this.lineIndex = i;
      const line = lines[i]!;
      if (line.sfx) this.host.sfx(line.sfx);
      this._view = { kind: 'line', dialogId: d.node.id, speaker: line.speaker, text: line.text, portrait: line.portrait ?? null };
      return;
    }
    this.lineIndex = lines.length;
    this.finishLines();
  }

  private finishLines(): void {
    const d = this.current!;
    applyEffects(this.host.state, d.node.effects, this.host.karma);
    const choices = d.node.choices ?? [];
    this.visibleChoices = choices.filter((_, i) => d.choiceConditions[i]!(this.host.state));
    if (this.visibleChoices.length > 0) {
      this._view = {
        kind: 'choices',
        dialogId: d.node.id,
        options: this.visibleChoices.map((c) => ({ id: c.id, text: c.text })),
      };
      return;
    }
    this.closeNode(null);
  }

  private closeNode(next: string | null): void {
    this.pendingHooks.push(...this.current!.hooks);
    if (next) {
      this.start(next);
      return;
    }
    const hooks = this.pendingHooks;
    this.pendingHooks = [];
    this.current = null;
    this._view = null;
    let chained: string | null = null;
    for (const hook of hooks) {
      if (hook.kind === 'dialog') chained ??= hook.id;
      else this.host.runHook(hook);
    }
    if (chained) this.start(chained);
  }
}
