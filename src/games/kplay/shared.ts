import type { Color, KAPLAYCtx, Vec2 } from 'kaplay'
import type { SfxName } from '../../lib/sfx'
import type { ChoiceQuestion, OrderQuestion, Question } from '../../types'

/**
 * 畫布的邏輯大小：依舞台形狀決定
 * 橫向（平板、電腦、橫拿手機）高 360，寬依舞台比例 480～640（4:3 到 16:9），橫拿手機不會左右空一大片
 * 直拿手機改成直式：寬 360，高依舞台比例 480～640（最長 9:16），各遊戲照寬高重新排版
 */
export type Size = { W: number; H: number; portrait: boolean }

export const LAND: Size = { W: 480, H: 360, portrait: false }

export function sizeFor(hostW: number, hostH: number): Size {
  if (!(hostW > 0) || !(hostH > 0)) return LAND
  const ratio = hostH / hostW
  if (ratio < 1.05) return { W: Math.round(Math.max(480, Math.min(640, 360 / ratio))), H: 360, portrait: false }
  return { W: 360, H: Math.round(Math.max(480, Math.min(640, 360 * ratio))), portrait: true }
}

/** 兩個尺寸差到值得換版面（轉向，或直式高度差很多） */
export function sizeChanged(a: Size, b: Size) {
  return a.portrait !== b.portrait || Math.abs(a.H - b.H) > 60 || Math.abs(a.W - b.W) > 60
}

/**
 * 頁面已載入的字型（KAPLAY 用 canvas 畫字，所以只能用 CSS 字型名稱）
 * KAPLAY 的字型貼圖快取是全域的、以字型字串為 key：舊畫布關掉後，新畫布沿用舊快取會畫出黑塊
 * 所以每建一個畫布就換一個 key（中間夾一個不存在的字型名稱，實際字型不變）；遊戲在畫的時候才讀 FONT
 */
export let FONT = '"Noto Sans TC", sans-serif'
let fontSerial = 0
export function freshFont() {
  fontSerial += 1
  FONT = `"Noto Sans TC", "kplay-${fontSerial}", sans-serif`
}

export type Palette = {
  ink: Color
  muted: Color
  paper: Color
  stone: Color
  sky1: Color
  sky2: Color
  sky3: Color
  coral: Color
  mint: Color
  plum: Color
  coin: Color
  /** 島的三面色：頂面 soft、左面 accent、右面 deep */
  accent: Color
  soft: Color
  deep: Color
}

export type Tone = { top: Color; left: Color; right: Color }

export type GameCtx = {
  k: KAPLAYCtx
  /** 這個畫布的邏輯寬高；portrait 時各遊戲改用直式版面 */
  W: number
  H: number
  portrait: boolean
  pal: Palette
  fx: Fx
  /** 慢速（閱讀島）：目標物出現前多留時間讀題 */
  slow: boolean
  /** 回報這題答對或答錯（一題只回報一次） */
  report: (ok: boolean) => void
  sfx: (name: SfxName, volume?: number) => void
}

export type GameHandle = {
  /** 換下一題；n 是第幾題（0 起算），用來逐漸加快 */
  setQuestion: (q: Question, n: number) => void
  /** 開發測試用：目前畫面上可點的目標（邏輯座標）；correct 表示現在點它是對的 */
  peek?: () => Peek[]
}

export type Peek = { label: string; correct: boolean; x: number; y: number }

export type GameFactory = (ctx: GameCtx) => GameHandle

/* ───────── 題目 ───────── */

export type Target = { label: string; correct: boolean }

export function isChoice(q: Question): q is ChoiceQuestion {
  return q.engine === 'choice' || q.engine === 'scenario'
}
export function isOrder(q: Question): q is OrderQuestion {
  return q.engine === 'order'
}

export function shuffle<T>(arr: T[]): T[] {
  const a = [...arr]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[a[i], a[j]] = [a[j]!, a[i]!]
  }
  return a
}

/** 正確答案＋(n-1) 個干擾項，順序打亂 */
export function targetsOf(q: Question, n: number): Target[] {
  if (!isChoice(q)) return []
  const right = q.choices[q.answerIndex] ?? ''
  const wrong = shuffle(q.choices.filter((_, i) => i !== q.answerIndex)).slice(0, Math.max(0, n - 1))
  return shuffle([{ label: right, correct: true }, ...wrong.map((label) => ({ label, correct: false }))])
}

/** 一題裡會畫到的所有字（先載入字型用） */
export function textOf(q: Question) {
  if (isChoice(q)) return q.choices.join('')
  if (isOrder(q)) return q.items.join('')
  return q.pairs.map((p) => p.left + p.right).join('')
}

/** 第 n 題的速度倍率：每題快 7%，最多 1.6 倍 */
export function speedFor(n: number, slow = false) {
  return Math.min(1.6, 1 + n * 0.07) * (slow ? 0.55 : 1)
}

