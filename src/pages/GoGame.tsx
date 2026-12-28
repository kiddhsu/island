import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Navigate, useBlocker, useLocation, useNavigate } from 'react-router-dom'
import { BossBar } from '../components/BossBar'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { GoBoard } from '../components/GoBoard'
import { useAuthProfile } from '../context/AuthProfileContext'
import { BOSSES } from '../data/bosses'
import { getIsland } from '../data/islands'
import {
  applyMove,
  atariStones,
  chooseMove,
  legalMoves,
  newGame,
  tryPlay,
  type Color,
  type GoLevel,
  type GoState,
} from '../lib/go'
import {
  BOSS_UNLOCK_STARS,
  getIslandStars,
  isBossBeaten,
  recordGoResult,
} from '../lib/progress'
import { isMuted, onMutedChange, playSfx, setMuted } from '../lib/sfx'

/** 對手：電腦三種難度，或兩人用同一台裝置輪流下 */
export type GoOpponent = 'easy' | 'normal' | 'hard' | 'two'
export type GoSettings = { size: 9 | 13; opponent: GoOpponent }

const SETTINGS_KEY = 'island-go-settings'
export const OPPONENT_LABEL: Record<GoOpponent, string> = {
  easy: '簡單電腦',
  normal: '普通電腦',
  hard: '困難電腦',
  two: '兩人對下',
}

export function loadGoSettings(): GoSettings {
  try {
    const s = JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? '') as Partial<GoSettings>
    return {
      size: s.size === 13 ? 13 : 9,
      opponent: s.opponent && s.opponent in OPPONENT_LABEL ? s.opponent : 'easy',
    }
  } catch {
    return { size: 9, opponent: 'easy' }
  }
}

export function saveGoSettings(s: GoSettings) {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(s))
}

/** 電腦下之前停一下，孩子看得到「電腦想一想」 */
const THINK_MS = 550

type Ending = { winner: Color | 0; earned: number; prevBest: number; firstWin: boolean }

