/// <reference types="vitest/config" />
import { defineConfig, loadEnv, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

// Жёсткая CSP только для production-сборки: всё — шрифты, скрипты, service worker —
// грузится с собственного origin. В dev её нет — HMR использует inline-скрипты.
const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "font-src 'self'",
  "connect-src 'self'",
  "worker-src 'self'",
  "manifest-src 'self'",
  "base-uri 'self'",
  "form-action 'none'",
].join('; ')

function contentSecurityPolicy(): Plugin {
  return {
    name: 'content-security-policy',
    apply: 'build',
    transformIndexHtml: () => [
      { tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: CSP }, injectTo: 'head-prepend' },
    ],
  }
}

export default defineConfig(({ mode }) => {
  // Локальные настройки машины — в .env.local (не в git), например:
  //   ALLOWED_HOSTS=setgo.example.com
  // Список через запятую: хосты, с которых dev- и preview-сервер принимают запросы (тоннели).
  const env = loadEnv(mode, process.cwd(), '')
  const allowedHosts = (env.ALLOWED_HOSTS ?? '')
    .split(',')
    .map(h => h.trim())
    .filter(Boolean)

  return {
    // Относительный base — сборка работает на любом хостинге и в подкаталоге.
    base: './',
    plugins: [
      react(),
      contentSecurityPolicy(),
      VitePWA({
        // Новая версия скачивается в фоне и ждёт: приложение предлагает обновиться
        // (src/update.ts), а не перезагружается само — это могло случиться посреди тренировки.
        registerType: 'prompt',
        injectRegister: false,
        pwaAssets: { config: true, overrideManifestIcons: true, injectThemeColor: false },
        manifest: {
          id: './',
          name: 'SetGo — интервальный таймер',
          short_name: 'SetGo',
          description: 'Интервальный таймер для табаты, HIIT, бокса и EMOM',
          lang: 'ru',
          start_url: './',
          scope: './',
          display: 'standalone',
          orientation: 'portrait',
          background_color: '#000000',
          theme_color: '#000000',
          categories: ['health', 'fitness', 'sports'],
        },
        workbox: {
          globPatterns: ['**/*.{js,css,html,svg,png,ico,woff2}'],
        },
        devOptions: { enabled: false },
      }),
    ],
    test: {
      environment: 'node',
      // Не заходить в .direnv: там копии исходников flake-входов, включая nixpkgs.
      include: ['src/**/*.test.{ts,tsx}'],
    },
    server: { allowedHosts },
    preview: { allowedHosts },
  }
})
