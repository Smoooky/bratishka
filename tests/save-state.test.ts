import { describe, expect, it } from 'vitest';
import {
  createDefaultSaveState,
  SAVE_VERSION,
  SaveStateSchema,
} from '../src/contracts/save-state';

describe('SaveState', () => {
  it('дефолтный сейв валиден по схеме', () => {
    const save = createDefaultSaveState();
    expect(SaveStateSchema.safeParse(save).success).toBe(true);
  });

  it('дефолт соответствует docs/04 §3', () => {
    const save = createDefaultSaveState();
    expect(save.version).toBe(SAVE_VERSION);
    expect(save.currentAct).toBe(0);
    expect(save.money).toBe(1500);
    expect(save.timeMinutes).toBe(1345); // 22:25, Акт 0 без таймера
    expect(save.inventory).toContain('FATHER_WATCH');
    expect(save.karma).toBe(0);
    expect(save.policeHeat).toBe(0);
    expect(save.completed).toBe(false);
    expect(save.ending).toBeNull();
  });

  it('отклоняет карму вне диапазона', () => {
    const save = createDefaultSaveState();
    save.karma = 150;
    expect(SaveStateSchema.safeParse(save).success).toBe(false);
  });

  it('отклоняет розыск выше 3', () => {
    const save = createDefaultSaveState();
    save.policeHeat = 4;
    expect(SaveStateSchema.safeParse(save).success).toBe(false);
  });
});
