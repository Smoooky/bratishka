import { describe, expect, it } from 'vitest';
import { EventBus } from '../src/contracts/events';

describe('EventBus', () => {
  it('доставляет событие подписчику', () => {
    const bus = new EventBus();
    const received: number[] = [];
    bus.on('act:transition', ({ act }) => received.push(act));
    bus.emit('act:transition', { act: 3 });
    expect(received).toEqual([3]);
  });

  it('отписка прекращает доставку', () => {
    const bus = new EventBus();
    const received: number[] = [];
    const off = bus.on('act:transition', ({ act }) => received.push(act));
    bus.emit('act:transition', { act: 1 });
    off();
    bus.emit('act:transition', { act: 2 });
    expect(received).toEqual([1]);
  });

  it('несколько подписчиков получают событие', () => {
    const bus = new EventBus();
    let a = 0;
    let b = 0;
    bus.on('memory:viewed', () => a++);
    bus.on('memory:viewed', () => b++);
    bus.emit('memory:viewed', { id: 'mem_box' });
    expect(a).toBe(1);
    expect(b).toBe(1);
  });

  it('событие без подписчиков не падает', () => {
    const bus = new EventBus();
    expect(() => bus.emit('timer:fail', {})).not.toThrow();
  });
});
