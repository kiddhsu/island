import type { PlayMode, Question } from '../types'

const CLOCK_RE = /時針指\s*(\d+)\s*[、,，]\s*分針指\s*(\d+)/

/**
 * 作答時題目列顯示的文字
 * - 時鐘島：題庫寫著指針位置（遊戲靠它畫鐘），但顯示出來孩子讀字就能答，改成請孩子看鐘
 * - 排順序題：補上「照順序點」，不然只看得到「換學校室內鞋」不知道要做什麼
 */
/** 時鐘島的題目說法：輪流用不同的生活情境（都跟幾點無關，孩子還是要看鐘塔作答） */
const CLOCK_LINES = [
  '看看鐘塔，現在幾點？',
  '鬧鐘叮鈴鈴響了，鐘塔上是幾點？',
  '小船要出發了，看看鐘塔是幾點？',
  '媽媽問你時間，看看鐘塔是幾點？',
  '比賽快開始了，鐘塔上是幾點？',
  '小明想知道時間，鐘塔指著幾點？',
  '火車快進站了，看看鐘塔是幾點？',
  '奶奶要出門散步，現在幾點？',
  '故事時間到了嗎？鐘塔上是幾點？',
  '小鳥在鐘塔上唱歌，現在幾點？',
]

/** index：這一回合的第幾題；offset：每回合隨機起點。照題號輪流，同一回合 8 題不會重複 */
export function displayPrompt(q: Question, mode: PlayMode, index = 0, offset = 0) {
  if (mode === 'clock' && CLOCK_RE.test(q.prompt)) return CLOCK_LINES[(index + offset) % CLOCK_LINES.length]!
  if (q.engine === 'order') return `${q.prompt.replace(/[？?。]$/, '')}（照順序點）`
  return q.prompt
}

/** 正確答案的文字（答錯時亮給孩子看、結算頁錯題清單用） */
export function answerText(q: Question) {
  if (q.engine === 'order') return q.correctOrder.join(' → ')
  if (q.engine === 'match') return q.pairs.map((p) => `${p.left}－${p.right}`).join('、')
  return q.choices[q.answerIndex] ?? ''
}

/** 解說：題庫的 explain；只是「正確是「X」」的不顯示（跟答案重複）。時鐘題用指針位置當提示 */
export function explainText(q: Question) {
  const clock = describeClock(q.prompt)
  if (clock) return clock
  const ex = 'explain' in q ? q.explain?.trim() : ''
  if (!ex || /^正確是/.test(ex)) return ''
  return ex
}

/**
 * 時鐘題的指針說明，跟鐘塔畫的一樣：短針會跟著分鐘往下一個數字走
 * 整點「短針指 1」、半點「短針在 1 和 2 中間」、15 分「短針剛過 3」、45 分「短針快到 4」
 */
function describeClock(prompt: string) {
  const m = prompt.match(CLOCK_RE)
  if (!m) return ''
  const h = ((Number(m[1]) - 1 + 12) % 12) + 1
  const next = (h % 12) + 1
  const pos = Number(m[2]) % 12
  const long = pos === 0 ? 12 : pos
  const short =
    pos === 0 ? `短針（時針）指 ${h}`
    : pos === 6 ? `短針（時針）在 ${h} 和 ${next} 中間`
    : pos < 6 ? `短針（時針）剛過 ${h}`
    : `短針（時針）快到 ${next}`
  return `${short}，長針（分針）指 ${long}`
}

/** 結算頁錯題清單的題目：時鐘題寫鐘塔上的樣子，其他把換行壓成一行 */
export function reviewPrompt(q: Question) {
  if (CLOCK_RE.test(q.prompt)) return `鐘塔：${describeClock(q.prompt)}`
  return q.prompt.replace(/\s*\n+\s*/g, ' ')
}
