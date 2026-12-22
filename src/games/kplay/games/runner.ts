import {
  H, W, drawHero, drawLabel, drawSky, drawSlab, islandTone, speedFor, stoneTone, targetsOf,
  type GameFactory, type Target,
} from '../shared'

/**
 * 石台快跑：角色在三條浮空石道上一直往前跑，前方出現寫著答案的門
 * 點上／中／下石道（或上下滑）換道，穿過正確答案的門。路上可以撿寶石。
 */
const LANES = [150, 235, 320] as const
const HERO_X = 86
const GATE_W = 92
const GATE_H = 62

type Gate = Target & { lane: number }
/** 一排門（同一題）：一起往左移，各排獨立 */
type Wave = { gates: Gate[]; x: number; judged: boolean }
type Gem = { x: number; lane: number; got: boolean }

export const createRunner: GameFactory = (ctx) => {
  const { k, pal, fx, slow } = ctx
  const tone = islandTone(pal)
  const stone = stoneTone(k, pal)

  let lane = 1
  let heroY: number = LANES[1]
  let t = 0
  let speed = 0
  let scroll = 0
  let waves: Wave[] = []
  let gems: Gem[] = []
  let gemCount = 0
  let jump = 0
  let stumble = 0

  const laneAt = (y: number) => {
    let best = 0
    LANES.forEach((ly, i) => {
      if (Math.abs(ly - y) < Math.abs(LANES[best]! - y)) best = i
    })
    return best
  }

  // 點石道換道；在角色附近上下滑也可以
  let pressY: number | null = null
  k.onMousePress(() => {
    pressY = k.mousePos().y
  })
  k.onMouseRelease(() => {
    const y = k.mousePos().y
    if (pressY !== null && Math.abs(y - pressY) > 28) {
      lane = Math.max(0, Math.min(2, lane + (y > pressY ? 1 : -1)))
    } else {
      lane = laneAt(y)
    }
    pressY = null
    ctx.sfx('tap', 0.2)
  })

  k.onUpdate(() => {
    const dt = k.dt()
    t += dt
    scroll += speed * dt
    heroY += (LANES[lane]! - heroY) * Math.min(1, dt * 14)
    jump = Math.max(0, jump - dt * 2.2)
    stumble = Math.max(0, stumble - dt * 2)

    for (const w of waves) {
      w.x -= speed * dt
      // 門的中線經過角色：判定
      if (!w.judged && w.x + GATE_W / 2 <= HERO_X) {
        w.judged = true
        const g = w.gates.find((x) => x.lane === lane)!
        const at = k.vec2(HERO_X, heroY - 30)
        if (g.correct) {
          ctx.sfx('correct', 0.55)
          fx.burst(at, true)
          fx.float('+1', at.add(0, -20), pal.mint)
          jump = 1
        } else {
          ctx.sfx('wrong', 0.45)
          fx.burst(at, false, 10)
          fx.shake(7)
          stumble = 1
        }
        ctx.report(g.correct)
      }
    }
    waves = waves.filter((w) => w.x > -GATE_W - 30)

    for (const gem of gems) {
      gem.x -= speed * dt
      if (!gem.got && Math.abs(gem.x - HERO_X) < 16 && gem.lane === lane) {
        gem.got = true
        gemCount += 1
        fx.sparkle(k.vec2(gem.x, LANES[gem.lane]! - 26), pal.coin)
        ctx.sfx('tap', 0.25)
      }
    }
    gems = gems.filter((g) => g.x > -20 && !g.got)
  })

  k.onDraw(() => {
    drawSky(k, pal)
    // 遠方的平頂山，慢慢往後退
    for (let i = 0; i < 4; i++) {
      const x = ((i * 170 - scroll * 0.15) % 680 + 680) % 680 - 100
      drawSlab(k, { x, y: 70 + (i % 2) * 18, w: 70, h: 40, d: 18, tone: { top: pal.sky2, left: pal.sky3, right: pal.sky3.lerp(pal.ink, 0.15) }, cut: 10, shadow: false, opacity: 0.7 })
    }
    // 三條石道：一段一段的浮空石台
    LANES.forEach((ly) => {
      for (let i = -1; i < 7; i++) {
        const x = i * 80 - (scroll % 80)
        drawSlab(k, { x, y: ly, w: 70, h: 14, d: 8, tone: stone, cut: 4, shadow: false })
      }
    })
    // 寶石
    for (const g of gems) {
      const y = LANES[g.lane]! - 26 + Math.sin(t * 5 + g.x) * 3
      k.drawPolygon({ pts: [k.vec2(g.x, y - 9), k.vec2(g.x + 7, y), k.vec2(g.x, y + 9), k.vec2(g.x - 7, y)], color: pal.coin })
      k.drawPolygon({ pts: [k.vec2(g.x, y - 9), k.vec2(g.x + 7, y), k.vec2(g.x, y)], color: pal.paper, opacity: 0.6 })
    }
    // 門：每條石道一座，正面寫答案
    for (const w of waves) for (const g of w.gates) {
      const ly = LANES[g.lane]!
      const x = w.x
      const y = ly - GATE_H - 4
      drawSlab(k, { x, y, w: GATE_W, h: GATE_H, d: 12, tone, cut: 12 })
      k.drawRect({ pos: k.vec2(x + 10, y + 10), width: GATE_W - 20, height: GATE_H - 20, color: pal.paper, opacity: 0.92 })
      drawLabel(k, g.label, k.vec2(x + GATE_W / 2, y + GATE_H / 2), { color: pal.ink, width: GATE_W - 22 })
    }
    // 角色
    const bob = Math.sin(t * 16) * 1.5 - Math.sin(jump * Math.PI) * 22
    drawHero(k, pal, k.vec2(HERO_X + (stumble ? Math.sin(t * 60) * 3 : 0), heroY - 2), { bob })
    // 寶石數
    k.drawText({ text: `◆ ${gemCount}`, pos: k.vec2(W - 14, 14), anchor: 'topright', size: 18, font: '"Noto Sans TC", sans-serif', color: pal.coin })
    // 提示：第一題前
    if (!waves.length && speed === 0) {
      k.drawText({ text: '點上、中、下的石道換跑道', pos: k.vec2(W / 2, H - 18), anchor: 'center', size: 16, font: '"Noto Sans TC", sans-serif', color: pal.muted })
    }
  })

  return {
    peek: () => waves.filter((w) => !w.judged).flatMap((w) => w.gates.map((g) => ({ label: g.label, correct: g.correct, x: Math.max(HERO_X + 30, w.x), y: LANES[g.lane]! }))),
    setQuestion(q, n) {
      speed = 150 * speedFor(n, slow)
      const targets = targetsOf(q, 3)
      const lanes = [0, 1, 2]
      // 閱讀島：門放遠一點，多留時間讀題
      waves.push({ gates: targets.map((tg, i) => ({ ...tg, lane: lanes[i]! })), x: W + (slow ? 260 : 60), judged: false })
      // 門前撒幾顆寶石
      for (let i = 0; i < 3; i++) {
        gems.push({ x: W + 20 + i * 70, lane: Math.floor(Math.random() * 3), got: false })
      }
    },
  }
}
