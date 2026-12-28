// 斷網檢查（要用 npm run build 後的 vite preview，開發伺服器沒有 service worker）
// 用法：BASE=http://localhost:5182/island node drive.mjs offline.mjs offline
import { pathOf, enter } from './lib.mjs'

export default async ({ page, shot, base, record }) => {
  await enter(page, base)
  await page.waitForTimeout(2000) // 讓 service worker 裝好、快取資源
  await page.goto(base + '/')
  await page.waitForTimeout(2000)
  await page.context().setOffline(true)
  try {
    for (const [where, url, check] of [
      ['斷網 地圖', '/', 'canvas'],
      ['斷網 介紹頁', '/island/mood', 'button:has-text("開始探險")'],
      ['斷網 作答', '/island/mood/play', 'canvas'],
      ['斷網 圍棋', '/island/go', 'button:has-text("開始下棋")'],
    ]) {
      await page.goto(base + url).catch(() => {})
      await page.waitForTimeout(3500)
      const ok = await page.locator(check).first().isVisible().catch(() => false)
      await shot(where.replace(/\s/g, '-'))
      if (!ok) record('error', where, `斷網時打不開（停在 ${pathOf(page)}）`)
    }
  } finally {
    await page.context().setOffline(false)
  }
}
