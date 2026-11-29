import { describe, expect, it } from 'vitest';
import { StateMachine, type GameState } from './StateMachine';

function state(name: string, log: string[], overlay = false, onUpdate?: (m: StateMachine<string[]>) => void): GameState<string[]> {
  return {
    name,
    overlay,
    enter: () => log.push(`enter:${name}`),
    exit: () => log.push(`exit:${name}`),
    resume: () => log.push(`resume:${name}`),
    update: (m) => {
      log.push(`update:${name}`);
      onUpdate?.(m);
    },
    render: (out) => out.push(name),
  };
}

describe('StateMachine', () => {
  it('only updates the top state and renders overlays over the one below', () => {
    const log: string[] = [];
    const m = new StateMachine<string[]>();
    m.reset(state('Title', log));
    m.push(state('Play', log));
    m.push(state('Dialog', log, true));
    m.update();
    expect(log.filter((l) => l.startsWith('update'))).toEqual(['update:Dialog']);
    const drawn: string[] = [];
    m.render(drawn, 0);
    expect(drawn).toEqual(['Play', 'Dialog']);
  });

  it('defers transitions requested during update', () => {
    const log: string[] = [];
    const m = new StateMachine<string[]>();
    m.reset(state('Play', log));
    m.push(state('Pause', log, true, (mm) => mm.pop()));
    log.length = 0;
    m.update();
    expect(log).toEqual(['update:Pause', 'exit:Pause', 'resume:Play']);
    expect(m.names).toEqual(['Play']);
  });

  it('reset clears the stack', () => {
    const log: string[] = [];
    const m = new StateMachine<string[]>();
    m.reset(state('A', log));
    m.push(state('B', log));
    m.reset(state('C', log));
    expect(m.names).toEqual(['C']);
    expect(log).toContain('exit:A');
    expect(log).toContain('exit:B');
  });
});
