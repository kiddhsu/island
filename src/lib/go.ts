/**
 * 吃子圍棋：規則和電腦對手
 * 一般圍棋的提子、禁著點（不能自殺）、打劫（不能馬上提回）都照規則；
 * 先吃到 target 顆子的人贏。雙方都沒地方下（連續停一手）時，吃得多的贏。
 */

/** 0 空、1 黑、2 白 */
export type Stone = 0 | 1 | 2
export type Color = 1 | 2
export type GoLevel = 'easy' | 'normal' | 'hard' | 'boss'

export type GoState = {
  size: number
  cells: Stone[]
  turn: Color
  /** 打劫：這一步不能下的位置 */
  ko: number | null
  /** 各自吃掉幾顆 */
  caps: Record<Color, number>
  /** 上一手下在哪（-1 是停一手） */
  last: number | null
  passes: number
  target: number
  winner: Color | 0 | null
}

export const other = (c: Color): Color => (c === 1 ? 2 : 1)

/** 先吃到幾顆子就贏 */
export const CAPTURE_TARGET = 5

export function newGame(size: number, target = CAPTURE_TARGET): GoState {
  return {
    size,
    cells: new Array<Stone>(size * size).fill(0),
    turn: 1,
    ko: null,
    caps: { 1: 0, 2: 0 },
    last: null,
    passes: 0,
    target,
    winner: null,
  }
}

const nbCache = new Map<number, number[][]>()
export function neighbors(size: number, i: number): number[] {
  let table = nbCache.get(size)
  if (!table) {
    table = []
    for (let k = 0; k < size * size; k++) {
      const r = Math.floor(k / size)
      const c = k % size
      const n: number[] = []
      if (r > 0) n.push(k - size)
      if (r < size - 1) n.push(k + size)
      if (c > 0) n.push(k - 1)
      if (c < size - 1) n.push(k + 1)
      table.push(n)
    }
    nbCache.set(size, table)
  }
  return table[i]!
}

export type Group = { stones: number[]; libs: Set<number> }

export function groupAt(cells: Stone[], size: number, i: number): Group {
  const color = cells[i]
  const stones: number[] = []
  const libs = new Set<number>()
  if (!color) return { stones, libs }
  const seen = new Set<number>([i])
  const stack = [i]
  while (stack.length) {
    const k = stack.pop()!
    stones.push(k)
    for (const n of neighbors(size, k)) {
      const v = cells[n]
      if (v === 0) libs.add(n)
      else if (v === color && !seen.has(n)) {
        seen.add(n)
        stack.push(n)
      }
    }
  }
  return { stones, libs }
}

type PlayResult = { cells: Stone[]; captured: number; ko: number | null }

/** 在 i 下一顆 color；不能下（有子、打劫、自殺）回傳 null */
export function tryPlay(s: Pick<GoState, 'cells' | 'size' | 'ko'>, i: number, color: Color): PlayResult | null {
  if (s.cells[i] !== 0 || s.ko === i) return null
  const cells = s.cells.slice()
  cells[i] = color
  const opp = other(color)
  let captured = 0
  let lastCaptured = -1
  for (const n of neighbors(s.size, i)) {
    if (cells[n] !== opp) continue
    const g = groupAt(cells, s.size, n)
    if (g.libs.size === 0) {
      for (const k of g.stones) cells[k] = 0
      captured += g.stones.length
      lastCaptured = g.stones[0]!
    }
  }
  const mine = groupAt(cells, s.size, i)
  if (mine.libs.size === 0) return null
  // 打劫：只提了一顆，而且自己這顆也只剩一口氣（就是剛提掉的位置）
  const ko = captured === 1 && mine.stones.length === 1 && mine.libs.size === 1 ? lastCaptured : null
  return { cells, captured, ko }
}

export function legalMoves(s: GoState, color: Color): number[] {
  const out: number[] = []
  for (let i = 0; i < s.cells.length; i++) if (tryPlay(s, i, color)) out.push(i)
  return out
}

