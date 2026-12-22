import {
  H, W, drawLabel, drawSky, drawSlab, islandTone, speedFor, stoneTone, targetsOf,
  type GameFactory, type Target,
} from '../shared'

/**
 * 接接樂：答案方塊從天上一個一個掉下來，左右拖動石籃，只接正確的
 * 接到錯的、或讓正確的掉下去，都算這題錯
 */
const BASKET_W = 104
const BASKET_Y = 300
const DROP_W = 78
const DROP_H = 48

type Drop = Target & { x: number; y: number; vy: number; delay: number; wobble: number; done: boolean }

export const createCatcher: GameFactory = (ctx) => {
  const { k, pal, fx } = ctx
  const tone = islandTone(pal)
  const stone = stoneTone(k, pal)

  let basketX = W / 2
  let targetX = W / 2
  let drops: Drop[] = []
  let active = false
  let t = 0
  let squash = 0

  // 手指按著拖：籃子跟著手指的 x
  k.onMouseMove((p) => {
    if (k.isMouseDown()) targetX = p.x
  })
  k.onMousePress(() => {
    targetX = k.mousePos().x
  })

  const finish = (ok: boolean, at = k.vec2(basketX, BASKET_Y - 10)) => {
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
    targetX = Math.max(BASKET_W / 2 + 6, Math.min(W - BASKET_W / 2 - 6, targetX))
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
      if (d.y + DROP_H / 2 >= BASKET_Y - 8 && d.y < BASKET_Y + 10 && Math.abs(d.x - basketX) < (BASKET_W + DROP_W) / 2 - 18) {
        d.done = true
        finish(d.correct, k.vec2(d.x, BASKET_Y - 16))
      } else if (d.y - DROP_H / 2 > H && d.correct) {
        // 正確的掉下去了
        d.done = true
        finish(false, k.vec2(d.x, H - 20))
      }
    }
    drops = drops.filter((d) => d.y - DROP_H < H + 20)
  })

  k.onDraw(() => {
    drawSky(k, pal)
    // 遠方浮島
    drawSlab(k, { x: 40, y: 92, w: 80, h: 26, d: 16, tone: { top: pal.sky2, left: pal.sky3, right: pal.sky3.lerp(pal.ink, 0.15) }, shadow: false, opacity: 0.6 })
    drawSlab(k, { x: 330, y: 64, w: 96, h: 30, d: 18, tone: { top: pal.sky2, left: pal.sky3, right: pal.sky3.lerp(pal.ink, 0.15) }, shadow: false, opacity: 0.6 })
    // 地面石台
    drawSlab(k, { x: -10, y: BASKET_Y + 24, w: W + 20, h: 40, d: 0, tone: stone, cut: 0, shadow: false })
    // 掉落的答案方塊（會輕輕左右晃）
    for (const d of drops) {
      if (d.delay > 0) continue
      const x = d.x + Math.sin(t * 3 + d.wobble) * 4 - DROP_W / 2
      const op = d.done ? 0.35 : 1
      drawSlab(k, { x, y: d.y - DROP_H / 2, w: DROP_W, h: DROP_H, d: 9, tone, cut: 9, opacity: op })
      drawLabel(k, d.label, k.vec2(x + DROP_W / 2, d.y), { color: pal.paper, opacity: op, width: DROP_W - 8 })
    }
    // 石籃：梯形量體，接到時壓扁一下
    const sq = Math.sin(squash * Math.PI) * 6
    const bx = basketX - BASKET_W / 2
    const by = BASKET_Y + sq
    k.drawPolygon({ pts: [k.vec2(bx + 4, by + 5), k.vec2(bx + BASKET_W + 4, by + 5), k.vec2(bx + BASKET_W - 10, by + 32), k.vec2(bx + 18, by + 32)], color: pal.ink, opacity: 0.12 })
    k.drawPolygon({ pts: [k.vec2(bx, by), k.vec2(bx + BASKET_W, by), k.vec2(bx + BASKET_W - 14, by + 28), k.vec2(bx + 14, by + 28)], color: tone.left })
    k.drawPolygon({ pts: [k.vec2(bx + BASKET_W / 2, by), k.vec2(bx + BASKET_W, by), k.vec2(bx + BASKET_W - 14, by + 28), k.vec2(bx + BASKET_W / 2, by + 28)], color: tone.right })
    k.drawRect({ pos: k.vec2(bx - 4, by - 6), width: BASKET_W + 8, height: 8, color: tone.top })
    if (!drops.length) {
      k.drawText({ text: '按住畫面左右拖，移動石籃', pos: k.vec2(W / 2, 40), anchor: 'center', size: 16, font: '"Noto Sans TC", sans-serif', color: pal.muted })
    }
  })

  return {
    peek: () => drops.filter((d) => !d.done && d.delay <= 0).map((d) => ({ label: d.label, correct: d.correct, x: d.x, y: d.y })),
    setQuestion(q, n) {
      const sp = speedFor(n)
      const targets = targetsOf(q, 4)
      // 四個位置分散，避免疊在一起
      const slots = [70, 180, 300, 410].sort(() => Math.random() - 0.5)
      drops = targets.map((tg, i) => ({
        ...tg,
        x: slots[i]!,
        y: -DROP_H,
        vy: (62 + Math.random() * 16) * sp,
        delay: i * 0.75 + Math.random() * 0.3,
        wobble: Math.random() * 6,
        done: false,
      }))
      active = true
    },
  }
}
