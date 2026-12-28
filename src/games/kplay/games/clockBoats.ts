import {
  FONT, drawLabel, drawSky, drawSlab, hit, islandTone, shuffle, speedFor, stoneTone, targetsOf,
  type GameFactory, type Target,
} from '../shared'

/**
 * 鐘塔守衛（時鐘島）：鐘塔上的指針指出時間，小船載著時刻開過來
 * 點載著正確時刻的船；點錯、或正確的船開走了都算錯
 * 橫向：鐘塔在左上、兩條航道；直式：鐘塔放大在上半部，小船在下半部（夠高時三條航道）
 */

/** 從題目讀出指針：「時針指 X、分針指 Y」 */
export function parseClock(prompt: string): { hour: number; minute: number } | null {
  const m = prompt.match(/時針指\s*(\d+)\s*[、,，]\s*分針指\s*(\d+)/)
  if (!m) return null
  const h = Number(m[1])
  const mn = Number(m[2])
  if (!Number.isFinite(h) || !Number.isFinite(mn)) return null
  return { hour: ((h - 1 + 12) % 12) + 1, minute: (mn % 12) * 5 }
}

const BOAT_W = 128
const BOAT_H = 44

type Boat = Target & { x: number; y: number; state: 'sail' | 'win' | 'sink'; t: number }

