import type { PlayMode, Question } from '../types'

const CLOCK_RE = /時針指\s*(\d+)\s*[、,，]\s*分針指\s*(\d+)/

/**
 * 作答時題目列顯示的文字
 * - 時鐘島：題庫寫著指針位置（遊戲靠它畫鐘），但顯示出來孩子讀字就能答，改成請孩子看鐘
 * - 排順序題：補上「照順序點」，不然只看得到「換學校室內鞋」不知道要做什麼
 */
export function displayPrompt(q: Question, mode: PlayMode) {
  if (mode === 'clock' && CLOCK_RE.test(q.prompt)) return '看看鐘塔，現在幾點？'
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
  const m = q.prompt.match(CLOCK_RE)
  if (m) return `短針（時針）指 ${m[1]}，長針（分針）指 ${m[2]}`
  const ex = 'explain' in q ? q.explain?.trim() : ''
  if (!ex || /^正確是/.test(ex)) return ''
  return ex
}

/** 結算頁錯題清單的題目：時鐘題用原本的指針描述，其他把換行壓成一行 */
export function reviewPrompt(q: Question) {
  if (CLOCK_RE.test(q.prompt)) return q.prompt.replace(/，?現在幾點？?$/, '')
  return q.prompt.replace(/\s*\n+\s*/g, ' ')
}
