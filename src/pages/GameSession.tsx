import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, Navigate, useBlocker, useLocation, useNavigate, useParams } from 'react-router-dom'
import { BossBar } from '../components/BossBar'
import { ConfirmDialog } from '../components/ConfirmDialog'
import {
  CelebrationProvider,
  useCelebration,
} from '../context/CelebrationContext'
import { useAuthProfile } from '../context/AuthProfileContext'
import { getBank } from '../data/banks'
import { BOSSES, BOSS_HP, BOSS_ROUND } from '../data/bosses'
import { getIsland } from '../data/islands'
import { GoGame } from './GoGame'
import {
  BOSS_UNLOCK_STARS,
  getIslandStars,
  isBossBeaten,
  loadProgress,
  recordBossResult,
  recordRoundResult,
} from '../lib/progress'
import { answerText, explainText, reviewPrompt } from '../lib/questionText'
import { isMuted, onMutedChange, playSfx, setMuted } from '../lib/sfx'
import { drawRound, drawRoundDiversePrompt } from '../lib/shuffle'
import type { Reveal } from '../games/kplay/KPlayStage'

const KPlayStage = lazy(() =>
  import('../games/kplay/KPlayStage').then((m) => ({ default: m.KPlayStage })),
)

const ROUND_SIZE = 8
/** 答錯後亮正確答案的時間（點一下可以提早繼續） */
const REVEAL_MS = 2600

/** 結算頁收到的資料 */
export type RoundSummary = {
  correct: number
  total: number
  stars: number
  /** 實際答了幾題（心用完會提早結束） */
  answered: number
  livesOut: boolean
  wrong: { prompt: string; answer: string }[]
  /** 這回合之前的最佳星數（用來顯示「新紀錄！」或最佳紀錄） */
  prevBest: number
  /** 從介紹頁進來的（上一頁就是介紹頁） */
  fromHub: boolean
  /** 魔王關才有：打倒了沒、剩幾格血、是不是第一次打倒 */
  boss?: { won: boolean; hpLeft: number; firstWin: boolean }
}

/** 打倒魔王時，先讓最後一擊的動畫播完再結算 */
const BOSS_DOWN_MS = 900

