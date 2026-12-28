import {
  FONT, drawLabel, drawSky, drawSlab, islandTone, shuffle, speedFor, stoneTone, targetsOf,
  type GameFactory, type Target,
} from '../shared'

/**
 * 心情彈弓（心情島）：掛著答案牌的幾何氣球往上飄
 * 往後拉再放開射出小石子；也可以直接點氣球，石子會自動飛過去
 * 打中正確的氣球才算對；打錯、或正確的氣球飄走都算錯
 * 橫向：彈弓在左下；直式：彈弓在底部中間，氣球從下面飄上來、升空距離比較長
 */
const BAL_H = 74
const GRAVITY = 520

type Balloon = Target & { x: number; y: number; state: 'up' | 'pop'; t: number; sway: number }
/** lock：直接點氣球時，石子只會打中那一顆，不會半路撞到別顆 */
type Shot = { x: number; y: number; vx: number; vy: number; g: number; lock?: Balloon }

export const createSling: GameFactory = (ctx) => {
  const { k, pal, fx, W, H, portrait } = ctx
  const tone = islandTone(pal)
  const stone = stoneTone(k, pal)
  const v = k.vec2

  const SLING = portrait ? { x: W / 2, y: H - 64 } : { x: 62, y: 300 }
  /** 橫向：彈弓右邊的空間平均切三格，氣球放在格子中間；格子窄時氣球跟著縮小，不超出舞台也不重疊 */
  const LAND_LO = 140
  const LAND_CELL = (W - LAND_LO - 12) / 3
  const BAL_W = portrait ? 104 : Math.min(124, Math.floor(LAND_CELL - 10))
  const LAND_XS = [0, 1, 2].map((i) => LAND_LO + LAND_CELL * (i + 0.5))
  /** 直式比較高：氣球上升與石子力道照高度放大，飛到頂的時間跟橫向差不多 */
  const rise = portrait ? (H / 360) * 0.9 : 1
  const power = 5.2 * Math.sqrt(H / 360)

  let balloons: Balloon[] = []
  let shot: Shot | null = null
  let active = false
  let speed = 1
  let t = 0
  let drag: { sx: number; sy: number } | null = null

  const velFromDrag = () => {
    if (!drag) return null
    const p = k.mousePos()
    const dx = drag.sx - p.x
    const dy = drag.sy - p.y
    const len = Math.hypot(dx, dy)
    if (len < 14) return null
    const p2 = Math.min(len, 140) * power
    return { vx: (dx / len) * p2, vy: (dy / len) * p2 }
  }

  const rect = (b: Balloon) => ({ x: b.x - BAL_W / 2, y: b.y - 34, w: BAL_W, h: BAL_H + 34 })

  k.onMousePress(() => {
    if (!active || shot) return
    const p = k.mousePos()
    drag = { sx: p.x, sy: p.y }
  })

  k.onMouseRelease(() => {
    if (!active || shot || !drag) {
      drag = null
      return
    }
    const vel = velFromDrag()
    if (vel) {
      shot = { x: SLING.x, y: SLING.y - 30, vx: vel.vx, vy: vel.vy, g: GRAVITY }
    } else {
      // 直接點：點到哪顆氣球，石子就鎖定那顆飛過去；沒點到氣球就不發射
      const p = k.mousePos()
      const pad = 16
      const lock = balloons.find((b) => {
        if (b.state !== 'up') return false
        const r = rect(b)
        return p.x > r.x - pad && p.x < r.x + r.w + pad && p.y > r.y - pad && p.y < r.y + r.h + pad
      })
      if (!lock) {
        drag = null
        return
      }
      shot = { x: SLING.x, y: SLING.y - 30, vx: 0, vy: 0, g: 0, lock }
    }
    ctx.sfx('tap', 0.5)
    drag = null
  })

  const end = (ok: boolean, x: number, y: number) => {
    active = false
    const at = v(x, y)
    if (ok) {
      ctx.sfx('correct', 0.55)
      fx.burst(at, true, 22)
      fx.float('+1', at.add(0, -30), pal.mint)
    } else {
      ctx.sfx('wrong', 0.45)
      fx.burst(at, false, 12)
      fx.shake(6)
    }
    ctx.report(ok)
  }

  k.onUpdate(() => {
    const dt = k.dt()
    t += dt
    for (const b of balloons) {
      b.t += dt
      if (b.state === 'up') {
        b.y -= 32 * rise * speed * (active ? 1 : 3) * dt
        if (b.correct && active && b.y + BAL_H < 0) end(false, b.x, 20)
      }
    }
    if (shot?.lock) {
      // 追著鎖定的氣球飛（氣球一直在往上飄）
      const b = shot.lock
      const tx = b.x
      const ty = b.y + 10
      const dx = tx - shot.x
      const dy = ty - shot.y
      const len = Math.hypot(dx, dy)
      const step = 680 * dt
      if (len <= step + 4 || b.state !== 'up') {
        shot = null
        if (active && b.state === 'up') {
          b.state = 'pop'
          b.t = 0
          end(b.correct, b.x, b.y + BAL_H / 2)
        }
      } else {
        shot.x += (dx / len) * step
        shot.y += (dy / len) * step
      }
    } else if (shot) {
      shot.vy += shot.g * dt
      shot.x += shot.vx * dt
      shot.y += shot.vy * dt
      // 剛離開彈弓的一小段不算碰撞：直式的氣球會從彈弓後面飄過，不能一發射就撞到
      if (active && Math.hypot(shot.x - SLING.x, shot.y - SLING.y + 30) > 44) {
        for (const b of balloons) {
          if (b.state !== 'up') continue
          const r = rect(b)
          const pad = 16
          if (shot.x > r.x - pad && shot.x < r.x + r.w + pad && shot.y > r.y - pad && shot.y < r.y + r.h + pad) {
            b.state = 'pop'
            b.t = 0
            shot = null
            end(b.correct, b.x, b.y + BAL_H / 2)
            break
          }
        }
      }
      if (shot && (shot.x > W + 30 || shot.x < -30 || shot.y > H + 30 || shot.y < -60)) shot = null
    }
  })

  k.onDraw(() => {
    drawSky(k, pal)
    // 地面石台與彈弓
    // 直式的氣球會從彈弓旁邊飄上來：底座窄一點，不要擋住
    const baseW = portrait ? 92 : 150
    drawSlab(k, { x: SLING.x - (portrait ? baseW / 2 + 4 : 72), y: SLING.y + 10, w: baseW, h: 60, d: 14, tone: stone, cut: 14 })
    k.drawPolygon({ pts: [v(SLING.x - 6, SLING.y + 12), v(SLING.x + 6, SLING.y + 12), v(SLING.x + 4, SLING.y - 22), v(SLING.x - 4, SLING.y - 22)], color: pal.deep })
    k.drawPolygon({ pts: [v(SLING.x - 4, SLING.y - 22), v(SLING.x - 20, SLING.y - 44), v(SLING.x - 14, SLING.y - 46), v(SLING.x + 2, SLING.y - 26)], color: pal.deep })
    k.drawPolygon({ pts: [v(SLING.x + 4, SLING.y - 22), v(SLING.x + 20, SLING.y - 44), v(SLING.x + 14, SLING.y - 46), v(SLING.x - 2, SLING.y - 26)], color: pal.deep })

    const vel = velFromDrag()
    const pull = drag && vel ? k.mousePos() : null
    const stoneAt = pull ? v(SLING.x + Math.max(-60, Math.min(60, (pull.x - drag!.sx) * 0.5)), SLING.y - 30 + Math.max(-40, Math.min(50, (pull.y - drag!.sy) * 0.5))) : v(SLING.x, SLING.y - 30)
    if (!shot) {
      k.drawLine({ p1: v(SLING.x - 17, SLING.y - 45), p2: stoneAt, width: 2, color: pal.ink, opacity: 0.6 })
      k.drawLine({ p1: v(SLING.x + 17, SLING.y - 45), p2: stoneAt, width: 2, color: pal.ink, opacity: 0.6 })
      k.drawRect({ pos: stoneAt, width: 13, height: 13, anchor: 'center', angle: 45, color: pal.ink })
    }
    // 瞄準預覽：一排小方塊
    if (vel && !shot) {
      let x = SLING.x
      let y = SLING.y - 30
      let vx = vel.vx
      let vy = vel.vy
      for (let i = 0; i < 14; i++) {
        for (let s = 0; s < 4; s++) {
          vy += GRAVITY * 0.012
          x += vx * 0.012
          y += vy * 0.012
        }
        k.drawRect({ pos: v(x, y), width: 5, height: 5, anchor: 'center', color: pal.ink, opacity: 0.45 - i * 0.025 })
      }
    }
    if (shot) k.drawRect({ pos: v(shot.x, shot.y), width: 12, height: 12, anchor: 'center', angle: t * 600, color: pal.ink })

    for (const b of balloons) {
      const op = b.state === 'pop' ? Math.max(0, 1 - b.t * 3) : 1
      if (op <= 0) continue
      const x = b.x + Math.sin(t * 1.3 + b.sway) * 6
      const y = b.y
      // 氣球：六角菱形，兩面色
      const top = y - 34
      k.drawPolygon({ pts: [v(x, top - 20), v(x + 22, top - 6), v(x + 18, top + 18), v(x, top + 26), v(x - 18, top + 18), v(x - 22, top - 6)], color: b.state === 'pop' ? pal.coral : tone.left, opacity: op })
      k.drawPolygon({ pts: [v(x, top - 20), v(x + 22, top - 6), v(x + 18, top + 18), v(x, top + 26)], color: tone.right, opacity: op })
      k.drawLine({ p1: v(x, top + 26), p2: v(x, y), width: 1.5, color: pal.muted, opacity: op })
      // 答案牌
      drawSlab(k, { x: x - BAL_W / 2, y, w: BAL_W, h: BAL_H - 34, d: 6, tone: { top: pal.paper, left: pal.paper, right: pal.stone }, cut: 8, opacity: op, shadow: false })
      drawLabel(k, b.label, v(x, y + (BAL_H - 34) / 2), { color: pal.ink, width: BAL_W - 12, size: b.label.length > 7 ? 14 : 18, opacity: op })
    }
    if (active && !shot && !drag && t < 3) {
      // 提示放在彈弓旁邊：直式在彈弓上方，橫向在彈弓右邊
      k.drawText({ text: '往後拉再放開，或直接點氣球', pos: portrait ? v(W / 2, SLING.y - 92) : v(SLING.x + 150, SLING.y - 20), anchor: 'center', size: 18, font: FONT, color: pal.muted })
    }
  })

  return {
    peek: () => balloons.filter((b) => b.state === 'up' && b.y < H - 30 && b.y > 10).map((b) => ({ label: b.label, correct: b.correct, x: b.x, y: b.y + 20 })),
    setQuestion(q, n) {
      speed = speedFor(n)
      const ts = targetsOf(q, 3)
      const xs = shuffle(portrait ? [W * 0.2, W * 0.5, W * 0.8] : LAND_XS)
      const gap = portrait ? 90 : 60
      balloons = ts.map((tg, i) => ({ ...tg, x: xs[i]!, y: H + 20 + i * gap, state: 'up', t: 0, sway: Math.random() * 6 }))
      shot = null
      drag = null
      t = 0
      active = true
    },
  }
}