/** 下一手（i = -1 是停一手），回傳新的局面 */
export function applyMove(s: GoState, i: number): GoState {
  if (s.winner !== null) return s
  if (i < 0) {
    const passes = s.passes + 1
    const next: GoState = { ...s, turn: other(s.turn), ko: null, last: -1, passes }
    if (passes >= 2) next.winner = s.caps[1] === s.caps[2] ? 0 : s.caps[1] > s.caps[2] ? 1 : 2
    return next
  }
  const r = tryPlay(s, i, s.turn)
  if (!r) return s
  const caps = { ...s.caps, [s.turn]: s.caps[s.turn] + r.captured } as Record<Color, number>
  const next: GoState = {
    ...s,
    cells: r.cells,
    turn: other(s.turn),
    ko: r.ko,
    caps,
    last: i,
    passes: 0,
  }
  if (caps[s.turn] >= s.target) next.winner = s.turn
  return next
}

/** 只剩一口氣（被叫吃）的棋：回傳這些子的位置 */
export function atariStones(s: GoState): Set<number> {
  const out = new Set<number>()
  const seen = new Set<number>()
  for (let i = 0; i < s.cells.length; i++) {
    if (!s.cells[i] || seen.has(i)) continue
    const g = groupAt(s.cells, s.size, i)
    for (const k of g.stones) seen.add(k)
    if (g.libs.size === 1) for (const k of g.stones) out.add(k)
  }
  return out
}

/* ───────── 電腦對手 ───────── */

const NOISE: Record<GoLevel, number> = { easy: 70, normal: 14, hard: 3, boss: 1 }
/** 往後多看一步（對方能不能馬上吃回來）要檢查幾個候選 */
const LOOKAHEAD: Record<GoLevel, number> = { easy: 0, normal: 0, hard: 8, boss: 14 }
/** 隨手亂下的機率：越低越認真 */
const CARELESS: Record<GoLevel, number> = { easy: 0.85, normal: 0.65, hard: 0, boss: 0 }

function groupsOf(cells: Stone[], size: number, color: Color): Group[] {
  const seen = new Set<number>()
  const out: Group[] = []
  for (let i = 0; i < cells.length; i++) {
    if (cells[i] !== color || seen.has(i)) continue
    const g = groupAt(cells, size, i)
    for (const k of g.stones) seen.add(k)
    out.push(g)
  }
  return out
}

/** 一手棋的好壞：吃子最好、救自己被叫吃的棋、叫吃對方；避免自己送進叫吃 */
function scoreMove(s: GoState, i: number, color: Color, r: PlayResult): number {
  const { size } = s
  const opp = other(color)
  let score = r.captured * 120
  if (s.caps[color] + r.captured >= s.target) score += 2000

  const mine = groupAt(r.cells, size, i)
  const libs = mine.libs.size
  if (libs === 1 && r.captured === 0) score -= 100 + mine.stones.length * 10
  // 大塊棋只剩兩口氣很危險
  else if (libs === 2 && mine.stones.length >= 3 && r.captured === 0) score -= 15 + mine.stones.length * 4
  score += Math.min(libs, 4) * 3
  // 不要填自己的眼（四周都是自己的棋或邊）
  if (r.captured === 0 && neighbors(size, i).every((n) => s.cells[n] === color)) score -= 90

  // 救援：原本被叫吃的自己棋，下完之後氣變多了
  for (const g of groupsOf(s.cells, size, color)) {
    if (g.libs.size !== 1) continue
    const after = groupAt(r.cells, size, g.stones[0]!)
    if (after.libs.size >= 2) score += 70 + g.stones.length * 15
  }

  // 叫吃／緊氣：旁邊的對方棋
  const touched = new Set<number>()
  for (const n of neighbors(size, i)) {
    if (r.cells[n] !== opp || touched.has(n)) continue
    const g = groupAt(r.cells, size, n)
    for (const k of g.stones) touched.add(k)
    if (g.libs.size === 1) score += 40 + g.stones.length * 8
    else if (g.libs.size === 2) score += 10
    else score += 3
  }

  // 位置：一線（最邊邊）比較差，靠近棋子比較好；空盤先下中間
  const row = Math.floor(i / size)
  const col = i % size
  const edge = Math.min(row, col, size - 1 - row, size - 1 - col)
  if (edge === 0) score -= 10
  else if (edge === 1) score -= 2
  const empty = s.cells.every((v) => v === 0)
  if (empty) score -= (Math.abs(row - (size - 1) / 2) + Math.abs(col - (size - 1) / 2)) * 4
  else if (neighbors(size, i).some((n) => s.cells[n] !== 0)) score += 5
  return score
}

