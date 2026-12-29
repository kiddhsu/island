// UX 巡檢共用工具：遊戲座標、量測、無障礙檢查
import path from 'node:path'

export const ISLAND_IDS = ['zhuyin', 'chars', 'reading', 'number', 'measure', 'safety', 'nature', 'health', 'selfcare', 'mood', 'go']
export const GAME_IDS = ISLAND_IDS.filter((id) => id !== 'go')

export const pathOf = (page) => new URL(page.url()).pathname.replace(/^\/island/, '') || '/'
export const txt = (page, sel) => page.locator(sel).first().innerText({ timeout: 2000 }).catch(() => '')

/** 進站；在選人頁就選第一位探險家 */
export async function enter(page, base) {
  await page.goto(base + '/')
  await page.waitForTimeout(2500)
  if (pathOf(page) === '/profiles') {
    await page.locator('.profile-main').first().click()
    await page.waitForTimeout(2000)
  }
}

/** 直接把某座島的星星設成至少 n 顆（兩個年級都設），用來打開魔王關 */
export async function seedStars(page, islandId, n = 2) {
  await page.evaluate(([id, n]) => {
    for (const k of Object.keys(localStorage)) {
      try {
        const v = JSON.parse(localStorage.getItem(k))
        if (v && v.stars) {
          for (const g of ['g1', 'g2']) v.stars[`${g}:island:${id}`] = Math.max(n, v.stars[`${g}:island:${id}`] || 0)
          localStorage.setItem(k, JSON.stringify(v))
        }
      } catch {}
    }
  }, [islandId, n])
}

/* ───────── KAPLAY 畫布（只有開發模式有 window.__kplay） ───────── */

export async function toPage(page, x, y) {
  return page.evaluate(([x, y]) => {
    const c = window.__kplay?.canvas
    if (!c) return null
    const r = c.getBoundingClientRect()
    const { W, H } = window.__kplay.size ?? { W: 480, H: 360 }
    const s = Math.min(r.width / W, r.height / H)
    return { x: r.left + (r.width - W * s) / 2 + x * s, y: r.top + (r.height - H * s) / 2 + y * s }
  }, [x, y])
}

export const peek = (page) => page.evaluate(() => window.__kplay?.peek() ?? [])

export async function tapAt(page, x, y) {
  const p = await toPage(page, x, y)
  if (!p) return false
  await page.mouse.move(p.x, p.y)
  await page.mouse.down()
  await page.waitForTimeout(40)
  await page.mouse.up()
  return true
}

/** 一段時間內持續抓遊戲目標，看有沒有兩個目標疊在一起（box 是邏輯座標的寬高） */
export async function sampleOverlap(page, ms = 4000, box = { w: 72, h: 52 }) {
  let samples = 0
  let overlaps = 0
  const t0 = Date.now()
  while (Date.now() - t0 < ms) {
    const ts = await peek(page)
    if (ts.length >= 2) {
      samples++
      for (let a = 0; a < ts.length; a++)
        for (let b = a + 1; b < ts.length; b++)
          if (Math.abs(ts[a].x - ts[b].x) < box.w && Math.abs(ts[a].y - ts[b].y) < box.h) overlaps++
    }
    await page.waitForTimeout(150)
  }
  return { samples, overlaps }
}

/* ───────── 版面量測 ───────── */

/**
 * 量這個畫面：左右溢出、太小的按鈕、太小的字、被截斷的文字。
 * 有問題就用 record 記下來；回傳量測值。
 */
export async function measure(page, record, where, { minTarget = 44, minTargetLandscape = 40, minFont = 12 } = {}) {
  const m = await page.evaluate(([minTarget, minTargetLandscape, minFont]) => {
    const land = innerWidth > innerHeight && innerHeight <= 520
    const need = land ? minTargetLandscape : minTarget
    const vis = (el) => {
      const r = el.getBoundingClientRect()
      const cs = getComputedStyle(el)
      return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none' && r.bottom > 0 && r.top < innerHeight * 3
    }
    const label = (el) => (el.innerText || el.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim().slice(0, 20)
    const small = []
    for (const el of document.querySelectorAll('button, a[href], [role="radio"], [role="button"], input')) {
      if (!vis(el)) continue
      const r = el.getBoundingClientRect()
      if (r.height < need - 0.5 || r.width < need - 0.5) small.push(`${label(el) || el.tagName}（${Math.round(r.width)}×${Math.round(r.height)}）`)
    }
    let tiny = []
    for (const el of document.querySelectorAll('p, span, button, li, h1, h2, h3, small, label, a')) {
      if (!vis(el) || !el.childNodes.length) continue
      const own = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())
      if (!own) continue
      const fs = parseFloat(getComputedStyle(el).fontSize)
      if (fs < minFont) tiny.push(`${label(el)}（${fs.toFixed(1)}px）`)
    }
    tiny = [...new Set(tiny)]
    const clipped = []
    for (const el of document.querySelectorAll('button, .app-chip, .app-sub, .app-heading, .play-prompt, .map-pill-float, h1, h2')) {
      if (!vis(el)) continue
      if (el.scrollWidth > el.clientWidth + 2 && getComputedStyle(el).overflowX !== 'visible') clipped.push(label(el))
    }
    return {
      overflowX: document.documentElement.scrollWidth > innerWidth + 1,
      scrollH: document.documentElement.scrollHeight,
      vh: innerHeight,
      small,
      tiny,
      clipped,
    }
  }, [minTarget, minTargetLandscape, minFont])
  if (m.overflowX) record('error', where, '畫面左右溢出')
  if (m.small.length) record('standard', where, '按鈕小於觸控建議大小', m.small)
  if (m.tiny.length) record('standard', where, `字小於 ${minFont}px`, m.tiny.slice(0, 8))
  if (m.clipped.length) record('error', where, '文字被截斷', m.clipped)
  return m
}

