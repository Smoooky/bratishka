import { describe, expect, it } from 'vitest';
import { SaveSystem, type SaveStorage } from '../../src/core/SaveSystem';
import { createDefaultSaveState } from '../../src/contracts/save-state';

function memoryStorage(): SaveStorage & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, v),
    removeItem: (k) => void data.delete(k),
  };
}

describe('SaveSystem', () => {
  it('roundtrip: save → load', () => {
    const storage = memoryStorage();
    const sys = new SaveSystem(storage);
    const save = createDefaultSaveState();
    save.money = 42;
    expect(sys.save(save)).toBe(true);
    expect(sys.load()?.money).toBe(42);
  });

  it('битый JSON → null, не падает', () => {
    const storage = memoryStorage();
    storage.setItem('bratishka_save_v1', '{не json');
    const sys = new SaveSystem(storage);
    expect(sys.load()).toBeNull();
  });

  it('валидный JSON, но не по схеме → null', () => {
    const storage = memoryStorage();
    storage.setItem('bratishka_save_v1', JSON.stringify({ karma: 150 }));
    const sys = new SaveSystem(storage);
    expect(sys.load()).toBeNull();
  });

  it('миграция вызывается и применяется', () => {
    const storage = memoryStorage();
    const sys = new SaveSystem(storage, (s) => ({ ...s, version: '2.0.0' }));
    sys.save(createDefaultSaveState());
    expect(sys.load()?.version).toBe('2.0.0');
  });

  it('snapshot — глубокая копия', () => {
    const sys = new SaveSystem(memoryStorage());
    const save = createDefaultSaveState();
    const snap = sys.snapshot(save);
    snap.flags['x'] = true;
    snap.inventory.push('EXTRA');
    expect(save.flags['x']).toBeUndefined();
    expect(save.inventory).not.toContain('EXTRA');
  });
});
