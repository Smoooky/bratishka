# Проект: БРАТИШКА (Hi-Bit beat 'em up, Москва, новогодняя ночь)
Стек: TypeScript + HTML5 Canvas 2D + Vite + Zod + Vitest (без сторонних игровых движков).

## Карта архитектуры (`src/`)
- `contracts/` — Zod-схемы и TS-типы актов, диалогов, воспоминаний, объектов и сущностей. **Всегда смотри структуру данных здесь вместо чтения JSON в `content/`!**
- `core/` — игровой цикл (game loop), камера (`VIEW_W=320, VIEW_H=180`), стейт, ввод.
- `entities/` — игровые сущности (курьер, Тимур, враги, боссы, гражданские).
- `systems/` — боевая система, физика, ИИ, триггеры и обработка состояний.
- `gfx/` — палитры актов (`palette.ts`), рендер сцены (`render.ts`), гибридный загрузчик Hi-Bit PNG-атласов 64x96 (`atlas.ts` + `sprites/sheets.ts`, ассеты в `public/assets/sprites/`) с автоматическим fallback на процедурный `Rig` (`sprites/rig.ts` и легкие конфиги `courier.ts`, `enemies.ts`, `bosses.ts`, `civilians.ts`). Запекание шаблонов: `scripts/bake-rig.ts`.
- `platform/` и `ui/` — браузерная обвязка, сохранения, звук и интерфейс.
- `gfx/atmosphere.ts` — лёгкий слой Hi-Bit атмосферы (кэшированные в `OffscreenCanvas` ореолы света фонарей/неона, рефлексы на дороге/набережной, пар изо рта на морозных актах 0/1/3/4/5 и мягкая виньетка до HUD; `renderAtmosphere(ctx, camX, act, length, t)`).
- `gfx/backdrops.ts` — кеширующий загрузчик PNG-панорам `/assets/bg/<id>.png` (silent fallback на процедурный фон) + `drawBackdrop(ctx, id, camX, factor, bottomY, scale)` с бесшовным зацикливанием; Бутово (акты 0 и 1): только `act1_skyline` на параллаксе 0.12, scale 0.78, основание на `PARK_Y - 48`, фильтр `brightness(0.6) saturate(0.85)` (сохраняется/сбрасывается через `ctx.save/restore` в `drawBackdrop(ctx, id, { camX, factor, bottomY, scale, filter })`), процедурные коробки отключены (спрайт — только fallback), ночная дымка `rgba(90,115,155,0.14)` 12px под основанием; `drawProp(ctx, id, x, bottomY, scale, { alpha?, filter? })` для PNG-пропсов `/assets/props/` (id `building_*`/`prop_*` резолвятся в этот путь) с привязкой нижнего края — Бутово (акты 0/1) в `render.ts:butovoWall()`: `building_chayhana` у спавна + `prop_tree`/`prop_bin`, дальше `building_panelka5`/`building_produkty24`/`building_shaurma` и `prop_busstop`/`prop_tree`/`prop_bin` между ними, всё scale 0.5 на `PARK_Y`; сугробы `snowDrift()` у оснований и `curbSnow()` вдоль бордюра, процедурные `streetTree`/`streetBin` у актов 0/1 отключены.

## ЖЕСТКИЕ ПРАВИЛА ЭКОНОМИИ ТОКЕНОВ
1. **Контент и доки:** НЕ читай файлы в `content/**/*.json` и `docs/MASTER.md` в основной сессии. Для чтения или правок сюжета, актов, диалогов и баланса вызывай субагента `content-worker`.
2. **Графика:** НЕ заглядывай в `public/` и `tmp/`. Тяжелые файлы отрисовки (`src/gfx/render.ts`, `src/gfx/sprites/rig.ts`) читай точечно по строкам/символам (`grep`), только если задача напрямую меняет низкоуровневый рендер.
3. **Тесты во время работы:** запускай только один целевой тест-файл в тихом режиме: `npx vitest run tests/<путь>.test.ts --reporter=dot --silent`.
4. **Финальная проверка:** после завершения задачи запускай единую тихую команду `npm run check:ai` (включает `tsc --pretty false`, `eslint --quiet`, `vitest --silent` и межфайловую валидацию `content/`).
5. **Стиль ответов:** отвечай максимально кратко — только список измененных файлов и суть решения, без пересказа кода и вступлений.