/** 對方下一手最多能吃幾顆 */
function bestReplyCaptures(s: GoState, cells: Stone[], ko: number | null, opp: Color): number {
  let best = 0
  const probe = { cells, size: s.size, ko }
  // 只看會讓我方棋子沒氣的位置：我方只剩一口氣的那口氣
  const libsToCheck = new Set<number>()
  for (const g of groupsOf(cells, s.size, other(opp))) if (g.libs.size === 1) for (const l of g.libs) libsToCheck.add(l)
  for (const i of libsToCheck) {
    const r = tryPlay(probe, i, opp)
    if (r && r.captured > best) best = r.captured
  }
  return best
}

/** 電腦選一手；沒地方下回傳 -1（停一手） */
export function chooseMove(s: GoState, level: GoLevel, rand: () => number = Math.random): number {
  const color = s.turn
  const scored: { i: number; v: number; r: PlayResult }[] = []
  for (let i = 0; i < s.cells.length; i++) {
    const r = tryPlay(s, i, color)
    if (!r) continue
    scored.push({ i, r, v: scoreMove(s, i, color, r) + (rand() - 0.5) * 2 * NOISE[level] })
  }
  if (!scored.length) return -1
  scored.sort((a, b) => b.v - a.v)

  const look = LOOKAHEAD[level]
  if (look > 0) {
    const top = scored.slice(0, look)
    const opp = other(color)
    for (const m of top) {
      const lost = bestReplyCaptures(s, m.r.cells, m.r.ko, opp)
      m.v -= lost * 110
      if (s.caps[opp] + lost >= s.target) m.v -= 3000
      // 再想一步：對方下完這手之後，最好的回應有多好（叫吃、緊氣也算）
      const after: GoState = { ...s, cells: m.r.cells, ko: m.r.ko, turn: opp, caps: { ...s.caps, [color]: s.caps[color] + m.r.captured } as Record<Color, number> }
      let oppBest = 0
      for (let k = 0; k < after.cells.length; k++) {
        const r2 = tryPlay(after, k, opp)
        if (!r2) continue
        const v = scoreMove(after, k, opp, r2)
        if (v > oppBest) oppBest = v
      }
      m.v -= oppBest * 0.6
    }
    top.sort((a, b) => b.v - a.v)
    return worthPlaying(s, top[0]!.v) ? top[0]!.i : -1
  }
  // 簡單、普通：常常沒看到好棋，隨手下一步，給孩子機會（但不會填自己的眼）
  const careless = CARELESS[level]
  if (careless > 0 && rand() < careless) {
    const pool = scored.filter((m) => !(m.r.captured === 0 && neighbors(s.size, m.i).every((n) => s.cells[n] === color)))
    const pick = pool.length ? pool : scored
    return pick[Math.floor(rand() * pick.length)]!.i
  }
  return worthPlaying(s, scored[0]!.v) ? scored[0]!.i : -1
}

/** 剩下的位置都在害自己（填眼、送吃）時寧可停一手 */
function worthPlaying(s: GoState, best: number) {
  return best > -60 || s.cells.every((v) => v === 0)
}

/** 棋盤上的星位（小黑點） */
export function starPoints(size: number): number[] {
  const pts = size === 9 ? [2, 6] : size === 13 ? [3, 9] : [3, size - 4]
  const mid = (size - 1) / 2
  const out = pts.flatMap((r) => pts.map((c) => r * size + c))
  out.push(mid * size + mid)
  return out
}
