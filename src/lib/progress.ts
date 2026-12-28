import type { Grade, IslandId, ProgressState } from '../types'
import { getActiveProfile, loadProfileStore, progressKeyForProfile } from './profiles'

export const defaultProgressState = (): ProgressState => ({
  stars: {},
  clears: {},
  wrongIds: [],
  recentCorrectIds: [],
  sessionStartedAt: null,
  restPromptDismissedUntil: null,
})

function activeProgressKey() {
  const profile = getActiveProfile()
  if (!profile) return 'island-progress-v1:guest'
  return progressKeyForProfile(profile.id)
}

/* ───────── 星星與完成次數：依年級分開記 ───────── */

/** 星星的 key：g2:island:number（舊版不分年級是 island:number） */
export function starKey(islandId: IslandId, grade: Grade) {
  return `${gradeTag(islandId, grade)}:island:${islandId}`
}

/** 圍棋島不分年級，key 用 all:（例如 all:island:go） */
const GRADELESS: IslandId[] = ['go']
function gradeTag(islandId: IslandId, grade: Grade) {
  return GRADELESS.includes(islandId) ? 'all' : `g${grade}`
}

/** 完成次數的 key：g2:number（舊版不分年級是 number） */
export function clearKey(islandId: IslandId, grade: Grade) {
  return `${gradeTag(islandId, grade)}:${islandId}`
}

const LEGACY_STAR = /^island:([a-z]+)$/
const LEGACY_CLEAR = /^[a-z]+$/

/**
 * 舊版不分年級的星星與完成次數，歸到探險家目前的年級
 * 同一個 key 兩邊都有時取大的（跟雲端合併的規則一樣）
 */
export function migrateGradeless(state: ProgressState, grade: Grade) {
  let changed = false
  const stars = { ...state.stars }
  const clears = { ...state.clears }
  for (const [k, v] of Object.entries(state.stars)) {
    const m = k.match(LEGACY_STAR)
    if (!m) continue
    const nk = starKey(m[1] as IslandId, grade)
    stars[nk] = Math.max(stars[nk] ?? 0, v)
    delete stars[k]
    changed = true
  }
  for (const [k, v] of Object.entries(state.clears)) {
    if (!LEGACY_CLEAR.test(k)) continue
    const nk = clearKey(k as IslandId, grade)
    clears[nk] = Math.max(clears[nk] ?? 0, v)
    delete clears[k]
    changed = true
  }
  // 圍棋島改成不分年級：小一、小二各自的紀錄併成一份（取大的，跟雲端合併的規則一樣）
  for (const id of GRADELESS) {
    for (const g of [1, 2] as Grade[]) {
      for (const [old, nk] of [
        [`g${g}:island:${id}`, starKey(id, g)],
        [`g${g}:boss:${id}`, bossKey(id, g)],
      ] as const) {
        if (!(old in stars)) continue
        stars[nk] = Math.max(stars[nk] ?? 0, stars[old]!)
        delete stars[old]
        changed = true
      }
      const oc = `g${g}:${id}`
      if (oc in clears) {
        const nk = clearKey(id, g)
        clears[nk] = Math.max(clears[nk] ?? 0, clears[oc]!)
        delete clears[oc]
        changed = true
      }
    }
  }
  return { state: changed ? { ...state, stars, clears } : state, changed }
}

function profileGrade(profileId: string): Grade {
  return loadProfileStore().profiles.find((p) => p.id === profileId)?.grade ?? 1
}

function activeGrade(): Grade {
  return getActiveProfile()?.grade ?? 1
}

/** 讀一份進度；有舊版不分年級的資料就轉成這個年級，並馬上存回本機（不等下一次存檔，免得之後改年級被算錯） */
function readProgress(key: string, grade: Grade | null): ProgressState {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return defaultProgressState()
    const state: ProgressState = { ...defaultProgressState(), ...JSON.parse(raw) }
    if (grade === null) return state
    const migrated = migrateGradeless(state, grade)
    if (migrated.changed) localStorage.setItem(key, JSON.stringify(migrated.state))
    return migrated.state
  } catch {
    return defaultProgressState()
  }
}

export function loadProgress(): ProgressState {
  const profile = getActiveProfile()
  return readProgress(activeProgressKey(), profile ? profile.grade : null)
}

/** 雲端拿到的進度：舊版不分年級的資料也照這個探險家的年級轉好，再跟本機合併 */
export function migrateForProfile(state: ProgressState, profileId: string): ProgressState {
  return migrateGradeless(state, profileGrade(profileId)).state
}

export function loadProgressForProfile(profileId: string): ProgressState {
  return readProgress(progressKeyForProfile(profileId), profileGrade(profileId))
}

type SaveOptions = { skipCloud?: boolean }

let cloudSaveHandler: ((profileId: string, state: ProgressState) => void) | null =
  null

export function registerCloudProgressSaver(
  handler: ((profileId: string, state: ProgressState) => void) | null,
) {
  cloudSaveHandler = handler
}

export function saveProgress(state: ProgressState, options: SaveOptions = {}) {
  const next = { ...state, updatedAt: Date.now() }
  localStorage.setItem(activeProgressKey(), JSON.stringify(next))
  if (options.skipCloud) return
  const profile = getActiveProfile()
  if (profile && cloudSaveHandler) cloudSaveHandler(profile.id, next)
}

export function saveProgressForProfile(
  profileId: string,
  state: ProgressState,
  options: SaveOptions = {},
) {
  const next = { ...state, updatedAt: Date.now() }
  localStorage.setItem(progressKeyForProfile(profileId), JSON.stringify(next))
  if (options.skipCloud) return
  if (cloudSaveHandler) cloudSaveHandler(profileId, next)
}

