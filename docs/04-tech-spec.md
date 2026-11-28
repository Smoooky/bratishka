# 04. Техническая спецификация (Technical Specification): «БРАТИШКА»

---

## 1. Технологический стек

* **Язык и сборка:** TypeScript 5.x + **Vite** (мгновенный HMR при разработке, сборка продакшн-бандла в один минифицированный ассет-пакет).
* **Рендер:** Нативный HTML5 `CanvasRenderingContext2D` без тяжёлых внешних движков (гарантирует вес кода < 100 КБ и 60 FPS даже на бюджетных смартфонах в WebView Telegram).
* **Кроссплатформенные обёртки:**
  * **Web:** Статический хостинг (GitHub Pages / Cloudflare Pages / Vercel).
  * **Telegram Mini Apps:** Пакет `@twa-dev/sdk` (разворачивание `WebApp.expand()`, тактильная отдача `HapticFeedback.impactOccurred('heavy')` при ударе термокоробом, `CloudStorage` для сохранений).
  * **Steam (Desktop):** Обёртка **Tauri v2** (вес установщика ~8 МБ вместо 150 МБ у Electron) + плагин `tauri-plugin-steamworks` для ачивок.

---

## 2. Архитектура репозитория (`/src`)

```text
/bratishka-game
├── /docs                     # Проектная документация (00..04)
├── /public
│   └── /assets               # Спрайт-листы (.png), шрифт PressStart2P.woff2, треки (.ogg)
├── /src
│   ├── main.ts               # Точка входа, инициализация Canvas и PlatformAdapter
│   ├── /core
│   │   ├── GameLoop.ts       # Фиксированный шаг физики (60 TPS) с интерполяцией рендера
│   │   ├── InputManager.ts   # Единый опрос Keyboard + Touch UI + Gamepad API
│   │   ├── AssetLoader.ts    # Предзагрузка атласов и аудио с прогресс-баром
│   │   └── StateMachine.ts   # Переключение экранов (Title, Intro, Play, Dialog, Cutscene)
│   ├── /platform
│   │   ├── PlatformAdapter.ts # Интерфейс save(), load(), vibrate(), unlockAchievement()
│   │   ├── WebAdapter.ts      # Реализация через localStorage
│   │   ├── TelegramAdapter.ts # Реализация через Telegram WebApp SDK
│   │   └── SteamAdapter.ts    # Реализация через Tauri + Steamworks
│   ├── /entities
│   │   ├── Actor.ts          # Базовый 2.5D-класс (x, y, z, hurtbox, hitbox, аниматор)
│   │   ├── Courier.ts        # Логика игрока, комбо-цепочки, инвентарь
│   │   └── EnemyAI.ts        # Поведение типов врагов (флангирование, блок щитом, боссы)
│   ├── /systems
│   │   ├── CombatSystem.ts   # Проверка пересечения хитбоксов с учётом глубины Y и высоты Z
│   │   ├── KarmaSystem.ts    # Подсчёт кармы, звёзд розыска и модификаторов спавна
│   │   ├── DialogSystem.ts   # Отрисовка и выбор реплик, проверка условий квестов
│   │   └── WeatherSystem.ts  # Снег, отблески сирен и генератор новогодних салютов
│   └── /data
│       ├── acts/             # JSON-конфиги Актов I–VI (волны, декорации, триггеры)
│       └── dialogs.json      # Тексты всех диалогов и сюжетных кат-сцен
├── index.html
├── package.json
└── vite.config.ts
```

---

## 3. Формат данных состояния игрока (`SaveState`)

Сквозной объект, который автоматически сохраняется на старте каждого Акта и передаётся между уровнями:

```json
{
  "version": "1.0.0",
  "currentAct": 1,
  "hp": 100,
  "money": 1500,
  "moneyCounterBroken": false,
  "karma": 0,
  "policeHeat": 0,
  "timeMinutes": 1365,
  "inventory": ["FATHER_WATCH"],
  "flags": {
    "act1_plov_delivered": false,
    "act1_alley_deal": false,
    "act1_taxi_helped": false,
    "act1_watch_pawned": false
  }
}
```

---

## 4. Декларативный формат уровня (`ActConfig.json`)

Все 6 актов собираются без переписывания кода движка — достаточно добавить JSON-описание локации:

```json
{
  "actId": 1,
  "title": "АКТ I. ЮЖНОЕ БУТОВО",
  "length": 2150,
  "walkBoundsY": [114, 168],
  "musicTrack": "bgm_district_night",
  "buildings": [
    { "x": 35, "sprite": "shop_chaikhana", "hasChristmasTree": true },
    { "x": 1390, "sprite": "shop_pawnshop", "hasChristmasTree": false },
    { "x": 1940, "sprite": "metro_entrance", "hasChristmasTree": true }
  ],
  "interactables": [
    { "id": "CHAIKHANA", "x": 105, "dialogId": "dlg_ali_start" },
    { "id": "TAXI", "x": 1120, "dialogId": "dlg_stuck_taxi" }
  ],
  "waves": [
    {
      "triggerX": 660,
      "lockCamera": true,
      "spawns": [
        { "type": "DYNAMIC_BY_HEAT", "offsetX": 330, "y": 124 },
        { "type": "GOPNIK", "offsetX": 345, "y": 146 }
      ]
    }
  ]
}
```

---

## 5. Требования к производительности и QA
1. **Фиксированный игровой тик (`Fixed Timestep`):** Расчёт физики и таймеров должен быть привязан к `dt` (шаг `16.66` мс), чтобы на мониторах 120/144 Гц игра не ускорялась в два раза по сравнению с 60 Гц.
2. **Мобильный UX (Telegram / Web):**
   * Запрет системного скролла, зума щипком и выделения текста (`touch-action: none`, `user-select: none`).
   * Автоматический поворот или предложение перевернуть смартфон в горизонтальный режим (`landscape`) с удобными зонами нажатия по краям экрана.
3. **Аудио-политика браузеров:** Инициализация `AudioContext` строго по первому пользовательскому клику/тапу на стартовом экране.
