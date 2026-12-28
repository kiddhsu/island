import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

/** 建置時間（台灣時間，例如 12.28 21:05），長按首頁標題會浮出，給大人確認目前是哪一版 */
const buildParts = Object.fromEntries(
  new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Taipei',
    month: 'numeric',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  })
    .formatToParts(new Date())
    .map((p) => [p.type, p.value]),
)
const buildDate = `${buildParts.month}.${buildParts.day} ${buildParts.hour}:${buildParts.minute}`

export default defineConfig({
  base: '/island/',
  define: {
    __BUILD_DATE__: JSON.stringify(buildDate),
  },
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      workbox: {
        // three／玩法動畫包體較大；略提高 precache 上限
        maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
        // Google 字型：離線時也要能用同一套字（CSS 先用快取再背景更新，字型檔存一年）
        runtimeCaching: [
          {
            urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
            handler: 'StaleWhileRevalidate',
            options: { cacheName: 'google-fonts-css' },
          },
          {
            urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'google-fonts-files',
              cacheableResponse: { statuses: [0, 200] },
              expiration: { maxEntries: 300, maxAgeSeconds: 60 * 60 * 24 * 365 },
            },
          },
        ],
      },
      includeAssets: [
        'favicon.svg',
        'icon-source.svg',
        'apple-touch-icon.png',
        'pwa-maskable-512.png',
        'sounds/tap.mp3',
        'sounds/correct.mp3',
        'sounds/wrong.mp3',
        'sounds/success.mp3',
        'sounds/enter.mp3',
      ],
      manifest: {
        name: 'Island Quest 學習島',
        short_name: '學習島',
        description: '3D 小島＋柔霧幾何關卡，國小一二年級寓教於樂',
        theme_color: '#d9e4f2',
        background_color: '#d9e4f2',
        display: 'standalone',
        orientation: 'any',
        lang: 'zh-Hant-TW',
        start_url: './',
        scope: './',
        icons: [
          {
            src: 'pwa-192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: 'pwa-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: 'pwa-maskable-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
    }),
  ],
})
