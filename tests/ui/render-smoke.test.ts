import { describe, expect, it } from 'vitest';
import { createDefaultSaveState } from '../../src/contracts/save-state';
import {
  renderActSelect,
  renderAchievements,
  renderArrest,
  renderBump,
  renderChoices,
  renderDeath,
  renderDialogBox,
  renderEnding,
  renderGallery,
  renderGameOverTimer,
  renderHint,
  renderHUD,
  renderPause,
  renderPhone,
  renderSettings,
  renderTitle,
} from '../../src/ui';

/** Минимальный no-op ctx: только fillRect/fillText (без measureText/path). */
function mockCtx(): CanvasRenderingContext2D {
  const ctx = {
    fillStyle: '',
    font: '',
    textAlign: 'left' as CanvasTextAlign,
    textBaseline: 'alphabetic' as CanvasTextBaseline,
    globalAlpha: 1,
    fillRect: (): void => undefined,
    fillText: (): void => undefined,
  };
  return ctx as unknown as CanvasRenderingContext2D;
}

describe('UI-рендер (smoke): только fillRect/fillText, без DOM', () => {
  it('все компоненты рисуются на no-op ctx без исключений', () => {
    const ctx = mockCtx();
    const save = createDefaultSaveState();

    renderHUD(ctx, save);
    save.moneyCounterBroken = true;
    save.currentAct = 1;
    renderHUD(ctx, save);

    renderDialogBox(ctx, { speaker: 'Саня (19)', text: 'Донесу.', progress: 3 });
    renderChoices(ctx, ['Да', 'Нет'], 0);

    renderTitle(ctx, ['НОВАЯ ИГРА', 'ПРОДОЛЖИТЬ'], 0);
    renderPause(ctx, ['ПРОДОЛЖИТЬ', 'НАСТРОЙКИ'], 1);
    renderSettings(ctx, { volume: 50, screenShake: true, flashes: false }, 2);
    renderActSelect(ctx, [{ act: 0, title: 'ОБЫЧНАЯ СМЕНА', unlocked: true }], 0);

    renderDeath(ctx);
    renderGameOverTimer(ctx);
    renderEnding(ctx, 'light');
    renderEnding(ctx, 'neutral');
    renderEnding(ctx, 'dark');

    renderHint(ctx, 'Двигайся: ← →');
    renderGallery(ctx, [{ id: 'mem_box', title: 'Первая смена', seen: false }], 0);
    renderPhone(ctx, { title: 'КУРЬЕР', lines: ['Заказ #1', 'Адрес: Южное Бутово'] });
    renderArrest(ctx, 'ЗАДЕРЖАНИЕ', [
      { id: 'bribe', label: 'Взятка — 5000 ₽', available: false },
      { id: 'surrender', label: 'Сдаться', available: true },
      { id: 'resist', label: 'Сопротивляться', available: true },
    ], 1);
    renderBump(ctx, 1);
    renderAchievements(ctx, ['first_delivery'], 0);

    expect(true).toBe(true);
  });
});
