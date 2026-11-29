import { beforeEach, describe, expect, it } from 'vitest';
import { WebAdapter } from './WebAdapter';

describe('WebAdapter', () => {
  beforeEach(() => {
    const store = new Map<string, string>();
    globalThis.localStorage = {
      getItem: (k) => store.get(k) ?? null,
      setItem: (k, v) => void store.set(k, v),
      removeItem: (k) => void store.delete(k),
      clear: () => store.clear(),
      key: () => null,
      length: 0,
    } as Storage;
  });

  it('round-trips a save', async () => {
    const a = new WebAdapter();
    expect(await a.load('slot1')).toBeNull();
    await a.save('slot1', '{"currentAct":0}');
    expect(await a.load('slot1')).toBe('{"currentAct":0}');
  });
});