/** 主要按鈕要在第一屏：selector 是按鈕，回傳是否在畫面內 */
export async function ctaInView(page, record, where, selector) {
  const loc = page.locator(selector).first()
  const b = await loc.boundingBox().catch(() => null)
  if (!b) {
    record('error', where, `找不到主要按鈕 ${selector}`)
    return false
  }
  const vh = await page.evaluate(() => innerHeight)
  if (b.y + b.height > vh) {
    record('standard', where, `主要按鈕要往下捲才看得到（底部 ${Math.round(b.y + b.height)}，畫面高 ${vh}）`)
    return false
  }
  return true
}

/** 用 axe-core 檢查對比與無障礙（畫布裡的字 axe 看不到，要另外看截圖） */
export async function axe(page, record, where, tools) {
  await page.addScriptTag({ path: path.join(tools, 'node_modules', 'axe-core', 'axe.min.js') }).catch(() => {})
  const res = await page
    .evaluate(async () => {
      if (!window.axe) return null
      const r = await window.axe.run(document, {
        runOnly: { type: 'rule', values: ['color-contrast', 'button-name', 'label', 'image-alt', 'aria-dialog-name', 'link-name', 'document-title'] },
        resultTypes: ['violations'],
      })
      return r.violations.map((v) => ({
        id: v.id,
        n: v.nodes.length,
        nodes: v.nodes.slice(0, 4).map((x) => (x.target || []).join(' ') + (x.any?.[0]?.data?.contrastRatio ? `（對比 ${x.any[0].data.contrastRatio}）` : '')),
      }))
    })
    .catch(() => null)
  if (res === null) {
    record('info', where, 'axe 沒有執行成功')
    return []
  }
  for (const v of res) record('standard', where, `axe：${v.id} ${v.n} 處`, v.nodes)
  return res
}

/** 地圖標籤互相蓋住：展開的標籤彼此重疊算錯；展開的標籤蓋住別座島的編號只記資訊 */
export async function mapLabelOverlap(page, record, where) {
  const r = await page.evaluate(() => {
    const vis = (el) => getComputedStyle(el).visibility !== 'hidden'
    const box = (el) => {
      const b = el.getBoundingClientRect()
      return { name: el.textContent.trim().replace(/\s+/g, ' ').slice(0, 8), l: b.left, r: b.right, t: b.top, b: b.bottom }
    }
    const open = [...document.querySelectorAll('.map-pill-float.is-expanded')].filter(vis).map(box)
    const dots = [...document.querySelectorAll('.map-pill-float.is-dot')].filter(vis).map(box)
    const cross = (a, c) => Math.max(0, Math.min(a.r, c.r) - Math.max(a.l, c.l)) * Math.max(0, Math.min(a.b, c.b) - Math.max(a.t, c.t))
    const pairs = []
    for (let i = 0; i < open.length; i++)
      for (let j = i + 1; j < open.length; j++) if (cross(open[i], open[j]) > 4) pairs.push(`${open[i].name} ↔ ${open[j].name}`)
    const covered = []
    for (const d of dots)
      for (const o of open) {
        const cx = (d.l + d.r) / 2, cy = (d.t + d.b) / 2
        if (cx > o.l && cx < o.r && cy > o.t && cy < o.b) covered.push(`${o.name} 蓋住 ${d.name}`)
      }
    return { pairs, covered, open: open.length }
  })
  if (r.pairs.length) record('error', where, `展開的地圖標籤互相蓋住：${r.pairs.join('、')}`)
  if (r.covered.length) record('info', where, `展開的標籤蓋住別座島的編號：${r.covered.join('、')}`)
  return r
}
