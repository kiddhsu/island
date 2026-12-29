// UX 巡檢的瀏覽器驅動：node drive.mjs <步驟檔.mjs> <前綴>
// 環境變數：
//   UX_TOOLS   裝了 playwright-core、axe-core 的資料夾（放在暫存區，不進專案）
//   UX_OUT     這次巡檢的輸出資料夾（截圖放 shots/、量測結果寫進 findings.jsonl）
//   UX_PROFILE 瀏覽器使用者資料夾（每種尺寸用不同的，避免互相影響）
//   VW / VH    畫面寬高；BASE 網站網址（預設 http://localhost:5181/island）
//   EDGE       Edge 執行檔路徑（預設 Windows 的安裝位置）
import { createRequire } from 'node:module'
import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

const TOOLS = process.env.UX_TOOLS
const OUT = process.env.UX_OUT
if (!TOOLS || !OUT) {
  console.log('需要設定 UX_TOOLS 和 UX_OUT')
  process.exit(2)
}
const req = createRequire(path.join(TOOLS, 'package.json'))
const { chromium } = req('playwright-core')

const vw = Number(process.env.VW ?? 390)
const vh = Number(process.env.VH ?? 844)
const prefix = process.argv[3] ?? 'x'
const shotsDir = path.join(OUT, 'shots')
fs.mkdirSync(shotsDir, { recursive: true })

const ctx = await chromium.launchPersistentContext(process.env.UX_PROFILE ?? path.join(OUT, 'profile-' + prefix), {
  executablePath: process.env.EDGE ?? 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  headless: true,
  viewport: { width: vw, height: vh },
  isMobile: vw < 1000,
  hasTouch: true,
  locale: 'zh-TW',
})
const page = ctx.pages()[0] ?? (await ctx.newPage())
const errors = []
const base = process.env.BASE ?? 'http://localhost:5181/island'
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message))
page.on('console', (m) => {
  if (m.type() !== 'error') return
  const t = m.text()
  // 資源載入失敗改由下面兩個事件記，才看得到網址
  if (!/^Failed to load resource/.test(t)) errors.push('console: ' + t)
})
page.on('response', (r) => r.status() >= 400 && errors.push(`HTTP ${r.status()}: ${r.url()}`))
page.on('requestfailed', (r) => {
  const u = r.url()
  // 換頁時瀏覽器會中斷還沒下載完的字型、圖片，這不是錯
  if (r.failure()?.errorText === 'net::ERR_ABORTED') return
  // 斷網檢查時，外部網域（字型、Firebase 等）失敗是預期的，只記本站的
  if (!process.env.UX_OFFLINE || u.startsWith(new URL(base).origin)) errors.push(`載入失敗 ${r.failure()?.errorText ?? ''}: ${u}`)
})

let n = 0
const shot = async (name, full = false) => {
  n += 1
  const f = path.join(shotsDir, `${prefix}-${String(n).padStart(2, '0')}-${name}.png`)
  await page.screenshot({ path: f, fullPage: full })
  return f
}

/** 記一筆發現：kind 用 error / standard / tradeoff / info，之後整理成報告 */
const seen = new Set()
const record = (kind, where, msg, data) => {
  // 同一個尺寸裡，同樣的問題（同訊息、同資料）只記一次，例如對話框背後的頁面按鈕
  const key = kind + msg + JSON.stringify(data ?? null)
  if (data && seen.has(key)) return
  seen.add(key)
  const line = { vp: prefix, vw, vh, kind, where, msg, data, url: page.url() }
  fs.appendFileSync(path.join(OUT, 'findings.jsonl'), JSON.stringify(line) + '\n')
  console.log(`[${kind}] ${where}：${msg}`)
}

try {
  const mod = await import(pathToFileURL(path.resolve(process.argv[2])).href)
  await mod.default({ page, shot, base, record, vw, vh, prefix, tools: TOOLS })
} catch (e) {
  console.log('STEP ERROR', e.message.split('\n')[0])
  await shot('error')
  record('error', '腳本', '步驟中斷：' + e.message.split('\n')[0])
}
for (const e of errors) record('error', '頁面錯誤', e)
console.log(errors.length ? `頁面錯誤 ${errors.length} 筆` : 'no page errors')
await ctx.close()
