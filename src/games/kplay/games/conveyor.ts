import {
  FONT, W, drawLabel, drawSky, drawSlab, hit, isOrder, islandTone, shuffle, speedFor, stoneTone, targetsOf,
  type GameFactory,
} from '../shared'

/**
 * 分類輸送帶（自然、安全、自理、健康島）：卡片在輸送帶上滑過來
 * 選擇題：點正確的卡片，它會飛進箱子；點錯、或正確的卡片掉下輸送帶都算錯
 * 排順序題：卡片在輸送帶上繞圈，照順序一張一張點，全部點對才算過
 */
const BELT_Y = 168
const CARD_W = 168
const CARD_H = 66
const GAP = 36
const BOX = { x: 176, y: 286, w: 128, h: 50 }

type Card = { label: string; correct: boolean; x: number; state: 'ride' | 'fly' | 'drop'; t: number; fx: number; fy: number; no?: number }

export const createConveyor: GameFactory = (ctx) => {
  const { k, pal, fx } = ctx
  const tone = islandTone(pal)
  const stone = stoneTone(k, pal)
  const v = k.vec2

  let cards: Card[] = []
  let active = false
  let speed = 1
  let t = 0
  let loop = false
  let need: string[] = []
  let step = 0
  let boxPulse = 0

  const cardY = (c: Card) => {
    if (c.state === 'ride') return BELT_Y - CARD_H
    if (c.state === 'fly') {
      const p = Math.min(1, c.t * 2.2)
      return c.fy + (BOX.y - 30 - c.fy) * p - Math.sin(p * Math.PI) * 60
    }
    return BELT_Y - CARD_H + c.t * c.t * 600
  }
  const cardX = (c: Card) => {
    if (c.state === 'fly') {
      const p = Math.min(1, c.t * 2.2)
      return c.fx + (BOX.x + BOX.w / 2 - CARD_W / 2 - c.fx) * p
    }
    return c.x
  }

  const end = (ok: boolean, x: number, y: number) => {
    active = false
    const at = v(x, y)
    if (ok) {
      ctx.sfx('correct', 0.55)
      fx.burst(at, true)
      fx.float('+1', at.add(0, -30), pal.mint)
    } else {
      ctx.sfx('wrong', 0.45)
      fx.burst(at, false, 10)
      fx.shake(6)
    }
    ctx.report(ok)
  }

  k.onMousePress(() => {
    if (!active) return
    const p = k.mousePos()
    for (const c of cards) {
      if (c.state !== 'ride') continue
      if (!hit(p, c.x, BELT_Y - CARD_H, CARD_W, CARD_H, 10)) continue
      const cx = c.x + CARD_W / 2
      const cy = BELT_Y - CARD_H / 2
      if (loop) {
        if (c.label === need[step]) {
          step++
          c.no = step
          c.state = 'fly'
          c.t = 0
          c.fx = c.x
          c.fy = BELT_Y - CARD_H
          if (step >= need.length) end(true, cx, cy)
          else {
            ctx.sfx('tap', 0.5)
            fx.sparkle(v(cx, cy), pal.mint)
          }
        } else {
          c.state = 'drop'
          c.t = 0
          end(false, cx, cy)
        }
      } else {
        c.state = c.correct ? 'fly' : 'drop'
        c.t = 0
        c.fx = c.x
        c.fy = BELT_Y - CARD_H
        end(c.correct, cx, cy)
      }
      return
    }
  })

  k.onUpdate(() => {
    const dt = k.dt()
    t += dt
    boxPulse = Math.max(0, boxPulse - dt * 2)
    const vx = 52 * speed * (active ? 1 : 2.4)
    const span = cards.length * (CARD_W + GAP)
    for (const c of cards) {
      if (c.state === 'ride') {
        c.x -= vx * dt
        if (c.x < -CARD_W) {
          if (loop && active) c.x += Math.max(span, W + CARD_W)
          else if (c.correct && active) {
            c.state = 'drop'
            c.t = 0
            end(false, 40, BELT_Y)
          }
        }
      } else {
        const was = c.t
        c.t += dt
        if (c.state === 'fly' && was < 0.45 && c.t >= 0.45) boxPulse = 1
      }
    }
  })

  k.onDraw(() => {
    drawSky(k, pal)
    // 輸送帶：長石台 + 滾動的刻痕
    drawSlab(k, { x: -20, y: BELT_Y, w: W + 10, h: 26, d: 14, tone: stone, cut: 0 })
    for (let i = 0; i < 14; i++) {
      const x = ((i * 40 - t * 52 * speed) % (W + 40) + W + 40) % (W + 40) - 20
      k.drawRect({ pos: v(x, BELT_Y + 4), width: 6, height: 18, color: stone.right, opacity: 0.5 })
    }
    // 收集箱
    const lift = boxPulse * 6
    drawSlab(k, { x: BOX.x, y: BOX.y - lift, w: BOX.w, h: BOX.h, d: 18, tone, cut: 10 })
    k.drawText({ text: loop ? `${step} / ${need.length}` : '放這裡', pos: v(BOX.x + BOX.w / 2, BOX.y + BOX.h / 2 - lift), anchor: 'center', size: 18, font: FONT, color: pal.paper })

    for (const c of cards) {
      const op = c.state === 'drop' ? Math.max(0, 1 - c.t * 1.6) : c.state === 'fly' ? Math.max(0, 1 - Math.max(0, c.t - 0.4) * 4) : 1
      if (op <= 0) continue
      const x = cardX(c)
      const y = cardY(c)
      drawSlab(k, { x, y, w: CARD_W, h: CARD_H, d: 8, tone: { top: pal.paper, left: pal.paper, right: pal.stone }, cut: 10, opacity: op })
      drawLabel(k, c.label, v(x + CARD_W / 2, y + CARD_H / 2), { color: pal.ink, width: CARD_W - 18, size: c.label.length > 8 ? 16 : 20, opacity: op })
      if (c.no) k.drawText({ text: String(c.no), pos: v(x + 14, y + 12), anchor: 'center', size: 14, font: FONT, color: pal.deep, opacity: op })
    }

    if (loop) {
      // 排順序的進度格
      const n = need.length
      const w = 34
      const x0 = W / 2 - (n * (w + 6)) / 2
      for (let i = 0; i < n; i++) {
        drawSlab(k, { x: x0 + i * (w + 6), y: 40, w, h: 28, d: 5, tone: i < step ? { top: pal.mint, left: pal.mint, right: pal.deep } : { top: pal.paper, left: pal.paper, right: pal.stone }, cut: 6, shadow: false })
        k.drawText({ text: String(i + 1), pos: v(x0 + i * (w + 6) + w / 2, 54), anchor: 'center', size: 15, font: FONT, color: pal.ink })
      }
    }
  })

  return {
    peek: () => cards.filter((c) => c.state === 'ride' && c.x > -CARD_W / 2 && c.x < W - CARD_W / 2).map((c) => ({ label: c.label, correct: loop ? c.label === need[step] : c.correct, x: c.x + CARD_W / 2, y: BELT_Y - CARD_H / 2 })),
    setQuestion(q, n) {
      speed = speedFor(n) * (isOrder(q) ? 0.8 : 1)
      step = 0
      if (isOrder(q)) {
        loop = true
        need = q.correctOrder.slice()
        cards = shuffle(q.items).map((label, i) => ({ label, correct: true, x: W + 20 + i * (CARD_W + GAP), state: 'ride', t: 0, fx: 0, fy: 0 }))
      } else {
        loop = false
        need = []
        cards = targetsOf(q, 3).map((tg, i) => ({ ...tg, x: W + 20 + i * (CARD_W + GAP), state: 'ride', t: 0, fx: 0, fy: 0 }))
      }
      active = true
    },
  }
}
