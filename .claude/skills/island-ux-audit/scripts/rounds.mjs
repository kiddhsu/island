// 完整回合：每座島照「對、錯、不作答、對…」玩一輪，檢查答錯卡的答案、結算頁的答對數與錯題數
// 用法：node drive.mjs rounds.mjs <尺寸名>；ISLS 可指定島（逗號分隔），預設 10 座答題島；UX_GRADE=2 改玩小二題庫
import { GAME_IDS, pathOf, txt, enter, peek, tapAt } from './lib.mjs'

const PLAN = ['ok', 'wrong', 'miss', 'ok', 'ok', 'ok', 'ok', 'ok']

export default async ({ page, shot, base, record }) => {
  const ids = (process.env.ISLS ?? GAME_IDS.join(',')).split(',')
  // 換題判斷：頂欄文字（心、連擊）＋題目文字＋進度條的狀態（進度條沒有文字，要看 class）
  const head = async () =>
    (await txt(page, '.session-topbar')).replace(/\s+/g, ' ') +
    '|' + (await txt(page, '.play-prompt')) +
    // 一定要給逾時：換到結算頁後沒有進度條，預設會白等 30 秒
    '|' + (await page.locator('.session-progress').innerHTML({ timeout: 1000 }).catch(() => ''))
  const revealOn = () => page.locator('.kplay-reveal').isVisible().catch(() => false)
  await enter(page, base)
  if (process.env.UX_GRADE === '2') {
    // 把這台瀏覽器裡的探險家都切成小二
    await page.evaluate(() => {
      const key = 'island-profiles-v1'
      const store = JSON.parse(localStorage.getItem(key) ?? '{}')
      for (const p of store.profiles ?? []) p.grade = 2
      localStorage.setItem(key, JSON.stringify(store))
    })
  }
  for (const id of ids) {
    await page.goto(base + '/island/' + id + '/play')
    await page.waitForTimeout(4500)
    const row = []
    for (let i = 0; i < 8 && !pathOf(page).endsWith('/result'); i++) {
      const want = PLAN[i]
      const before = await head()
      const t0 = Date.now()
      let right = ''
      while (Date.now() - t0 < 70000) {
        const ts = await peek(page)
        const r = ts.find((t) => t.correct)
        if (r) right = r.label
        if (want !== 'miss') {
          const t = ts.find((t) => t.correct === (want === 'ok'))
          if (t) await tapAt(page, t.x, t.y)
        }
        await page.waitForTimeout(200)
        // 先看是不是已經換到結算頁，再讀頂欄（結算頁沒有頂欄，讀了會白等逾時）
        if (pathOf(page).endsWith('/result') || (await head()) !== before) break
      }
      const secs = ((Date.now() - t0) / 1000).toFixed(0)
      if (want === 'ok') {
        row.push(`對${secs}s`)
        await page.waitForTimeout(300)
        continue
      }
      const t1 = Date.now()
      while (!(await revealOn()) && Date.now() - t1 < 3000) await page.waitForTimeout(100)
      const card = (await txt(page, '.kplay-reveal')).replace(/\s+/g, ' ')
      const good = card.includes('正確答案是') && (!right || card.includes(right))
      if (!good) record('error', '答錯卡 ' + id, `${want === 'miss' ? '不作答' : '答錯'}時答案卡不對：「${card}」，正解「${right}」`)
      row.push(`${want === 'miss' ? '不作答' : '錯'}${secs}s${good ? '✓' : '✗'}`)
      await page.waitForTimeout(900)
      await page.locator('.kplay-reveal').click().catch(() => {})
      await page.waitForTimeout(400)
    }
    await page.waitForTimeout(2200)
    const res = (await txt(page, '.result-card-fx')).replace(/\s+/g, ' ')
    const okRes = pathOf(page).endsWith('/result') && res.includes('答對 6 / 8') && (await page.locator('.result-review li').count()) === 2
    if (!okRes) {
      record('error', '結算 ' + id, `結算不符預期（應為答對 6 / 8、錯題 2 題）：${res.slice(0, 60)}`)
      await shot('round-' + id + '-bad', true)
    }
    console.log(id, row.join(' '), '|', res.slice(0, 30))
  }
}