export function GoGame({ boss: bossMode }: { boss: boolean }) {
  const navigate = useNavigate()
  const location = useLocation()
  const st = location.state as ({ fromHub?: boolean } & Partial<GoSettings>) | null
  const fromHub = st?.fromHub === true
  const { ready, activeProfile } = useAuthProfile()
  const island = getIsland('go')!
  const boss = bossMode ? BOSSES.go : null

  const settings = useMemo<GoSettings>(() => {
    if (bossMode) return { size: 9, opponent: 'hard' }
    const saved = loadGoSettings()
    return {
      size: st?.size === 13 || st?.size === 9 ? st.size : saved.size,
      opponent: st?.opponent && st.opponent in OPPONENT_LABEL ? st.opponent : saved.opponent,
    }
  }, [bossMode, st?.size, st?.opponent])

  const vsComputer = settings.opponent !== 'two'
  const aiLevel: GoLevel = bossMode ? 'boss' : settings.opponent === 'two' ? 'easy' : settings.opponent
  /** 13 路格子小：先點一下預覽，再點一次才放下 */
  const confirmTap = settings.size === 13

  const [game, setGame] = useState<GoState>(() => newGame(settings.size))
  const [ghost, setGhost] = useState<number | null>(null)
  const [note, setNote] = useState('')
  const [ending, setEnding] = useState<Ending | null>(null)
  /** 下完後收起結果卡片，看看最後的盤面 */
  const [peekBoard, setPeekBoard] = useState(false)
  const [leaveOpen, setLeaveOpen] = useState(false)
  const [muted, setMutedState] = useState(isMuted)
  useEffect(() => onMutedChange(setMutedState), [])
  const leavingRef = useRef(false)
  const recordedRef = useRef(false)

  const moves = game.cells.filter(Boolean).length + game.caps[1] + game.caps[2]
  const aiTurn = vsComputer && game.turn === 2 && game.winner === null
  const atari = useMemo(() => atariStones(game), [game])

  const started = moves > 0 && game.winner === null
  const blocker = useBlocker(
    ({ currentLocation, nextLocation, historyAction }) =>
      started && !leavingRef.current && historyAction === 'POP' && currentLocation.pathname !== nextLocation.pathname,
  )
  const asking = leaveOpen || blocker.state === 'blocked'

  // 電腦下棋（確認框打開時暫停）
  useEffect(() => {
    if (!aiTurn || asking) return
    // 輪到電腦時孩子不能下，所以這裡的 game 就是最新的局面
    const t = window.setTimeout(() => {
      const m = chooseMove(game, aiLevel)
      const next = applyMove(game, m)
      const who = bossMode ? '石龍' : '電腦'
      if (m < 0) setNote(`${who}停一手。你也沒有好位置的話，可以按「停一手」，這盤就照吃子數決定輸贏。`)
      else if (next.caps[2] > game.caps[2]) {
        playSfx('wrong', 0.4)
        setNote(`${who}吃掉你 ${next.caps[2] - game.caps[2]} 顆子！`)
      } else {
        playSfx('tap', 0.25)
        setNote('')
      }
      setGame(next)
    }, THINK_MS)
    return () => window.clearTimeout(t)
  }, [aiTurn, aiLevel, asking, game, bossMode])

  // 輪到人卻沒有地方下：自動停一手
  useEffect(() => {
    if (game.winner !== null || aiTurn) return
    if (legalMoves(game, game.turn).length > 0) return
    setNote(vsComputer ? '你沒有地方可以下，停一手。' : `${game.turn === 1 ? '黑棋' : '白棋'}沒有地方下，停一手。`)
    setGame((g) => applyMove(g, -1))
  }, [game, aiTurn, vsComputer])

  // 分出勝負：記錄一次
  useEffect(() => {
    if (game.winner === null || recordedRef.current) return
    recordedRef.current = true
    const winner = game.winner
    let earned = 0
    let firstWin = false
    const prevBest = getIslandStars('go')
    if (vsComputer) {
      const r = recordGoResult({ level: bossMode ? 'boss' : (settings.opponent as 'easy' | 'normal' | 'hard'), won: winner === 1 })
      earned = r.earned
      firstWin = r.firstWin
    }
    playSfx(vsComputer && winner !== 1 ? 'wrong' : 'success', 0.6)
    setEnding({ winner, earned, prevBest, firstWin })
  }, [game.winner, vsComputer, bossMode, settings.opponent])

  const onTap = useCallback(
    (i: number) => {
      if (game.winner !== null || aiTurn) return
      const color = game.turn
      if (!tryPlay(game, i, color)) {
        playSfx('wrong', 0.25)
        setGhost(null)
        setNote(game.ko === i ? '這裡是打劫，要先下別的地方，下一手才能提回來。' : '這裡放下去會沒有氣，不能下。')
        return
      }
      if (confirmTap && ghost !== i) {
        playSfx('tap', 0.2)
        setGhost(i)
        setNote('再點一次同一個位置，就會放下棋子。')
        return
      }
      setGhost(null)
      const next = applyMove(game, i)
      const got = next.caps[color] - game.caps[color]
      if (got > 0) {
        playSfx('correct', 0.5)
        setNote(vsComputer ? `吃掉 ${got} 顆子！` : `${color === 1 ? '黑棋' : '白棋'}吃掉 ${got} 顆子！`)
      } else {
        playSfx('tap', 0.3)
        setNote('')
      }
      setGame(next)
    },
    [game, aiTurn, confirmTap, ghost, vsComputer],
  )

  const restart = () => {
    playSfx('enter', 0.4)
    recordedRef.current = false
    setEnding(null)
    setPeekBoard(false)
    setGhost(null)
    setNote('')
    setGame(newGame(settings.size))
  }

  const leave = useCallback(() => {
    leavingRef.current = true
    if (fromHub) navigate(-1)
    else navigate('/island/go', { replace: true })
  }, [fromHub, navigate])

  if (!ready) return <div className="page center">載入中…</div>
  if (!activeProfile) return <Navigate to="/profiles" replace />
  if (bossMode && getIslandStars('go') < BOSS_UNLOCK_STARS && !isBossBeaten('go')) {
    return <Navigate to="/island/go" replace />
  }

  const me = vsComputer ? '你' : '黑'
  const them = bossMode ? '石龍' : vsComputer ? '電腦' : '白'

  // 狀態提示：叫吃最重要
  const myAtari = [...atari].some((i) => game.cells[i] === game.turn)
  const theirAtari = [...atari].some((i) => game.cells[i] === (game.turn === 1 ? 2 : 1))
  let status = note
  if (!status) {
    if (aiTurn) status = bossMode ? '石龍想一想…' : '電腦想一想…'
    else if (myAtari)
      status = vsComputer
        ? '小心！你的棋只剩一口氣（被叫吃了），快長出去或先吃掉對方。'
        : `小心！${game.turn === 1 ? '黑棋' : '白棋'}有棋只剩一口氣（被叫吃了），快長出去或先吃掉對方。`
    else if (theirAtari)
      status = vsComputer
        ? '叫吃！對方的棋只剩一口氣，下在最後那口氣就能吃掉。'
        : `叫吃！${game.turn === 1 ? '白棋' : '黑棋'}有棋只剩一口氣，${game.turn === 1 ? '黑棋' : '白棋'}下在最後那口氣就能吃掉。`
    else if (vsComputer) status = confirmTap ? '輪到你（黑棋）：點一下選位置，再點一次放下。' : '輪到你（黑棋）：點交叉點放一顆棋。'
    else status = `輪到${game.turn === 1 ? '黑棋' : '白棋'}。`
  }

  // 兩人對下隨時可以停一手；對電腦時，電腦剛停一手才能跟著停（結束這盤）
  const canPass = game.winner === null && !aiTurn && (!vsComputer || game.last === -1)
  const passLabel = game.last === -1 ? '停一手（結束這盤）' : '停一手'

  const endTitle = (() => {
    if (!ending) return ''
    if (boss) return ending.winner === 1 ? `打倒${boss.name}了！` : `${boss.name}還在棋盤上`
    if (!vsComputer) return ending.winner === 0 ? '平手！' : `${ending.winner === 1 ? '黑棋' : '白棋'}贏了！`
    if (ending.winner === 1) return '你贏了！'
    if (ending.winner === 0) return '平手！'
    return '電腦贏了，再下一盤！'
  })()

  return (
    <div
      className="app-shell app-shell--session go-shell"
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
          <p className="app-kicker">{boss ? '魔王關' : '吃子圍棋'}</p>
          <h1 className="app-heading">{island.name}</h1>
          <p className="app-sub">
            {settings.size} 路 · {boss ? boss.name : OPPONENT_LABEL[settings.opponent]}
          </p>
        </div>
        <div className="app-chip-row">
          <span className={`app-chip go-cap go-cap--b${game.turn === 1 && game.winner === null ? ' is-turn' : ''}`}>
            ● {me} {game.caps[1]}/{game.target}
          </span>
          <span className={`app-chip go-cap go-cap--w${game.turn === 2 && game.winner === null ? ' is-turn' : ''}`}>
            ○ {them} {game.caps[2]}/{game.target}
          </span>
          <button
            type="button"
            className={`app-btn soft session-mute${muted ? ' is-off' : ''}`}
            aria-label={muted ? '打開音效' : '關掉音效'}
            aria-pressed={muted}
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
              if (started) setLeaveOpen(true)
              else leave()
            }}
          >
            離開
          </button>
        </div>
      </header>

      {boss ? (
        <BossBar
          boss={boss}
          hp={game.winner === 1 ? 0 : Math.max(0, game.target - game.caps[1])}
          maxHp={game.target}
          misses={game.caps[2]}
        />
      ) : null}
      <p className="play-prompt go-status" aria-live="polite">
        {ending ? `這盤結束：${endTitle.replace(/！$/, "")}（吃子 ${me} ${game.caps[1]}：${them} ${game.caps[2]}）` : status}
      </p>

      {canPass ? (
        <button
          type="button"
          className="app-btn soft go-pass"
          onClick={() => {
            playSfx('tap', 0.3)
            setGhost(null)
            setNote(
              vsComputer || game.last === -1
                ? ''
                : `${game.turn === 1 ? '黑棋' : '白棋'}停一手。${game.turn === 1 ? '白棋' : '黑棋'}也停一手的話，這盤就照吃子數決定輸贏。`,
            )
            setGame((g) => applyMove(g, -1))
          }}
        >
          {passLabel}
        </button>
      ) : null}
      <div className="go-stage">
        <GoBoard game={game} ghost={ghost} atari={atari} disabled={aiTurn || game.winner !== null} onTap={onTap} />
        {ending && !peekBoard ? (
          <div className="go-end app-card" role="dialog" aria-label={endTitle}>
            <p className="result-title">{endTitle}</p>
            {boss && ending.winner === 1 ? (
              <>
                {game.caps[1] < game.target ? <p className="app-muted">石龍沒有好位置可以下，認輸了。</p> : null}
                <p className="result-boss__line">「{boss.defeated}」</p>
                <p className={`result-record${ending.firstWin ? ' is-new' : ''}`}>
                  {ending.firstWin ? '拿到破島徽章！' : '破島徽章已經拿過了'}
                </p>
              </>
            ) : null}
            {vsComputer && !boss ? (
              <>
                <p className="result-stars" aria-label={`${ending.earned} 顆星`}>
                  {Array.from({ length: 3 }, (_, k) => (
                    <span key={k} className={`result-star${k < ending.earned ? ' is-lit' : ''}`}>
                      {k < ending.earned ? '★' : '☆'}
                    </span>
                  ))}
                </p>
                {ending.earned > ending.prevBest ? <p className="result-record is-new">新紀錄！</p> : null}
                <p className="app-muted">
                  {ending.winner === 1
                    ? `贏了${OPPONENT_LABEL[settings.opponent]}，拿到 ${ending.earned} 顆星。`
                    : settings.opponent === 'hard'
                      ? '困難電腦很強，多下幾盤就會越來越厲害。'
                      : '贏了簡單電腦 1 星、普通 2 星、困難 3 星。'}
                </p>
              </>
            ) : null}
            <p>
              吃子 {me} {game.caps[1]} ： {them} {game.caps[2]}
            </p>
            <div className="go-end__actions">
              <button
                type="button"
                className="app-btn ghost block"
                onClick={() => {
                  playSfx('tap', 0.3)
                  setPeekBoard(true)
                }}
              >
                看看棋盤
              </button>
              <button type="button" className="app-btn block" onClick={restart}>
                {boss ? (ending.winner === 1 ? '再打一次石龍' : '再挑戰石龍') : '再下一盤'}
              </button>
              <button
                type="button"
                className="app-btn soft block"
                onClick={() => {
                  playSfx('tap', 0.4)
                  leave()
                }}
              >
                回關卡介紹
              </button>
              <button
                type="button"
                className="app-btn ghost block"
                onClick={() => {
                  playSfx('tap', 0.4)
                  leavingRef.current = true
                  navigate('/', { replace: true })
                }}
              >
                回地圖
              </button>
            </div>
          </div>
        ) : null}
      </div>
      {ending && peekBoard ? (
        <div className="go-peekbar">
          <button
            type="button"
            className="app-btn soft"
            onClick={() => {
              playSfx('tap', 0.3)
              setPeekBoard(false)
            }}
          >
            看結果
          </button>
          <button type="button" className="app-btn" onClick={restart}>
            {boss ? (ending.winner === 1 ? '再打一次石龍' : '再挑戰石龍') : '再下一盤'}
          </button>
        </div>
      ) : null}

      <ConfirmDialog
        open={asking}
        title="要離開這一盤嗎？"
        message="棋還沒下完，現在離開這一盤不算。"
        confirmLabel="離開"
        cancelLabel="繼續下"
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
