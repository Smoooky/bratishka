# Братишка

8-bit beat 'em up про курьера в Москве в новогоднюю ночь. Steam-first (Tauri v2).
Проектная документация — в [`docs/`](docs/), источник истины — файлы `00`–`05`.

## Стек

TypeScript + Vite + HTML5 Canvas (320×180, целочисленное масштабирование), Tauri v2 для десктопа, Vitest для тестов.

## Команды

```bash
npm install
npm run dev          # браузер, http://localhost:1420
npm run tauri dev    # десктопное окно Tauri
npm test             # Vitest
npm run build        # typecheck + сборка в dist/
npm run tauri build  # установщики в src-tauri/target/release/bundle/
```

Для Tauri нужен Rust (stable) и системные зависимости платформы:
<https://v2.tauri.app/start/prerequisites/>.