function GameSessionInner({ boss: bossMode }: { boss: boolean }) {
  const { islandId = '' } = useParams()
  const navigate = useNavigate()
  const location = useLocation()
  const fromHub = (location.state as { fromHub?: boolean } | null)?.fromHub === true
  /** 正在離開：自己發出的「回上一頁」不要被返回鍵確認擋下來 */
  const leavingRef = useRef(false)
  const { ready, activeProfile } = useAuthProfile()
  const island = getIsland(islandId)
  const boss = bossMode && island ? BOSSES[island.id] : null
  const roundSize = boss ? BOSS_ROUND : ROUND_SIZE
  const {
    streak,
    setStreak,
    livesPulse,
    bumpScore,
    bumpLives,
    burstCorrect,
    burstStreak,
  } = useCelebration()

  const roundKey = `${island?.id ?? ''}:${activeProfile?.id ?? ''}:${activeProfile?.grade ?? ''}:${roundSize}`
  const questions = useMemo(() => {
    if (!island || !activeProfile) return []
    const progress = loadProgress()
    const bank = getBank(island.id, activeProfile.grade)
    const opts = {
      wrongIds: progress.wrongIds,
      recentCorrectIds: progress.recentCorrectIds,
    }
    const isChoiceLike = (q: (typeof bank)[number]) =>
      q.engine === 'choice' || q.engine === 'scenario'

    // 健康島：排順序題和選擇題各半（排順序在輸送帶上照順序點）
    if (island.id === 'health') {
      const orders = bank.filter((q) => q.engine === 'order')
      const others = bank.filter(isChoiceLike)
      const orderPick = drawRoundDiversePrompt(orders, Math.min(4, orders.length), opts)
      const otherPick = drawRound(others, Math.max(0, roundSize - orderPick.length), opts)
      return [...orderPick, ...otherPick].sort(() => Math.random() - 0.5)
    }
    const playable = bank.filter(isChoiceLike)
    const pool = playable.length ? playable : bank
    return drawRoundDiversePrompt(pool, roundSize, opts)
  }, [roundKey, island, activeProfile, roundSize])

  const [index, setIndex] = useState(0)
  const [correctCount, setCorrectCount] = useState(0)
  const [wrongIds, setWrongIds] = useState<string[]>([])
  const [correctIds, setCorrectIds] = useState<string[]>([])
  const [lives, setLives] = useState(3)
  const [reveal, setReveal] = useState<Reveal | null>(null)
  const [leaveOpen, setLeaveOpen] = useState(false)
  const [muted, setMutedState] = useState(isMuted)
  useEffect(() => onMutedChange(setMutedState), [])
  /** 答錯後等著要做的事（出下一題或結算）：時間到或點正確答案卡就執行 */
  const pendingRef = useRef<{ timer: number; run: () => void } | null>(null)

  const advance = useCallback(() => {
    const p = pendingRef.current
    if (!p) return
    pendingRef.current = null
    window.clearTimeout(p.timer)
    setReveal(null)
    p.run()
  }, [])

  useEffect(
    () => () => {
      if (pendingRef.current) window.clearTimeout(pendingRef.current.timer)
    },
    [],
  )

  const finishRound = useCallback(
    (nextCorrect: number, nextWrong: string[], nextOk: string[], answered: number, livesOut: boolean) => {
      if (!island) return
      const wrongList = questions
        .filter((x) => nextWrong.includes(x.id))
        .map((x) => ({ prompt: reviewPrompt(x), answer: answerText(x) }))
      if (boss) {
        const won = nextCorrect >= BOSS_HP
        const { firstWin } = recordBossResult({
          islandId: island.id,
          won,
          wrongQuestionIds: nextWrong,
          correctQuestionIds: nextOk,
        })
        playSfx(won ? 'success' : 'wrong', 0.6)
        const summary: RoundSummary = {
          correct: nextCorrect,
          total: questions.length,
          stars: 0,
          prevBest: 0,
          answered,
          livesOut,
          fromHub,
          wrong: wrongList,
          boss: { won, hpLeft: Math.max(0, BOSS_HP - nextCorrect), firstWin },
        }
        navigate(`/island/${island.id}/result`, { replace: true, state: summary })
        return
      }
      const prevBest = getIslandStars(island.id)
      const { earned } = recordRoundResult({
        islandId: island.id,
        correct: nextCorrect,
        total: questions.length,
        wrongQuestionIds: nextWrong,
        correctQuestionIds: nextOk,
      })
      playSfx('success', 0.6)
      const summary: RoundSummary = {
        correct: nextCorrect,
        total: questions.length,
        stars: earned,
        prevBest,
        answered,
        livesOut,
        fromHub,
        wrong: wrongList,
      }
      navigate(`/island/${island.id}/result`, { replace: true, state: summary })
    },
    [island, navigate, questions, fromHub, boss],
  )

  const onResult = useCallback(
    (ok: boolean) => {
      if (!island) return
      const q = questions[index]
      if (!q) return

      const nextCorrect = correctCount + (ok ? 1 : 0)
      const nextWrong = ok ? wrongIds : [...wrongIds, q.id]
      const nextOk = ok ? [...correctIds, q.id] : correctIds
      const nextLives = ok ? lives : lives - 1
      const nextStreak = ok ? streak + 1 : 0

      setCorrectCount(nextCorrect)
      setWrongIds(nextWrong)
      setCorrectIds(nextOk)
      setLives(nextLives)
      setStreak(nextStreak)

      if (ok) {
        bumpScore()
        if (nextStreak === 3 || nextStreak === 5 || nextStreak === 8) {
          burstStreak(nextStreak)
        } else {
          burstCorrect()
        }
      } else {
        bumpLives()
      }

      const lastQuestion = index + 1 >= questions.length
      // 心用完「而且」還有題目沒答，才算提早結束（第 8 題剛好扣完最後一顆心，這回合其實答完了）
      const livesOut = nextLives <= 0 && !lastQuestion
      // 魔王關：血條打光就贏了，不用答完 10 題
      const bossDown = boss !== null && nextCorrect >= BOSS_HP
      const run = livesOut || lastQuestion || bossDown
        ? () => finishRound(nextCorrect, nextWrong, nextOk, index + 1, livesOut)
        : () => setIndex((i) => i + 1)
      if (ok && bossDown) {
        pendingRef.current = { run, timer: window.setTimeout(advance, BOSS_DOWN_MS) }
        return
      }
      if (ok) {
        run()
        return
      }
      // 答錯：先亮出正確答案，孩子看清楚再往下
      setReveal({ answer: answerText(q), explain: explainText(q) })
      pendingRef.current = { run, timer: window.setTimeout(advance, REVEAL_MS) }
    },
    [
      island,
      questions,
      index,
      correctCount,
      wrongIds,
      correctIds,
      lives,
      streak,
      setStreak,
      bumpScore,
      bumpLives,
      burstCorrect,
      burstStreak,
      finishRound,
      advance,
      boss,
    ],
  )

  // 已經答過題才問一下；還沒開始就直接離開
  const answeredAny = correctCount + wrongIds.length > 0
  // 手機「返回」鍵（瀏覽器上一頁）：答過題就先問；換題、結算、按「離開」不攔
  const blocker = useBlocker(
    ({ currentLocation, nextLocation, historyAction }) =>
      answeredAny && !leavingRef.current && historyAction === 'POP' && currentLocation.pathname !== nextLocation.pathname,
  )
  const asking = leaveOpen || blocker.state === 'blocked'
  const leave = useCallback(() => {
    if (!island) return
    if (pendingRef.current) window.clearTimeout(pendingRef.current.timer)
    pendingRef.current = null
    leavingRef.current = true
    // 上一頁就是介紹頁：回上一頁；不然（直接開網址）換成介紹頁
    if (fromHub) navigate(-1)
    else navigate(`/island/${island.id}`, { replace: true })
  }, [island, navigate, fromHub])

  if (!ready) return <div className="page center">載入中…</div>
  if (!activeProfile) return <Navigate to="/profiles" replace />
  if (!island) return <Navigate to="/" replace />
  // 魔王還沒出現（星星不夠）：回介紹頁
  if (boss && getIslandStars(island.id) < BOSS_UNLOCK_STARS && !isBossBeaten(island.id)) {
    return <Navigate to={`/island/${island.id}`} replace />
  }
  if (questions.length === 0) {
    return (
      <div className="app-shell page center">
        <p>這座島還沒有題目。</p>
        <Link to="/" className="app-btn soft">
          回地圖
        </Link>
      </div>
    )
  }

  const q = questions[index]!
  const total = questions.length

  return (
    <div
      className="app-shell app-shell--session"
      style={{
        ['--accent' as string]: island.accent,
        ['--soft' as string]: island.soft,
        ['--deep' as string]: island.deep,
        ['--tone-top' as string]: island.soft,
        ['--tone-left' as string]: island.accent,
        ['--tone-right' as string]: island.deep,
      }}
    >
      <header className="app-topbar session-topbar">
        <div>
          <p className="app-kicker">{island.short}</p>
          <h1 className="app-heading">{island.name}</h1>
          {boss ? <p className="app-sub">魔王關</p> : null}
          {/* 魔王關的目標只有把血條打光，不另外顯示題目進度，免得兩條進度搞混 */}
          {boss ? null : (
            <div className="session-progress" role="img" aria-label={`第 ${index + 1} / ${total} 題`}>
              {Array.from({ length: total }, (_, i) => (
                <span
                  key={i}
                  className={`session-progress__seg${i < index ? ' is-done' : i === index ? ' is-now' : ''}`}
                />
              ))}
            </div>
          )}
        </div>
        <div className="app-chip-row">
          {streak >= 2 ? (
            <span className="app-chip streak-chip" key={`streak-${streak}`}>
              連擊 ×{streak}
            </span>
          ) : null}
          <span
            className={`app-chip lives${livesPulse ? ' is-pulse' : ''}`}
            key={`lives-${livesPulse}`}
          >
            ♥ {Math.max(0, lives)}
          </span>
          <button
            type="button"
            className={`app-btn soft session-mute${muted ? ' is-off' : ''}`}
            aria-label={muted ? '打開音效' : '關掉音效'}
            aria-pressed={muted}
            title={muted ? '音效已關閉' : '音效開著'}
            onClick={() => {
              setMuted(!muted)
              if (muted) playSfx('tap', 0.3)
            }}
          >
            ♪
          </button>
          <button
            type="button"
            className="app-btn soft"
            onClick={() => {
              playSfx('tap', 0.3)
              if (answeredAny) setLeaveOpen(true)
              else leave()
            }}
          >
            離開
          </button>
        </div>
      </header>

      {boss ? (
        <BossBar boss={boss} hp={Math.max(0, BOSS_HP - correctCount)} maxHp={BOSS_HP} misses={wrongIds.length} />
      ) : null}
      <Suspense fallback={<p className="play-help">關卡載入中…</p>}>
        <KPlayStage
          mode={island.playMode ?? 'runner'}
          slow={island.slow}
          question={q}
          index={index}
          onResult={onResult}
          introCountdown={index === 0}
          reveal={reveal}
          onRevealTap={advance}
          paused={asking}
        />
      </Suspense>
      {/* 其他玩法在舞台裡已經有操作提示，舞台下方不再重複；只有輸送帶沒有，保留說明 */}
      {(island.playMode ?? 'runner') === 'conveyor' ? <p className="play-help session-help">{island.howToPlay}</p> : null}
      <ConfirmDialog
        open={asking}
        title="要離開這一回合嗎？"
        message={
          boss
            ? `已經打掉 ${correctCount} 格血，現在離開這次挑戰不算。`
            : `已經答了 ${correctCount + wrongIds.length} 題，現在離開這回合不會記錄星星。`
        }
        confirmLabel="離開"
        cancelLabel="繼續玩"
        onConfirm={() => {
          if (blocker.state === 'blocked') blocker.proceed()
          else leave()
        }}
        onCancel={() => {
          if (blocker.state === 'blocked') blocker.reset()
          setLeaveOpen(false)
        }}
      />
    </div>
  )
}

export function GameSession({ boss = false }: { boss?: boolean }) {
  const { islandId = '' } = useParams()
  // 圍棋島不出題，改成下棋
  if (getIsland(islandId)?.kind === 'go') return <GoGame boss={boss} />
  return (
    <CelebrationProvider>
      <GameSessionInner boss={boss} />
    </CelebrationProvider>
  )
}
