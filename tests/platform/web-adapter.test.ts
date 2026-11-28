import { describe, expect, it } from 'vitest';
import { WebAdapter, type StorageLike } from '../../src/platform/WebAdapter';
import { createDefaultSaveState } from '../../src/contracts/save-state';

function memory(): StorageLike & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, v),
    removeItem: (k) => void data.delete(k),
  };
}

describe('WebAdapter', () => {
  it('roundtrip save → load', async () => {
    const adapter = new WebAdapter(memory());
    const save = createDefaultSaveState();
    save.money = 42;
    await adapter.save(save);
    expect((await adapter.load())?.money).toBe(42);
  });

  it('битый JSON → null', async () => {
    const storage = memory();
    storage.setItem('bratishka_save_v1', '{oops');
    expect(await new WebAdapter(storage).load()).toBeNull();
  });

  it('невалидный по схеме → null', async () => {
    const storage = memory();
    storage.setItem('bratishka_save_v1', JSON.stringify({ karma: 999 }));
    expect(await new WebAdapter(storage).load()).toBeNull();
  });

  it('clear удаляет сейв', async () => {
    const storage = memory();
    const adapter = new WebAdapter(storage);
    await adapter.save(createDefaultSaveState());
    await adapter.clear();
    expect(await adapter.load()).toBeNull();
  });

  it('isSteam false', () => {
    expect(new WebAdapter(memory()).isSteam()).toBe(false);
  });
});