/** 全對 3 星；答對五成以上（8 題對 5 題）2 星；有答對 1 星 */
export function starsFromCorrect(correct: number, total: number) {
  if (total <= 0 || correct <= 0) return 0
  if (correct >= total) return 3
  if (correct / total >= 0.625) return 2
  return 1
}

export function recordRoundResult(input: {
  islandId: IslandId
  correct: number
  total: number
  wrongQuestionIds: string[]
  correctQuestionIds: string[]
}) {
  const state = loadProgress()
  const grade = activeGrade()
  const key = starKey(input.islandId, grade)
  const earned = starsFromCorrect(input.correct, input.total)
  state.stars[key] = Math.max(state.stars[key] ?? 0, earned)
  const ck = clearKey(input.islandId, grade)
  state.clears[ck] = (state.clears[ck] ?? 0) + 1

  const wrongSet = new Set(state.wrongIds)
  for (const id of input.wrongQuestionIds) wrongSet.add(id)
  for (const id of input.correctQuestionIds) wrongSet.delete(id)
  state.wrongIds = [...wrongSet].slice(-80)

  const recent = [
    ...input.correctQuestionIds,
    ...state.recentCorrectIds.filter((id) => !input.wrongQuestionIds.includes(id)),
  ]
  state.recentCorrectIds = [...new Set(recent)].slice(0, 60)

  saveProgress(state)
  return { earned, state }
}

/** 目前探險家、目前年級在這座島的星星 */
export function getIslandStars(islandId: IslandId) {
  return loadProgress().stars[starKey(islandId, activeGrade())] ?? 0
}

/** 目前探險家、目前年級在這座島完成幾次 */
export function getIslandClears(islandId: IslandId) {
  return loadProgress().clears[clearKey(islandId, activeGrade())] ?? 0
}

export function mergeProgress(a: ProgressState, b: ProgressState): ProgressState {
  const stars: Record<string, number> = { ...a.stars }
  for (const [k, v] of Object.entries(b.stars)) {
    stars[k] = Math.max(stars[k] ?? 0, v)
  }
  const clears: Record<string, number> = { ...a.clears }
  for (const [k, v] of Object.entries(b.clears)) {
    clears[k] = Math.max(clears[k] ?? 0, v)
  }
  return {
    stars,
    clears,
    wrongIds: [...new Set([...a.wrongIds, ...b.wrongIds])].slice(-80),
    recentCorrectIds: [
      ...new Set([...a.recentCorrectIds, ...b.recentCorrectIds]),
    ].slice(0, 60),
    sessionStartedAt: a.sessionStartedAt ?? b.sessionStartedAt,
    restPromptDismissedUntil:
      a.restPromptDismissedUntil ?? b.restPromptDismissedUntil,
    updatedAt: Math.max(a.updatedAt ?? 0, b.updatedAt ?? 0) || undefined,
  }
}

/* ───────── 魔王關 ───────── */

/** 打倒魔王的紀錄也放在 stars 裡（值 1＝打倒過），key：g2:boss:number；雲端合併取大的，規則一樣 */
export function bossKey(islandId: IslandId, grade: Grade) {
  return `${gradeTag(islandId, grade)}:boss:${islandId}`
}

/** 這座島拿到幾顆星以上，魔王才會出現 */
export const BOSS_UNLOCK_STARS = 2

export function isBossBeaten(islandId: IslandId) {
  return (loadProgress().stars[bossKey(islandId, activeGrade())] ?? 0) > 0
}

/** 某位探險家（照他目前的年級）拿到幾枚破島徽章 */
export function countBossBadges(profileId: string, islandIds: IslandId[]) {
  const grade = profileGrade(profileId)
  const stars = loadProgressForProfile(profileId).stars
  return islandIds.filter((id) => (stars[bossKey(id, grade)] ?? 0) > 0).length
}

/** 魔王關的結果：不算星星、不算完成次數；錯題一樣記下來，下一回合先出 */
export function recordBossResult(input: {
  islandId: IslandId
  won: boolean
  wrongQuestionIds: string[]
  correctQuestionIds: string[]
}) {
  const state = loadProgress()
  const key = bossKey(input.islandId, activeGrade())
  const firstWin = input.won && !(state.stars[key] > 0)
  if (input.won) state.stars[key] = 1
  const wrongSet = new Set(state.wrongIds)
  for (const id of input.wrongQuestionIds) wrongSet.add(id)
  for (const id of input.correctQuestionIds) wrongSet.delete(id)
  state.wrongIds = [...wrongSet].slice(-80)
  saveProgress(state)
  return { firstWin }
}

/* ───────── 圍棋島 ───────── */

export type GoStarLevel = 'easy' | 'normal' | 'hard'
/** 贏了電腦拿幾顆星：簡單 1、普通 2、困難 3 */
export const GO_LEVEL_STARS: Record<GoStarLevel, number> = { easy: 1, normal: 2, hard: 3 }

/** 跟電腦下完一盤（兩人對下不記）：贏了照難度給星星，下完就算完成一次 */
export function recordGoResult(input: { level: GoStarLevel | 'boss'; won: boolean }) {
  const state = loadProgress()
  const grade = activeGrade()
  let earned = 0
  let firstWin = false
  if (input.level === 'boss') {
    const key = bossKey('go', grade)
    firstWin = input.won && !(state.stars[key] > 0)
    if (input.won) state.stars[key] = 1
  } else {
    const key = starKey('go', grade)
    earned = input.won ? GO_LEVEL_STARS[input.level] : 0
    state.stars[key] = Math.max(state.stars[key] ?? 0, earned)
    const ck = clearKey('go', grade)
    state.clears[ck] = (state.clears[ck] ?? 0) + 1
  }
  saveProgress(state)
  return { earned, firstWin }
}
