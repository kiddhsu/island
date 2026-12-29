import {
  FONT, drawLabel, drawSky, drawSlab, hit, isOrder, islandTone, shuffle, speedFor, stoneTone, targetsOf,
  type GameFactory,
} from '../shared'

/**
 * 分類輸送帶（自然、安全、自理、健康島）：卡片在輸送帶上滑過來
 * 選擇題：點正確的卡片，它會飛進箱子；點錯、或正確的卡片掉下輸送帶都算錯
 * 排順序題：卡片在輸送帶上繞圈，照順序一張一張點，全部點對才算過
 * 每一步有一條時間條（約繞一圈多一點），點對一張就補滿；一直不點、時間條走完算錯
 * 直式：輸送帶在畫面中間，收集箱在下方；卡片窄一點，開局前兩張就在輸送帶上，
 * 第三張隨後進來，輸送帶也放慢一點，孩子不用等、也看得到可以比較的選項
 */
type Card = { label: string; correct: boolean; x: number; state: 'ride' | 'fly' | 'drop'; t: number; fx: number; fy: number; no?: number }

export const createConveyor: GameFactory = (ctx) => {
  const { k, pal, fx, W, H, portrait } = ctx
  const tone = islandTone(pal)
  const stone = stoneTone(k, pal)
  const v = k.vec2

  /** 直式：輸送帶放在上方約三分之一，箱子就在下面，眼睛和手指都不用跑太遠 */
  const BELT_Y = portrait ? Math.round(H * 0.36) : 168
  const CARD_W = portrait ? 150 : 168
  const CARD_H = portrait ? 84 : 66
  const GAP = portrait ? 24 : 36
  /** 第一張卡的起點：直式一開始就放在輸送帶右半邊，橫向從畫面外滑進來 */
  const START_X = W - CARD_W - (portrait ? 16 : 24)
  const BOX = portrait ? { x: W / 2 - 79, y: BELT_Y + 120, w: 140, h: 56 } : { x: W / 2 - 64, y: 286, w: 128, h: 50 }
  /** 排順序的進度格放在輸送帶上方 */
  const SLOTS_Y = portrait ? Math.max(36, BELT_Y - CARD_H - 84) : 40

  let cards: Card[] = []
  let active = false
  let speed = 1
  let t = 0
  let loop = false
  let need: string[] = []
  let step = 0
  let boxPulse = 0
  /** 排順序題剩下的時間與總時間（秒）；選擇題不用 */
  let left = 0
  let total = 0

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
            // 下一張可能剛滑過，要等一圈：時間補滿
            left = total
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
    if (loop && active) {
      left -= dt
      if (left <= 0) {
        left = 0
        for (const c of cards) if (c.state === 'ride') {
          c.state = 'drop'
          c.t = 0
        }
        end(false, W / 2, BELT_Y - CARD_H / 2)
        return
      }
    }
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
    const ticks = Math.ceil(W / 40) + 2
    for (let i = 0; i < ticks; i++) {
      const x = ((i * 40 - t * 52 * speed) % (ticks * 40) + ticks * 40) % (ticks * 40) - 20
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
      const size = portrait ? (c.label.length > 6 ? 18 : 24) : c.label.length > 8 ? 16 : 20
      drawSlab(k, { x, y, w: CARD_W, h: CARD_H, d: 8, tone: { top: pal.paper, left: pal.paper, right: pal.stone }, cut: 10, opacity: op })
      drawLabel(k, c.label, v(x + CARD_W / 2, y + CARD_H / 2), { color: pal.ink, width: CARD_W - 18, size, opacity: op })
      if (c.no) k.drawText({ text: String(c.no), pos: v(x + 14, y + 12), anchor: 'center', size: 14, font: FONT, color: pal.deep, opacity: op })
    }

    if (loop && total > 0) {
      // 時間條：細長石條，從右往左縮，剩三成變珊瑚色
      const r = Math.max(0, left / total)
      const y = SLOTS_Y - 22
      k.drawRect({ pos: v(40, y), width: W - 80, height: 10, color: pal.stone, opacity: 0.7 })
      k.drawRect({ pos: v(40, y), width: (W - 80) * r, height: 10, color: r < 0.3 ? pal.coral : pal.deep })
    }
    if (loop) {
      // 排順序的進度格
      const n = need.length
      const w = 34
      const x0 = W / 2 - (n * (w + 6)) / 2
      for (let i = 0; i < n; i++) {
        drawSlab(k, { x: x0 + i * (w + 6), y: SLOTS_Y, w, h: 28, d: 5, tone: i < step ? { top: pal.mint, left: pal.mint, right: pal.deep } : { top: pal.paper, left: pal.paper, right: pal.stone }, cut: 6, shadow: false })
        k.drawText({ text: String(i + 1), pos: v(x0 + i * (w + 6) + w / 2, SLOTS_Y + 14), anchor: 'center', size: 15, font: FONT, color: pal.ink })
      }
    }
  })

  return {
    peek: () => cards.filter((c) => c.state === 'ride' && c.x > -CARD_W / 2 && c.x < W - CARD_W / 2).map((c) => ({ label: c.label, correct: loop ? c.label === need[step] : c.correct, x: c.x + CARD_W / 2, y: BELT_Y - CARD_H / 2 })),
    setQuestion(q, n) {
      // 橫向畫布變寬時，輸送帶跟著加快，卡片走完一趟的時間不變
      // 排順序題橫向放慢一點；直拿本來就慢，不再額外放慢，免得孩子等太久
      speed = speedFor(n) * (isOrder(q) && !portrait ? 0.8 : 1) * (portrait ? 0.8 : W / 480)
      step = 0
      if (isOrder(q)) {
        loop = true
        need = q.correctOrder.slice()
        cards = shuffle(q.items).map((label, i) => ({ label, correct: true, x: START_X + i * (CARD_W + GAP), state: 'ride', t: 0, fx: 0, fy: 0 }))
        const lap = Math.max(cards.length * (CARD_W + GAP), W + CARD_W) / (52 * speed)
        // 每一步的時間：夠卡片繞一圈，但不作答時最多約 20 秒（卡片繞一圈比較久時，至少給一圈）
        total = Math.min(lap * 1.15 + 4 / speed, Math.max(20, lap + 1))
        left = total
      } else {
        loop = false
        need = []
        total = 0
        left = 0
        cards = targetsOf(q, 3).map((tg, i) => ({ ...tg, x: START_X + i * (CARD_W + GAP), state: 'ride', t: 0, fx: 0, fy: 0 }))
      }
      active = true
    },
  }
}
