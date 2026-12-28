import {
  FONT, drawLabel, drawSky, drawSlab, islandTone, speedFor, stoneTone, targetsOf,
  type GameFactory, type Target,
} from '../shared'

/**
 * 接接樂：答案方塊從天上一個一個掉下來，左右拖動石籃，只接正確的
 * 接到錯的、或讓正確的掉下去，都算這題錯
 * 落點有五個；每題開始時石籃滑到最近的落點，那個落點這題不會掉答案，
 * 所以孩子一定要自己拖過去才接得到（停在原地不會被「自動接到」）
 * 直式版面落下距離比較長：速度照比例加快，但多留一點反應時間
 */
type Drop = Target & { x: number; y: number; vy: number; delay: number; wobble: number; done: boolean }

export const createCatcher: GameFactory = (ctx) => {
  const { k, pal, fx, W, H, portrait } = ctx
  const tone = islandTone(pal)
  const stone = stoneTone(k, pal)
  const v = k.vec2

  const BASKET_W = portrait ? 88 : 104
  const BASKET_Y = H - 60
  const DROP_W = portrait ? 72 : 78
  const DROP_H = 48
  /** 落下距離比橫向長多少：橫向 300 + 48 */
  const fall = (BASKET_Y + DROP_H) / 348
  const fallSpeed = portrait ? fall * 0.88 : 1

  let basketX = W / 2
  let targetX = W / 2
  let drops: Drop[] = []
  let active = false
  let t = 0
  let squash = 0
  /** 石籃能到的範圍 */
  const minX = BASKET_W / 2 + 6
  const maxX = W - BASKET_W / 2 - 6
  /** 五個落點平均分在石籃能到的範圍內：相鄰落點的距離大於接到的距離，停在一個落點接不到隔壁的 */
  const SLOTS = [0, 1, 2, 3, 4].map((i) => Math.round(minX + ((maxX - minX) * i) / 4))
  /** 方塊和石籃至少要重疊這麼多才算接到 */
  const CATCH = (BASKET_W + DROP_W) / 2 - 26

  // 手指按著拖：籃子跟著手指的 x
  k.onMouseMove((p) => {
    if (k.isMouseDown()) targetX = p.x
  })
  k.onMousePress(() => {
    targetX = k.mousePos().x
  })

  const finish = (ok: boolean, at = v(basketX, BASKET_Y - 10)) => {
    if (!active) return
    active = false
    if (ok) {
      ctx.sfx('correct', 0.55)
      fx.burst(at, true)
      fx.float('+1', at.add(0, -24), pal.mint)
      squash = 1
    } else {
      ctx.sfx('wrong', 0.45)
      fx.burst(at, false, 10)
      fx.shake(6)
    }
    // 其他還在掉的變淡退場
    for (const d of drops) d.done = true
    ctx.report(ok)
  }

  k.onUpdate(() => {
    const dt = k.dt()
    t += dt
    targetX = Math.max(minX, Math.min(maxX, targetX))
    basketX += (targetX - basketX) * Math.min(1, dt * 18)
    squash = Math.max(0, squash - dt * 3)
    for (const d of drops) {
      if (d.delay > 0) {
        d.delay -= dt
        continue
      }
      d.y += d.vy * dt
      if (d.done) continue
      // 落到籃子口：x 有重疊就算接到
      if (d.y + DROP_H / 2 >= BASKET_Y - 8 && d.y < BASKET_Y + 10 && Math.abs(d.x - basketX) < CATCH) {
        d.done = true
        finish(d.correct, v(d.x, BASKET_Y - 16))
      } else if (d.y - DROP_H / 2 > H && d.correct) {
        // 正確的掉下去了
        d.done = true
        finish(false, v(d.x, H - 20))
      }
    }
    drops = drops.filter((d) => d.y - DROP_H < H + 20)
  })

  const farTone = { top: pal.sky2, left: pal.sky3, right: pal.sky3.lerp(pal.ink, 0.15) }

  k.onDraw(() => {
    drawSky(k, pal)
    // 遠方浮島
    drawSlab(k, { x: W * 0.08, y: H * 0.26, w: 80, h: 26, d: 16, tone: farTone, shadow: false, opacity: 0.6 })
    drawSlab(k, { x: W - 150, y: H * 0.18, w: 96, h: 30, d: 18, tone: farTone, shadow: false, opacity: 0.6 })
    if (portrait) drawSlab(k, { x: W * 0.4, y: H * 0.5, w: 70, h: 22, d: 14, tone: farTone, shadow: false, opacity: 0.45 })
    // 地面石台
    drawSlab(k, { x: -10, y: BASKET_Y + 24, w: W + 20, h: 40, d: 0, tone: stone, cut: 0, shadow: false })
    // 掉落的答案方塊（會輕輕左右晃）
    for (const d of drops) {
      if (d.delay > 0) continue
      const x = d.x + Math.sin(t * 3 + d.wobble) * 4 - DROP_W / 2
      const op = d.done ? 0.35 : 1
      drawSlab(k, { x, y: d.y - DROP_H / 2, w: DROP_W, h: DROP_H, d: 9, tone, cut: 9, opacity: op })
      drawLabel(k, d.label, v(x + DROP_W / 2, d.y), { color: pal.ink, opacity: op, width: DROP_W - 8 })
    }
    // 石籃：梯形量體，接到時壓扁一下
    const sq = Math.sin(squash * Math.PI) * 6
    const bx = basketX - BASKET_W / 2
    const by = BASKET_Y + sq
    k.drawPolygon({ pts: [v(bx + 4, by + 5), v(bx + BASKET_W + 4, by + 5), v(bx + BASKET_W - 10, by + 32), v(bx + 18, by + 32)], color: pal.ink, opacity: 0.12 })
    k.drawPolygon({ pts: [v(bx, by), v(bx + BASKET_W, by), v(bx + BASKET_W - 14, by + 28), v(bx + 14, by + 28)], color: tone.left })
    k.drawPolygon({ pts: [v(bx + BASKET_W / 2, by), v(bx + BASKET_W, by), v(bx + BASKET_W - 14, by + 28), v(bx + BASKET_W / 2, by + 28)], color: tone.right })
    k.drawRect({ pos: v(bx - 4, by - 6), width: BASKET_W + 8, height: 8, color: tone.top })
    if (!drops.length) {
      k.drawText({ text: '按住畫面左右拖，移動石籃', pos: v(W / 2, 40), anchor: 'center', size: 18, font: FONT, color: pal.muted })
    }
  })

  return {
    peek: () => drops.filter((d) => !d.done && d.delay <= 0).map((d) => ({ label: d.label, correct: d.correct, x: d.x, y: d.y })),
    setQuestion(q, n) {
      const sp = speedFor(n) * fallSpeed
      const targets = targetsOf(q, 4)
      // 石籃先滑到最近的落點；答案掉在另外四個落點
      let home = 0
      SLOTS.forEach((x, i) => {
        if (Math.abs(x - basketX) < Math.abs(SLOTS[home]! - basketX)) home = i
      })
      targetX = SLOTS[home]!
      // 掉落順序避開「相鄰落點接連掉下來」：直式畫布窄，相鄰字卡會疊在一起
      const free = SLOTS.map((_, i) => i).filter((i) => i !== home)
      let order = free
      for (let tries = 0; tries < 40; tries++) {
        order = [...free].sort(() => Math.random() - 0.5)
        if (order.every((s, i) => i === 0 || Math.abs(s - order[i - 1]!) > 1)) break
      }
      const slots = order.map((i) => SLOTS[i]!)
      drops = targets.map((tg, i) => ({
        ...tg,
        x: slots[i]!,
        y: -DROP_H,
        // 速度幾乎一樣，後面的字卡不會追上前面的
        vy: (68 + Math.random() * 3) * sp,
        delay: i * 0.75 + Math.random() * 0.3,
        wobble: Math.random() * 6,
        done: false,
      }))
      active = true
    },
  }
}
