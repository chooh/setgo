# SetGo — интервальный таймер

PWA-таймер для табаты, HIIT, бокса и EMOM: настройка → лента блоков с обратным отсчётом → итог.
Работает офлайн, ставится на домашний экран, не даёт экрану погаснуть во время тренировки.

Приложение: https://chooh.github.io/setgo/ — собирается и выкладывается на GitHub Pages
при каждом push в `main` (`.github/workflows/deploy.yml`).

## Разработка

Окружение — Nix flake (Node.js 24):

```sh
nix develop        # или direnv: echo "use flake" > .envrc && direnv allow
npm install
npm run dev        # http://localhost:5173
npm test
npm run build && npm run preview   # проверка PWA/service worker — только в production-сборке
```

Иконки PWA генерируются при сборке из `public/logo.svg` (`pwa-assets.config.ts`).

Чтобы открыть dev- или preview-сервер через тоннель, добавьте хост в `.env.local` (не в git):
`ALLOWED_HOSTS=setgo.example.com`. Wake Lock и service worker работают только по HTTPS.

## Устройство

- `src/workout.ts` — настройки, пресеты, разворачивание в список блоков.
- `src/timer.ts` — часы тренировки (чистая логика, время передаётся снаружи).
- `src/screens/` — экраны настройки, тренировки и итога.
- `src/sound.ts` — сигналы через Web Audio и вибрация.
