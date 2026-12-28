import { useEffect, useState } from 'react'
import { Navigate, useLocation, useNavigate, useParams } from 'react-router-dom'
import {
  CelebrationProvider,
  useCelebration,
} from '../context/CelebrationContext'
import { useAuthProfile } from '../context/AuthProfileContext'
import { BossFigure } from '../components/BossBar'
import { BOSSES } from '../data/bosses'
import { getIsland } from '../data/islands'
import { resultTitle } from '../lib/celebrate'
import { playSfx } from '../lib/sfx'
import type { RoundSummary } from './GameSession'

/** 舊版（或從別處帶來）的資料可能只有前三項 */
type ResultState = Pick<RoundSummary, 'correct' | 'total' | 'stars'> & Partial<RoundSummary>

function ResultInner() {
  const { islandId = '' } = useParams()
  const location = useLocation()
  const navigate = useNavigate()
  const { ready, activeProfile } = useAuthProfile()
  const island = getIsland(islandId)
  const state = (location.state as ResultState | null) ?? null
  const { burstResult } = useCelebration()
  const [litStars, setLitStars] = useState(0)
  const [ctaReady, setCtaReady] = useState(false)

  const stars = state?.stars ?? 0
  const bossResult = state?.boss ?? null

  useEffect(() => {
    if (state == null) return
    // 魔王關：打倒了放滿天彩帶，沒打倒就安靜一點
    burstResult(bossResult ? (bossResult.won ? 3 : 0) : stars)
    setLitStars(0)
    setCtaReady(false)

    const timers: number[] = []
    for (let i = 1; i <= stars; i++) {
      timers.push(
        window.setTimeout(() => setLitStars(i), 320 + (i - 1) * 320),
      )
    }
    timers.push(window.setTimeout(() => setCtaReady(true), 1000))
    return () => {
      for (const t of timers) window.clearTimeout(t)
    }
  }, [islandId, stars, state, burstResult, bossResult])

  if (!ready) return <div className="page center">載入中…</div>
  if (!activeProfile) return <Navigate to="/profiles" replace />
  if (!island) return <Navigate to="/" replace />
  if (!state) return <Navigate to={`/island/${island.id}`} replace />

  const livesOut = state.livesOut === true
  const answered = state.answered ?? state.total
  const wrong = state.wrong ?? []
  const prevBest = state.prevBest
  const newRecord = prevBest !== undefined && state.stars > prevBest
  const best = Math.max(prevBest ?? 0, state.stars)
  const title = livesOut ? '心用完了，休息一下再挑戰' : resultTitle(state.stars)
  const boss = bossResult ? BOSSES[island.id] : null
  const playPath = `/island/${island.id}/${boss ? 'boss' : 'play'}`

  return (
    <div
      className="app-shell"
      style={{
        ['--accent' as string]: island.accent,
        ['--soft' as string]: island.soft,
        ['--deep' as string]: island.deep,
        ['--tone-top' as string]: island.soft,
        ['--tone-left' as string]: island.accent,
        ['--tone-right' as string]: island.deep,
      }}
    >
      <div className="result-wrap">
        <header className="app-topbar">
          <div>
            <p className="app-kicker">{boss ? '魔王關結束' : '本回合結束'}</p>
            <h1 className="app-heading">{island.name}</h1>
          </div>
        </header>
        <div className={`app-card result-card-fx${wrong.length > 0 ? ' has-review' : ''}`}>
          <div className="result-summary">
          {boss && bossResult ? (
            <div className={`result-boss${bossResult.won ? ' is-won' : ''}`}>
              <BossFigure boss={boss} size={96} className={bossResult.won ? 'is-down' : ''} />
              <p className="result-title">
                {bossResult.won ? `打倒${boss.name}了！` : `${boss.name}還站著`}
              </p>
              <p className="result-boss__line">
                {bossResult.won ? `「${boss.defeated}」` : `還差 ${bossResult.hpLeft} 格血，再挑戰一次！`}
              </p>
              {bossResult.won ? (
                <p className={`result-record${bossResult.firstWin ? ' is-new' : ''}`}>
                  {bossResult.firstWin ? '拿到破島徽章！' : '破島徽章已經拿過了'}
                </p>
              ) : null}
              <p>
                答了 {answered} 題，答對 {state.correct} 題
              </p>
            </div>
          ) : (
          <>
          <p className="result-title">{title}</p>
          <p className="result-stars" aria-label={`${state.stars} 顆星`}>
            {Array.from({ length: 3 }, (_, i) => (
              <span
                key={i}
                className={`result-star${i < litStars ? ' is-lit' : ''}`}
              >
                {i < litStars ? '★' : '☆'}
              </span>
            ))}
          </p>
          {newRecord ? (
            <p className="result-record is-new">新紀錄！</p>
          ) : prevBest !== undefined && best > state.stars ? (
            <p className="result-record" aria-label={`最佳紀錄 ${best} 顆星`}>
              最佳紀錄 {'★'.repeat(best)}
              {'☆'.repeat(3 - best)}
            </p>
          ) : null}
          <p>
            {livesOut
              ? `答了 ${answered} 題，答對 ${state.correct} 題`
              : `答對 ${state.correct} / ${state.total}`}
          </p>
          </>
          )}
          </div>
          {wrong.length > 0 ? (
            <section className="result-review" aria-label="這回合錯的題目">
              <h2>這回合錯的題目</h2>
              <ol>
                {wrong.map((w, i) => (
                  <li key={i}>
                    <p className="result-review__q">{w.prompt}</p>
                    <p className="result-review__a">
                      <span aria-hidden>✓ </span>
                      {w.answer}
                    </p>
                  </li>
                ))}
              </ol>
              <p className="result-review__note">下一回合會先出這幾題，練到會為止。</p>
            </section>
          ) : null}
          <div
            className={`result-actions${ctaReady ? ' is-ready' : ''}`}
            style={{ display: 'grid', gap: 10, marginTop: 16 }}
          >
            <button
              type="button"
              className="app-btn block"
              onClick={() => {
                playSfx('enter', 0.45)
                // 取代結算頁：之後按返回回介紹頁，不會疊出一堆舊的結算頁
                navigate(playPath, { replace: true, state: { fromHub: state?.fromHub === true } })
              }}
            >
              {boss ? (bossResult?.won ? '再打一次魔王' : '再挑戰魔王') : '再玩一次'}
            </button>
            <button
              type="button"
              className="app-btn soft block"
              onClick={() => {
                playSfx('tap', 0.4)
                navigate('/', { replace: true })
              }}
            >
              回地圖
            </button>
            <button
              type="button"
              className="app-btn ghost block"
              onClick={() => {
                playSfx('tap', 0.4)
                // 上一頁就是介紹頁：回上一頁，按返回才會回地圖；不然換成介紹頁
                if (state?.fromHub) navigate(-1)
                else navigate(`/island/${island.id}`, { replace: true })
              }}
            >
              回關卡介紹
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

export function Result() {
  return (
    <CelebrationProvider>
      <ResultInner />
    </CelebrationProvider>
  )
}
