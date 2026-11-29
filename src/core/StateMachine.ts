/**
 * Screen state machine (04-tech-spec §2, §6.10 U-02).
 *
 * A stack of states: Title, Play, Dialog, Pause, Death, ... Only the top state
 * updates. Rendering walks down from the top while states are `overlay`, so a
 * Pause or Dialog screen draws over a frozen Play scene.
 *
 * Transitions requested during update are queued and applied after the
 * current state's update returns, so a state never runs after it was removed.
 */

export interface GameState<Ctx> {
  readonly name: string;
  /** Draw the state below this one first (dialogs, pause menus). */
  readonly overlay?: boolean;
  enter?(machine: StateMachine<Ctx>): void;
  exit?(): void;
  /** Called when a state above this one is popped and this one is on top again. */
  resume?(): void;
  update(machine: StateMachine<Ctx>): void;
  render(ctx: Ctx, alpha: number): void;
}

type Op<Ctx> =
  | { kind: 'push'; state: GameState<Ctx> }
  | { kind: 'pop' }
  | { kind: 'replace'; state: GameState<Ctx> }
  | { kind: 'reset'; state: GameState<Ctx> };

export class StateMachine<Ctx> {
  private readonly stack: GameState<Ctx>[] = [];
  private readonly queue: Op<Ctx>[] = [];
  private updating = false;

  get top(): GameState<Ctx> | undefined {
    return this.stack[this.stack.length - 1];
  }

  get depth(): number {
    return this.stack.length;
  }

  /** Names bottom to top; handy for tests and debugging. */
  get names(): string[] {
    return this.stack.map((s) => s.name);
  }

  push(state: GameState<Ctx>): void {
    this.enqueue({ kind: 'push', state });
  }

  pop(): void {
    this.enqueue({ kind: 'pop' });
  }

  replace(state: GameState<Ctx>): void {
    this.enqueue({ kind: 'replace', state });
  }

  /** Clears the whole stack and starts fresh (e.g. back to Title). */
  reset(state: GameState<Ctx>): void {
    this.enqueue({ kind: 'reset', state });
  }

  update(): void {
    const top = this.top;
    if (top) {
      this.updating = true;
      try {
        top.update(this);
      } finally {
        this.updating = false;
      }
    }
    this.flush();
  }

  render(ctx: Ctx, alpha: number): void {
    let from = this.stack.length - 1;
    while (from > 0 && this.stack[from]?.overlay) from--;
    for (let i = Math.max(from, 0); i < this.stack.length; i++) this.stack[i]?.render(ctx, alpha);
  }

  private enqueue(op: Op<Ctx>): void {
    this.queue.push(op);
    if (!this.updating) this.flush();
  }

  private flush(): void {
    while (this.queue.length > 0) {
      const op = this.queue.shift()!;
      switch (op.kind) {
        case 'push':
          this.stack.push(op.state);
          op.state.enter?.(this);
          break;
        case 'pop': {
          const removed = this.stack.pop();
          removed?.exit?.();
          this.top?.resume?.();
          break;
        }
        case 'replace': {
          const removed = this.stack.pop();
          removed?.exit?.();
          this.stack.push(op.state);
          op.state.enter?.(this);
          break;
        }
        case 'reset':
          while (this.stack.length > 0) this.stack.pop()?.exit?.();
          this.stack.push(op.state);
          op.state.enter?.(this);
          break;
      }
    }
  }
}
