import {
  W, drawLabel, drawSky, drawSlab, hit, islandTone, shuffle, speedFor, stoneTone, targetsOf,
  type GameFactory, type Target,
} from '../shared'

/**
 * 打地鼠：六個石洞，答案字卡輪流冒出來，看準正確的字點下去
 * 點錯、或時間條走完還沒打到正確的字，都算這題錯；越後面冒得越快
 */
const HOLES = [
  [70, 170], [190, 170], [310, 170],
  [130, 285], [250, 285], [370, 285],
] as const
const CARD_W = 74
const CARD_H = 70

type Mole = Target & { hole: number; up: number; stay: number; state: 'rise' | 'stay' | 'sink' | 'gone'; hitAt: number }

export const createWhack: GameFactory = (ctx) => {
  const { k, pal, fx } = ctx
  const tone = islandTone(pal)
  const stone = stoneTone(k, pal)

  let moles: Mole[] = []
  let targets: Target[] = []
  let active = false
  let spawnIn = 0
  let order: number[] = []
  let speed = 1
  let t = 0
  let bonk: { x: number; y: number; life: number } | null = null
  /** 這題剩下的時間（秒）與總時間 */
  let left = 0
  let total = 1

  const freeHole = () => {
    const used = new Set(moles.filter((m) => m.state !== 'gone').map((m) => m.hole))
    const free = shuffle([0, 1, 2, 3, 4, 5].filter((h) => !used.has(h)))
    return free[0]
  }

  const spawn = () => {
    if (!order.length) order = shuffle(targets.map((_, i) => i))
    const ti = order.shift()!
    const tg = targets[ti]!
    // 同一張卡不要同時冒兩次
    if (moles.some((m) => m.state !== 'gone' && m.label === tg.label)) return
    const hole = freeHole()
    if (hole === undefined) return
    moles.push({ ...tg, hole, up: 0, stay: 1.5 / speed, state: 'rise', hitAt: 0 })
  }

  k.onMousePress(() => {
    if (!active) return
    const p = k.mousePos()
    for (const m of moles) {
      if (m.state === 'gone' || m.up < 0.4) continue
      const [hx, hy] = HOLES[m.hole]!
      const top = hy - CARD_H * m.up
      if (!hit(p, hx - CARD_W / 2, top, CARD_W, CARD_H * m.up, 14)) continue
      active = false
      m.hitAt = t
      m.state = 'sink'
      bonk = { x: hx, y: top + 10, life: 1 }
      const at = k.vec2(hx, top + CARD_H / 2)
      if (m.correct) {
        ctx.sfx('correct', 0.55)
        fx.burst(at, true)
        fx.float('+1', at.add(0, -30), pal.mint)
      } else {
        ctx.sfx('wrong', 0.45)
        fx.burst(at, false, 10)
        fx.shake(6)
      }
      for (const o of moles) if (o !== m && o.state !== 'gone') o.state = 'sink'
      ctx.report(m.correct)
      return
    }
  })

  k.onUpdate(() => {
    const dt = k.dt()
    t += dt
    if (bonk) {
      bonk.life -= dt * 3
      if (bonk.life <= 0) bonk = null
    }
    if (active) {
      left -= dt
      if (left <= 0) {
        active = false
        ctx.sfx('wrong', 0.45)
        fx.shake(5)
        for (const o of moles) o.state = 'sink'
        ctx.report(false)
        return
      }
      spawnIn -= dt
      if (spawnIn <= 0) {
        spawn()
        spawnIn = (0.55 + Math.random() * 0.4) / speed
      }
    }
    for (const m of moles) {
      if (m.state === 'rise') {
        m.up = Math.min(1, m.up + dt * 6)
        if (m.up >= 1) m.state = 'stay'
      } else if (m.state === 'stay') {
        m.stay -= dt
        if (m.stay <= 0) m.state = 'sink'
      } else if (m.state === 'sink') {
        m.up = Math.max(0, m.up - dt * 5)
        if (m.up <= 0) m.state = 'gone'
      }
    }
    moles = moles.filter((m) => m.state !== 'gone')
  })

  k.onDraw(() => {
    drawSky(k, pal)
    // 草地平台
    drawSlab(k, { x: 10, y: 110, w: W - 40, h: 240, d: 20, tone: stone, cut: 20 })
    for (let i = 0; i < HOLES.length; i++) {
      const [hx, hy] = HOLES[i]!
      // 洞口：深色楔形
      k.drawPolygon({ pts: [k.vec2(hx - 46, hy), k.vec2(hx + 46, hy), k.vec2(hx + 36, hy + 16), k.vec2(hx - 36, hy + 16)], color: pal.ink, opacity: 0.55 })
      const m = moles.find((x) => x.hole === i)
      if (m && m.up > 0) {
        // 字卡從洞裡冒上來（只畫洞口以上）
        const h = CARD_H * m.up
        const top = hy - h + 6
        const hitFlash = m.hitAt && t - m.hitAt < 0.25
        drawSlab(k, { x: hx - CARD_W / 2, y: top, w: CARD_W, h, d: 10, tone: hitFlash ? { top: pal.paper, left: m.correct ? pal.mint : pal.coral, right: pal.ink } : tone, cut: 10, shadow: false })
        if (m.up > 0.55) {
          drawLabel(k, m.label, k.vec2(hx, top + Math.min(h, CARD_H) / 2), { color: pal.paper, size: m.label.length > 1 ? 24 : 40 })
        }
      }
      // 洞口前緣（蓋住字卡下半）
      k.drawPolygon({ pts: [k.vec2(hx - 46, hy + 8), k.vec2(hx + 46, hy + 8), k.vec2(hx + 40, hy + 22), k.vec2(hx - 40, hy + 22)], color: stone.left.lerp(pal.ink, 0.1) })
    }
    // 槌子：打下去那一瞬間
    if (bonk) {
      const y = bonk.y - 30 * bonk.life
      k.drawRect({ pos: k.vec2(bonk.x - 22, y - 16), width: 44, height: 22, color: pal.deep, angle: -12 })
      k.drawRect({ pos: k.vec2(bonk.x + 8, y - 14), width: 8, height: 40, color: pal.muted, angle: -12 })
    }
    // 時間條：細長石條，從右往左縮
    if (active || left > 0) {
      const r = Math.max(0, left / total)
      k.drawRect({ pos: k.vec2(40, 36), width: W - 80, height: 10, color: pal.stone, opacity: 0.7 })
      k.drawRect({ pos: k.vec2(40, 36), width: (W - 80) * r, height: 10, color: r < 0.3 ? pal.coral : pal.deep })
    }
    if (!moles.length && !active) {
      k.drawText({ text: '字冒出來時，點正確的那一個', pos: k.vec2(W / 2, 80), anchor: 'center', size: 16, font: '"Noto Sans TC", sans-serif', color: pal.muted })
    }
  })

  return {
    peek: () => moles.filter((m) => m.state !== 'sink' && m.up > 0.6).map((m) => ({ label: m.label, correct: m.correct, x: HOLES[m.hole]![0], y: HOLES[m.hole]![1] - CARD_H / 2 })),
    setQuestion(q, n) {
      speed = speedFor(n)
      targets = targetsOf(q, 4)
      order = []
      spawnIn = 0.2
      total = 11 / speed
      left = total
      active = true
    },
  }
}
