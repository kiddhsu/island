// 單一尺寸的畫面巡檢：選人頁、地圖、11 座島介紹頁、10 種作答畫面＋答錯卡、結算頁、魔王關、圍棋
// 用法：node drive.mjs sweep.mjs <尺寸名>（尺寸由 VW / VH 決定；每種尺寸用全新的 UX_PROFILE）
import { ISLAND_IDS, GAME_IDS, pathOf, enter, seedStars, peek, tapAt, sampleOverlap, measure, ctaInView, axe, mapLabelOverlap } from './lib.mjs'

const waitFor = async (page, fn, ms) => {
  const t0 = Date.now()
  while (Date.now() - t0 < ms) {
    if (await fn()) return true
    await page.waitForTimeout(250)
  }
  return false
}

export default async ({ page, shot, base, record, tools }) => {
  /* 第一次進站 → 選人頁 */
  await page.goto(base + '/')
  await page.waitForTimeout(2500)
  if (pathOf(page) !== '/profiles') record('info', '第一次進站', `停在 ${pathOf(page)}，不是選人頁`)
  await shot('profiles-first', true)
  await measure(page, record, '選人頁')
  await axe(page, record, '選人頁', tools)

  await page.getByRole('button', { name: '編輯' }).first().click()
  await page.waitForTimeout(500)
  await shot('profile-edit')
  await measure(page, record, '編輯探險家')
  await ctaInView(page, record, '編輯探險家', '.confirm-card button:has-text("儲存")')
  await page.getByRole('button', { name: '先不要' }).click()

  await page.getByRole('button', { name: /改為小/ }).first().click()
  await page.waitForTimeout(400)
  await shot('confirm-grade')
  await measure(page, record, '改年級確認框')
  await page.getByRole('button', { name: '先不要' }).click()

  /* 地圖、清單、詳細卡 */
  await page.locator('.profile-main').first().click()
  await page.waitForTimeout(2500)
  await shot('map')
  await measure(page, record, '地圖')
  await mapLabelOverlap(page, record, '地圖')
  await axe(page, record, '地圖', tools)
  await page.getByRole('button', { name: '清單' }).click()
  await page.waitForTimeout(700)
  await shot('map-list')
  await measure(page, record, '島嶼清單')
  await page.getByRole('button', { name: '關閉' }).click()
  await page.waitForTimeout(400)
  const pill = page.locator('.map-pill-float.is-expanded').first()
  if (await pill.isVisible().catch(() => false)) {
    await pill.click({ force: true })
    await page.waitForTimeout(1000)
    await shot('map-detail')
    await measure(page, record, '地圖詳細卡')
    await ctaInView(page, record, '地圖詳細卡', 'button:has-text("進入此島")')
  } else record('info', '地圖詳細卡', '找不到可點的島名標籤')

  /* 11 座島介紹頁 */
  for (const id of ISLAND_IDS) {
    await page.goto(base + '/island/' + id)
    await page.waitForTimeout(900)
    await shot('hub-' + id, true)
    await measure(page, record, '介紹頁 ' + id)
    await ctaInView(page, record, '介紹頁 ' + id, id === 'go' ? 'button:has-text("開始下棋")' : 'button:has-text("開始探險")')
  }
  await axe(page, record, '介紹頁 go', tools)
  await page.goto(base + '/island/number')
  await page.waitForTimeout(800)
  await axe(page, record, '介紹頁 number', tools)

  /* 10 種作答畫面：作答中截圖、目標重疊取樣、故意答錯看答錯卡 */
  let confirmShot = false
  for (const id of GAME_IDS) {
    await page.goto(base + '/island/' + id + '/play')
    await page.waitForTimeout(6500)
    await shot('play-' + id)
    await measure(page, record, '作答 ' + id)
    const ov = await sampleOverlap(page, 3000)
    if (ov.overlaps) record('tradeoff', '作答 ' + id, `遊戲目標可能重疊 ${ov.overlaps} 次（取樣 ${ov.samples} 次，請看截圖確認）`)
    const tapped = await waitFor(page, async () => {
      const t = (await peek(page)).find((x) => !x.correct)
      if (!t) return false
      await tapAt(page, t.x, t.y)
      return true
    }, 15000)
    if (tapped && (await waitFor(page, () => page.locator('.kplay-reveal').isVisible().catch(() => false), 4000))) {
      await page.waitForTimeout(300)
      await shot('reveal-' + id)
      await measure(page, record, '答錯卡 ' + id)
    } else record('info', '答錯卡 ' + id, '這次沒有成功觸發答錯卡')
    await page.waitForTimeout(1000)
    await page.locator('.kplay-reveal').click().catch(() => {})
    if (!confirmShot) {
      await page.getByRole('button', { name: '離開' }).click().catch(() => {})
      await page.waitForTimeout(500)
      if (await page.locator('.confirm-card').isVisible().catch(() => false)) {
        await shot('confirm-leave')
        await measure(page, record, '離開確認框')
        confirmShot = true
      }
    }
  }

  /* 結算頁：心用完（3 題錯）、全對 */
  await page.goto(base + '/island/number/play')
  await waitFor(page, async () => pathOf(page).endsWith('/result'), 90000)
  await page.waitForTimeout(1200)
  await shot('result-livesout', true)
  await measure(page, record, '結算頁（心用完）')
  await ctaInView(page, record, '結算頁（心用完）', '.result-actions button')
  await axe(page, record, '結算頁', tools)

  await page.goto(base + '/island/chars/play')
  await page.waitForTimeout(4300)
  await waitFor(page, async () => {
    if (pathOf(page).endsWith('/result')) return true
    const g = (await peek(page)).find((x) => x.correct)
    if (g) {
      await tapAt(page, g.x, g.y)
      await page.waitForTimeout(1200)
    }
    return false
  }, 120000)
  await page.waitForTimeout(1200)
  await shot('result-perfect', true)
  await ctaInView(page, record, '結算頁（全對）', '.result-actions button')

  /* 魔王關：心情島 */
  await seedStars(page, 'mood', 2)
  await page.goto(base + '/island/mood')
  await page.waitForTimeout(900)
  await shot('hub-mood-boss', true)
  await page.goto(base + '/island/mood/boss')
  await page.waitForTimeout(4500)
  await shot('boss-play')
  await measure(page, record, '魔王關')
  await waitFor(page, async () => pathOf(page).endsWith('/result'), 120000)
  await page.waitForTimeout(1200)
  await shot('boss-result', true)
  await ctaInView(page, record, '魔王關結算', '.result-actions button')

  /* 圍棋：兩人對下 → 雙方停一手 → 結束卡片 → 看看棋盤 */
  await page.goto(base + '/island/go')
  await page.waitForTimeout(900)
  await page.getByRole('radio', { name: /9 路/ }).click()
  await page.getByRole('radio', { name: /兩人對下/ }).click()
  await page.getByRole('button', { name: '開始下棋' }).click()
  await page.waitForTimeout(1000)
  await shot('go-play')
  await measure(page, record, '圍棋對局')
  const box = await page.locator('.go-board').boundingBox()
  for (const [fx, fy] of [[0.3, 0.3], [0.6, 0.6]]) {
    await page.mouse.click(box.x + box.width * fx, box.y + box.height * fy)
    await page.waitForTimeout(400)
  }
  await page.getByRole('button', { name: /停一手/ }).click()
  await page.waitForTimeout(300)
  await page.getByRole('button', { name: /停一手/ }).click()
  await page.waitForTimeout(1000)
  await shot('go-end')
  await ctaInView(page, record, '圍棋結束', '.go-end .app-btn')
  await page.getByRole('button', { name: '看看棋盤' }).click().catch(() => {})
  await page.waitForTimeout(400)
  await shot('go-peek')
  await measure(page, record, '圍棋看盤面')
}
