import type { Vec2 } from 'kaplay'
import {
  FONT, drawHero, drawLabel, drawSky, drawSlab, islandTone, speedFor, stoneTone, targetsOf,
  type GameFactory, type Target,
} from '../shared'

/**
 * 石台快跑：角色在三條浮空石道上一直往前跑，前方出現寫著答案的門
 * 換跑道穿過正確答案的門；路上可以撿寶石
 * 每題開始時角色站在兩條石道中間的縫上（前面沒有門），一定要自己選一條石道，不選就從門縫空過去算錯過
 * 橫向：往右跑，三條石道上下排，點上／中／下或上下滑換道
 * 直式：往上跑，三條石道左右排，門從上方迎面過來，點左／中／右或左右滑換道
 */
/** 橫向的門要走 500 才到角色：用來換算直式的速度，讓兩種版面到門的時間一樣 */
const LAND_TRAVEL = 500

type Gate = Target & { lane: number }
/** 一排門（同一題）：a 是門中線離角色還有多遠，一起靠近，各排獨立 */
type Wave = { gates: Gate[]; a: number; judged: boolean }
type Gem = { a: number; lane: number; got: boolean }

export const createRunner: GameFactory = (ctx) => {
  const { k, pal, fx, slow, W, H, portrait } = ctx
  const tone = islandTone(pal)
  const stone = stoneTone(k, pal)
  const v = k.vec2

  // 版面：lanes 是三條石道在「換道方向」上的座標；hero 是角色在「前進方向」上的位置
  const lanes = portrait ? [W / 6, W / 2, (W * 5) / 6] : [150, 235, 320]
  const hero = portrait ? H - 90 : 86
  const gateW = 92
  const gateH = 62
  /** 門從畫面外出發時離角色多遠（不含閱讀島多留的距離） */
  const spawnA = portrait ? hero + gateH / 2 + 10 : W + 60 + gateW / 2 - hero
  const travelScale = spawnA / LAND_TRAVEL
  /** 前進方向的距離 a、換道方向的座標 c → 畫面座標 */
  const at = (a: number, c: number): Vec2 => (portrait ? v(c, hero - a) : v(hero + a, c))

  /** null：站在兩條石道中間的縫上，還沒選 */
  let lane: number | null = null
  /** 縫的位置：第 1、2 條石道中間，前面沒有門 */
  const gapC = (lanes[0]! + lanes[1]!) / 2
  let heroC: number = gapC
  let t = 0
  let speed = 0
  let scroll = 0
  let waves: Wave[] = []
  let gems: Gem[] = []
  let jump = 0
  let stumble = 0

  const laneAt = (c: number) => {
    let best = 0
    lanes.forEach((lc, i) => {
      if (Math.abs(lc - c) < Math.abs(lanes[best]! - c)) best = i
    })
    return best
  }
  const coord = (p: Vec2) => (portrait ? p.x : p.y)

  // 點石道換道；滑一下也可以（橫向上下滑、直式左右滑）
  let press: number | null = null
  k.onMousePress(() => {
    press = coord(k.mousePos())
  })
  k.onMouseRelease(() => {
    const c = coord(k.mousePos())
    if (press !== null && Math.abs(c - press) > 28) {
      // 從縫上滑：往右到第 2 條、往左到第 1 條
      if (lane === null) lane = c > press ? 1 : 0
      else lane = Math.max(0, Math.min(2, lane + (c > press ? 1 : -1)))
    } else {
      lane = laneAt(c)
    }
    press = null
    ctx.sfx('tap', 0.2)
  })

  k.onUpdate(() => {
    const dt = k.dt()
    t += dt
    scroll += speed * dt
    heroC += ((lane === null ? gapC : lanes[lane]!) - heroC) * Math.min(1, dt * 14)
    jump = Math.max(0, jump - dt * 2.2)
    stumble = Math.max(0, stumble - dt * 2)

    for (const w of waves) {
      w.a -= speed * dt
      // 門的中線經過角色：判定
      if (!w.judged && w.a <= 0) {
        w.judged = true
        const g = w.gates.find((x) => x.lane === lane)
        const p = portrait ? v(heroC, hero - 24) : v(hero, heroC - 30)
        if (!g) {
          // 沒選石道：從門縫空過去，算錯過
          ctx.sfx('wrong', 0.3)
          ctx.report(false)
          continue
        }
        if (g.correct) {
          ctx.sfx('correct', 0.55)
          fx.burst(p, true)
          fx.float('+1', p.add(0, -20), pal.mint)
          jump = 1
        } else {
          ctx.sfx('wrong', 0.45)
          fx.burst(p, false, 10)
          fx.shake(7)
          stumble = 1
        }
        ctx.report(g.correct)
      }
    }
    waves = waves.filter((w) => w.a > -gateH - 140)

    for (const gem of gems) {
      gem.a -= speed * dt
      if (!gem.got && Math.abs(gem.a) < 16 && gem.lane === lane) {
        gem.got = true
        fx.sparkle(portrait ? v(lanes[gem.lane]!, hero - 20) : v(hero, lanes[gem.lane]! - 26), pal.coin)
        ctx.sfx('tap', 0.25)
      }
    }
    gems = gems.filter((g) => g.a > -40 && !g.got)
  })

  const farTone = { top: pal.sky2, left: pal.sky3, right: pal.sky3.lerp(pal.ink, 0.15) }

  const drawLandscape = () => {
    // 遠方的平頂山，慢慢往後退
    for (let i = 0; i < 4; i++) {
      const x = ((i * 170 - scroll * 0.15) % 680 + 680) % 680 - 100
      drawSlab(k, { x, y: 70 + (i % 2) * 18, w: 70, h: 40, d: 18, tone: farTone, cut: 10, shadow: false, opacity: 0.7 })
    }
    // 石道中間的縫：一小塊一小塊的踏腳石（角色每題從這裡出發）
    for (let i = -1; i < Math.ceil(W / 80) + 1; i++) {
      drawSlab(k, { x: i * 80 + 26 - (scroll % 80), y: gapC, w: 18, h: 8, d: 4, tone: stone, cut: 2, shadow: false, opacity: 0.7 })
    }
    // 三條石道：一段一段的浮空石台
    for (const ly of lanes) {
      for (let i = -1; i < Math.ceil(W / 80) + 1; i++) {
        drawSlab(k, { x: i * 80 - (scroll % 80), y: ly, w: 70, h: 14, d: 8, tone: stone, cut: 4, shadow: false })
      }
    }
  }

  const drawPortrait = () => {
    // 遠方的平頂山，慢慢往下退
    for (let i = 0; i < 3; i++) {
      const y = ((i * 230 + scroll * 0.15) % (H + 200) + H + 200) % (H + 200) - 120
      drawSlab(k, { x: [14, W / 2 - 30, W - 90][i]!, y, w: 64, h: 40, d: 16, tone: farTone, cut: 10, shadow: false, opacity: 0.55 })
    }
    // 石道中間的縫：一小塊一小塊的踏腳石（角色每題從這裡出發）
    for (let j = -1; j < Math.ceil(H / 64) + 1; j++) {
      drawSlab(k, { x: gapC - 9, y: j * 64 + 20 + (scroll % 64), w: 18, h: 18, d: 4, tone: stone, cut: 3, shadow: false, opacity: 0.7 })
    }
    // 三條直向石道：一塊一塊的石台往下流
    for (const lx of lanes) {
      for (let j = -1; j < Math.ceil(H / 64) + 1; j++) {
        drawSlab(k, { x: lx - 38, y: j * 64 + (scroll % 64), w: 68, h: 50, d: 8, tone: stone, cut: 6, shadow: false })
      }
    }
  }

  k.onDraw(() => {
    drawSky(k, pal)
    if (portrait) drawPortrait()
    else drawLandscape()
    // 寶石
    for (const g of gems) {
      const p = portrait ? at(g.a, lanes[g.lane]!).add(0, -14) : at(g.a, lanes[g.lane]! - 26)
      const y = p.y + Math.sin(t * 5 + g.a) * 3
      const x = p.x
      k.drawPolygon({ pts: [v(x, y - 9), v(x + 7, y), v(x, y + 9), v(x - 7, y)], color: pal.coin })
      k.drawPolygon({ pts: [v(x, y - 9), v(x + 7, y), v(x, y)], color: pal.paper, opacity: 0.6 })
    }
    // 門：每條石道一座，正面寫答案
    for (const w of waves) for (const g of w.gates) {
      const c = at(w.a, lanes[g.lane]!)
      // 橫向：門立在石道上；直式：門的中心在石道中線上
      const x = portrait ? c.x - (gateW + 10) / 2 : c.x - gateW / 2
      const y = portrait ? c.y - gateH / 2 : c.y - gateH - 4
      drawSlab(k, { x, y, w: gateW, h: gateH, d: portrait ? 10 : 12, tone, cut: 12 })
      k.drawRect({ pos: v(x + 10, y + 10), width: gateW - 20, height: gateH - 20, color: pal.paper, opacity: 0.92 })
      drawLabel(k, g.label, v(x + gateW / 2, y + gateH / 2), { color: pal.ink, width: gateW - 22 })
    }
    // 角色
    const bob = Math.sin(t * 16) * 1.5 - Math.sin(jump * Math.PI) * 22
    const wob = stumble ? Math.sin(t * 60) * 3 : 0
    const heroAt = portrait ? v(heroC + wob, hero + 24) : v(hero + wob, heroC - 2)
    drawHero(k, pal, heroAt, { bob, scale: portrait ? 1.1 : 1 })
    if (lane === null && waves.some((w) => !w.judged)) {
      k.drawText({ text: '點一條石道，選你的答案', pos: portrait ? v(W / 2, hero - 70) : v(W / 2, H - 18), anchor: 'center', size: 15, font: FONT, color: pal.muted })
    } else if (!waves.length && speed === 0) {
      k.drawText({ text: portrait ? '點左、中、右的石道換跑道' : '點上、中、下的石道換跑道', pos: v(W / 2, H - 18), anchor: 'center', size: 16, font: FONT, color: pal.muted })
    }
  })

  return {
    // 點那條石道就會換過去：給測試一個在石道上、角色前方的點
    peek: () =>
      waves
        .filter((w) => !w.judged)
        .flatMap((w) =>
          w.gates.map((g) => {
            const a = Math.max(36, Math.min(w.a, portrait ? hero - 30 : W - hero - 30))
            const p = at(a, lanes[g.lane]!)
            return { label: g.label, correct: g.correct, x: p.x, y: p.y }
          }),
        ),
    setQuestion(q, n) {
      // 直式的路比較長：速度照比例放大，到門的時間跟橫向一樣
      speed = 150 * speedFor(n, slow) * travelScale
      // 回到石道中間的縫上，重新選
      lane = null
      const targets = targetsOf(q, 3)
      // 閱讀島：門放遠一點，多留時間讀題
      waves.push({ gates: targets.map((tg, i) => ({ ...tg, lane: i })), a: spawnA + (slow ? 200 * travelScale : 0), judged: false })
      // 門前撒幾顆寶石
      const first = portrait ? hero + 20 : W + 20 - hero
      for (let i = 0; i < 3; i++) {
        gems.push({ a: first + i * 70 * travelScale, lane: Math.floor(Math.random() * 3), got: false })
      }
    },
  }
}