/* ───────── 色票 ───────── */

/** 從頁面的 CSS 變數讀出色票（島色由 GameSession 設在外層） */
export function readPalette(k: KAPLAYCtx, el: HTMLElement): Palette {
  const css = getComputedStyle(el)
  const probe = document.createElement('canvas').getContext('2d')!
  const read = (name: string, fallback: string) => {
    const raw = css.getPropertyValue(name).trim() || fallback
    probe.fillStyle = fallback
    probe.fillStyle = raw
    return k.rgb(String(probe.fillStyle))
  }
  return {
    ink: read('--mv-ink', '#2a2438'),
    muted: read('--mv-muted', '#6e6578'),
    paper: read('--mv-paper', '#f7f2ea'),
    stone: read('--mv-stone', '#ebe3d6'),
    sky1: read('--mv-sky-1', '#f3e4ef'),
    sky2: read('--mv-sky-2', '#d9e4f2'),
    sky3: read('--mv-sky-3', '#b8c9e0'),
    coral: read('--mv-coral', '#e07a5f'),
    mint: read('--mv-mint', '#6fbfa0'),
    plum: read('--mv-plum', '#7b5ea7'),
    coin: read('--coin', '#c9a227'),
    accent: read('--accent', '#7b9ecf'),
    soft: read('--soft', '#e8eef6'),
    deep: read('--deep', '#3d4f6f'),
  }
}

export function islandTone(pal: Palette): Tone {
  return { top: pal.soft, left: pal.accent, right: pal.deep }
}

/** 石材色的三面（中性物件用） */
export function stoneTone(_k: KAPLAYCtx, pal: Palette): Tone {
  return { top: pal.paper, left: pal.stone, right: pal.stone.lerp(pal.ink, 0.28) }
}

/* ───────── 畫法：柔霧幾何 ───────── */

/** 霧感天空：上下漸層 */
export function drawSky(k: KAPLAYCtx, pal: Palette) {
  k.drawRect({ pos: k.vec2(0, 0), width: k.width(), height: k.height(), gradient: [pal.sky1, pal.sky2] })
}

/**
 * 有厚度的切角量體：正面（左面色）＋頂面（頂面色）＋右側面（右面色），左上角切掉一刀
 * (x, y) 是正面左上角，d 是厚度
 */
export function drawSlab(
  k: KAPLAYCtx,
  o: { x: number; y: number; w: number; h: number; d?: number; tone: Tone; cut?: number; opacity?: number; shadow?: boolean },
) {
  const { x, y, w, h, tone } = o
  const d = o.d ?? 10
  const cut = Math.min(o.cut ?? 8, w / 3, h / 3)
  const dy = d * 0.6
  const opacity = o.opacity ?? 1
  const v = k.vec2
  if (o.shadow !== false) {
    k.drawRect({ pos: v(x + 4, y + 5), width: w + d, height: h, color: k.rgb(42, 36, 56), opacity: 0.12 * opacity })
  }
  // 頂面
  k.drawPolygon({ pts: [v(x + cut, y), v(x + w, y), v(x + w + d, y - dy), v(x + cut + d, y - dy)], color: tone.top, opacity })
  // 右側面
  k.drawPolygon({ pts: [v(x + w, y), v(x + w + d, y - dy), v(x + w + d, y + h - dy), v(x + w, y + h)], color: tone.right, opacity })
  // 正面（左上切角）
  k.drawPolygon({ pts: [v(x + cut, y), v(x + w, y), v(x + w, y + h), v(x, y + h), v(x, y + cut)], color: tone.left, opacity })
}

/** 正面上的字（置中） */
export function drawLabel(
  k: KAPLAYCtx,
  text: string,
  center: Vec2,
  o: { size?: number; width?: number; color: Color; opacity?: number },
) {
  let size = o.size ?? (text.length >= 10 ? 17 : text.length >= 5 ? 20 : 26)
  // 有限寬度時，短的字先縮小排成一行，不要折成兩行被切掉；太長的才折行
  if (o.width) {
    const units = [...text].reduce((n, ch) => n + (/[\x00-\xff]/.test(ch) ? 0.56 : 1), 0)
    const fit = Math.floor(o.width / (units * 1.04))
    if (fit < size && fit >= 14) size = fit
  }
  k.drawText({
    text,
    pos: center,
    anchor: 'center',
    align: 'center',
    size,
    width: o.width,
    font: FONT,
    color: o.color,
    opacity: o.opacity ?? 1,
    lineSpacing: 2,
  })
}

/**
 * 舞台提示字：底下墊一塊淺色切角石板，畫在所有物件之後
 * 就算有東西經過，字也不會和物件疊在一起看不清
 */