export const createClockBoats: GameFactory = (ctx) => {
  const { k, pal, fx, W, H, portrait } = ctx
  const tone = islandTone(pal)
  const stone = stoneTone(k, pal)
  const v = k.vec2

  // 版面
  const R = portrait ? 82 : 66
  const CX = portrait ? W / 2 : 96
  const CY = portrait ? Math.max(112, Math.round(H * 0.22)) : 128
  /** 水面上緣 */
  const WATER = portrait ? CY + R + 60 : 236
  const LANES = (() => {
    if (!portrait) return [262, 318]
    const top = WATER + 66
    const bottom = H - 24
    const n = bottom - top >= 240 ? 3 : 2
    return Array.from({ length: n }, (_, i) => Math.round(top + ((bottom - top) * i) / (n - 1)))
  })()
  /** 同一題的船在 x 上的間隔：航道多時可以排緊一點 */
  const GAP = LANES.length >= 3 ? 112 : 124
  const TOWER = portrait ? { w: 124, top: CY + R - 30 } : { w: 104, top: CY + 40 }

  let boats: Boat[] = []
  let clock: { hour: number; minute: number } | null = null
  let active = false
  let speed = 1
  let t = 0

  const finish = (ok: boolean, at: ReturnType<typeof v>) => {
    if (!active) return
    active = false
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
    for (const b of boats) {
      if (b.state !== 'sail') continue
      if (!hit(p, b.x - BOAT_W / 2, b.y - BOAT_H - 22, BOAT_W, BOAT_H + 34, 12)) continue
      b.state = b.correct ? 'win' : 'sink'
      b.t = 0
      finish(b.correct, v(b.x, b.y - 20))
      return
    }
  })

  k.onUpdate(() => {
    const dt = k.dt()
    t += dt
    for (const b of boats) {
      b.t += dt
      if (b.state === 'sail') {
        b.x -= 46 * speed * dt
        if (b.correct && b.x < -BOAT_W / 2 && active) {
          finish(false, v(30, b.y - 20))
        }
      } else if (b.state === 'win') {
        b.x -= 20 * dt
      } else {
        b.y += 40 * dt
      }
    }
    // 結束後其他船慢慢開走
    if (!active) for (const b of boats) if (b.state === 'sail') b.x -= 90 * dt
  })

  const hand = (deg: number, len: number, width: number, color: ReturnType<typeof k.rgb>) => {
    const a = ((deg - 90) * Math.PI) / 180
    const tip = v(CX + Math.cos(a) * len, CY + Math.sin(a) * len)
    const nx = -Math.sin(a) * width
    const ny = Math.cos(a) * width
    k.drawPolygon({
      pts: [v(CX + nx, CY + ny), tip, v(CX - nx, CY - ny), v(CX - Math.cos(a) * 8, CY - Math.sin(a) * 8)],
      color,
    })
  }

  k.onDraw(() => {
    drawSky(k, pal)
    // 鐘塔：塔身 + 八角鐘面
    drawSlab(k, { x: CX - TOWER.w / 2, y: TOWER.top, w: TOWER.w, h: WATER - TOWER.top + 4, d: 16, tone: stone, cut: 12 })
    const oct = Array.from({ length: 8 }, (_, i) => {
      const a = (i * Math.PI) / 4 + Math.PI / 8
      return v(CX + Math.cos(a) * (R + 10) + 6, CY + Math.sin(a) * (R + 10) + 6)
    })
    k.drawPolygon({ pts: oct, color: tone.right })
    k.drawPolygon({ pts: oct.map((p) => p.add(-6, -6)), color: tone.left })
    const face = Array.from({ length: 8 }, (_, i) => {
      const a = (i * Math.PI) / 4 + Math.PI / 8
      return v(CX + Math.cos(a) * R, CY + Math.sin(a) * R)
    })
    k.drawPolygon({ pts: face, color: pal.paper })
    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI) / 6
      const p = v(CX + Math.sin(a) * (R - 10), CY - Math.cos(a) * (R - 10))
      const big = i % 3 === 0
      k.drawRect({ pos: p, width: big ? 7 : 4, height: big ? 7 : 4, anchor: 'center', angle: i * 30, color: big ? pal.ink : pal.muted })
    }
    for (const [n, i] of [[12, 0], [3, 3], [6, 6], [9, 9]] as const) {
      const a = (i * Math.PI) / 6
      k.drawText({ text: String(n), pos: v(CX + Math.sin(a) * (R - 26), CY - Math.cos(a) * (R - 26)), anchor: 'center', size: portrait ? 18 : 15, font: FONT, color: pal.ink })
    }
    if (clock) {
      // 時針粗短（深色）、分針細長（島色）
      hand((clock.hour % 12) * 30 + clock.minute * 0.5, R * 0.46, 6, pal.ink)
      hand(clock.minute * 6, R * 0.78, 3.5, pal.deep)
    }
    k.drawRect({ pos: v(CX, CY), width: 10, height: 10, anchor: 'center', angle: 45, color: pal.coral })

    // 水面：霧色波帶
    k.drawRect({ pos: v(0, WATER), width: W, height: H - WATER, color: pal.sky3, opacity: 0.85 })
    const band = (H - WATER) / 3
    for (let i = 0; i < 9; i++) {
      const x = ((i * 70 - t * 30) % (W + 70) + W + 70) % (W + 70) - 35
      k.drawRect({ pos: v(x, WATER + 12 + (i % 3) * band), width: 28, height: 3, color: pal.paper, opacity: 0.6 })
    }

    for (const b of boats) {
      const bob = Math.sin(t * 2.4 + b.x * 0.03) * 2
      const y = b.y + bob
      const op = b.state === 'sink' ? Math.max(0, 1 - b.t * 1.4) : 1
      // 船身：梯形楔形
      k.drawPolygon({ pts: [v(b.x - BOAT_W / 2, y - 14), v(b.x + BOAT_W / 2, y - 14), v(b.x + BOAT_W / 2 - 16, y + 6), v(b.x - BOAT_W / 2 + 12, y + 6)], color: b.state === 'win' ? pal.mint : tone.left, opacity: op })
      k.drawPolygon({ pts: [v(b.x - BOAT_W / 2, y - 14), v(b.x + BOAT_W / 2, y - 14), v(b.x + BOAT_W / 2 + 6, y - 20), v(b.x - BOAT_W / 2 + 6, y - 20)], color: tone.top, opacity: op })
      // 船帆：寫著時刻的紙牌
      drawSlab(k, { x: b.x - BOAT_W / 2 + 8, y: y - BOAT_H - 22, w: BOAT_W - 20, h: BOAT_H, d: 6, tone: { top: pal.paper, left: pal.paper, right: pal.stone }, cut: 8, opacity: op, shadow: false })
      drawLabel(k, b.label, v(b.x - 4, y - BOAT_H / 2 - 22), { color: pal.ink, size: 18, opacity: op })
    }
    if (!clock && boats.length) {
      k.drawText({ text: '看鐘塔的時間，點對的船', pos: v(Math.max(CX, 112), CY), anchor: 'center', size: 18, font: FONT, color: pal.muted })
    }
  })

  return {
    peek: () => boats.filter((b) => b.state === 'sail' && b.x > 20 && b.x < W - 20).map((b) => ({ label: b.label, correct: b.correct, x: b.x, y: b.y - BOAT_H / 2 - 18 })),
    setQuestion(q, n) {
      // 橫向畫布變寬時，小船跟著加快，開過畫面的時間不變
      speed = speedFor(n) * (portrait ? 1 : W / 480)
      clock = parseClock(q.prompt)
      const ts = targetsOf(q, 4)
      // 兩條航道：隨機交錯；三條以上：相鄰的船一定在不同航道，點的範圍才不會重疊
      const off = Math.floor(Math.random() * LANES.length)
      const lanes = LANES.length >= 3 ? ts.map((_, i) => (i + off) % LANES.length) : shuffle([0, 1, 0, 1])
      boats = ts.map((tg, i) => ({ ...tg, x: W + 40 + i * GAP, y: LANES[lanes[i]!]!, state: 'sail', t: 0 }))
      active = true
    },
  }
}
