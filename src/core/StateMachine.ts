/** Экраны игры (docs/09 §3): только переходы, без игровой логики. */

export type Screen =
  | 'Title'
  | 'Play'
  | 'Dialog'
  | 'Cutscene'
  | 'Pause'
  | 'Death'
  | 'GameOverTimer'
  | 'Ending'
  | 'Titles';

interface Handlers {
  enter?: () => void;
  exit?: () => void;
}

export class StateMachine {
  private readonly handlers = new Map<Screen, Handlers>();
  private _current: Screen = 'Title';

  get current(): Screen {
    return this._current;
  }

  on(screen: Screen, enter?: () => void, exit?: () => void): void {
    this.handlers.set(screen, { enter, exit });
  }

  /** Переход между экранами; false при переходе в то же состояние. */
  transition(to: Screen): boolean {
    if (to === this._current) return false;
    this.handlers.get(this._current)?.exit?.();
    this._current = to;
    this.handlers.get(to)?.enter?.();
    return true;
  }
}