export function drawHint(k: KAPLAYCtx, pal: Palette, text: string, center: Vec2, size = 18) {
  const w = [...text].length * size + 28
  const h = size + 16
  const x = center.x - w / 2
  const y = center.y - h / 2
  const cut = 8
  const v = k.vec2
  k.drawPolygon({ pts: [v(x + cut, y), v(x + w, y), v(x + w, y + h), v(x, y + h), v(x, y + cut)], color: pal.paper, opacity: 0.9 })
  k.drawText({ text, pos: center, anchor: 'center', size, font: FONT, color: pal.muted })
}

/** 主角：切角身體＋方形頭＋小三角帽，用島色 */
export function drawHero(k: KAPLAYCtx, pal: Palette, at: Vec2, o: { bob?: number; tilt?: number; scale?: number; opacity?: number } = {}) {
  const s = o.scale ?? 1
  const op = o.opacity ?? 1
  const v = (x: number, y: number) => k.vec2(at.x + x * s, at.y + (y + (o.bob ?? 0)) * s)
  const tone = islandTone(pal)
  // 影子
  k.drawPolygon({ pts: [v(-14, 2), v(14, 2), v(10, 6), v(-10, 6)], color: pal.ink, opacity: 0.15 * op })
  // 身體（梯形）
  k.drawPolygon({ pts: [v(-11, 0), v(11, 0), v(8, -22), v(-8, -22)], color: tone.right, opacity: op })
  k.drawPolygon({ pts: [v(-11, 0), v(0, 0), v(0, -22), v(-8, -22)], color: tone.left, opacity: op })
  // 頭
  k.drawPolygon({ pts: [v(-8, -24), v(8, -24), v(8, -38), v(-8, -38)], color: pal.paper, opacity: op })
  k.drawPolygon({ pts: [v(2, -31), v(5, -31), v(5, -28), v(2, -28)], color: pal.ink, opacity: op })
  // 帽子
  k.drawPolygon({ pts: [v(-10, -38), v(10, -38), v(0, -50)], color: pal.coral, opacity: op })
}

/* ───────── 特效：方塊碎片、浮字、閃光 ───────── */

type Bit = { p: Vec2; v: Vec2; life: number; max: number; size: number; color: Color; rot: number }
type Floater = { text: string; p: Vec2; life: number; color: Color }

export type Fx = {
  burst: (at: Vec2, ok: boolean, count?: number) => void
  sparkle: (at: Vec2, color: Color) => void
  float: (text: string, at: Vec2, color: Color) => void
  shake: (power?: number) => void
  update: () => void
  draw: () => void
}

export function makeFx(k: KAPLAYCtx, pal: Palette): Fx {
  const bits: Bit[] = []
  const floaters: Floater[] = []
  const spawn = (at: Vec2, color: Color, count: number, speed: number) => {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2
      const sp = speed * (0.4 + Math.random() * 0.8)
      bits.push({
        p: at.clone(),
        v: k.vec2(Math.cos(a) * sp, Math.sin(a) * sp - speed * 0.4),
        life: 0,
        max: 0.5 + Math.random() * 0.35,
        size: 4 + Math.random() * 5,
        color,
        rot: Math.random() * 360,
      })
    }
  }
  return {
    burst(at, ok, count = 16) {
      spawn(at, ok ? pal.mint : pal.coral, count, ok ? 220 : 150)
      if (ok) spawn(at, pal.soft, Math.round(count / 2), 160)
    },
    sparkle(at, color) {
      spawn(at, color, 6, 110)
    },
    float(text, at, color) {
      floaters.push({ text, p: at.clone(), life: 0, color })
    },
    shake(power = 6) {
      k.shake(power)
    },
    update() {
      const dt = k.dt()
      for (let i = bits.length - 1; i >= 0; i--) {
        const b = bits[i]!
        b.life += dt
        b.v.y += 520 * dt
        b.p = b.p.add(b.v.scale(dt))
        b.rot += 240 * dt
        if (b.life > b.max) bits.splice(i, 1)
      }
      for (let i = floaters.length - 1; i >= 0; i--) {
        const f = floaters[i]!
        f.life += dt
        f.p.y -= 40 * dt
        if (f.life > 0.9) floaters.splice(i, 1)
      }
    },
    draw() {
      for (const b of bits) {
        k.drawRect({
          pos: b.p,
          width: b.size,
          height: b.size,
          anchor: 'center',
          angle: b.rot,
          color: b.color,
          opacity: 1 - b.life / b.max,
        })
      }
      for (const f of floaters) {
        k.drawText({ text: f.text, pos: f.p, anchor: 'center', size: 22, font: FONT, color: f.color, opacity: 1 - f.life / 0.9 })
      }
    },
  }
}

/** 點擊判定：矩形放寬 pad（孩子點歪也算） */
export function hit(p: Vec2, x: number, y: number, w: number, h: number, pad = 12) {
  return p.x >= x - pad && p.x <= x + w + pad && p.y >= y - pad && p.y <= y + h + pad
}
