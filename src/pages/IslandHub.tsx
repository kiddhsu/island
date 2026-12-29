import { useRef, useState } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import { BossFigure } from '../components/BossBar'
import { useAuthProfile } from '../context/AuthProfileContext'
import { BOSSES, BOSS_HP } from '../data/bosses'
import { getIsland } from '../data/islands'
import { BOSS_UNLOCK_STARS, getIslandClears, getIslandStars, isBossBeaten } from '../lib/progress'
import { playSfx } from '../lib/sfx'
import { CAPTURE_TARGET } from '../lib/go'
import { loadGoSettings, OPPONENT_LABEL, saveGoSettings, type GoOpponent, type GoSettings } from './GoGame'
import type { PlayMode } from '../types'

const MODE_LABEL: Record<PlayMode, string> = {
  runner: '石台快跑',
  catch: '接接樂',
  whack: '打地鼠',
  clock: '鐘塔小船',
  conveyor: '分類輸送帶',
  sling: '心情彈弓',
}

export function IslandHub() {
  const { islandId = '' } = useParams()
  const navigate = useNavigate()
  const { ready, activeProfile } = useAuthProfile()
  const island = getIsland(islandId)
  /** 連點兩下只進一次遊戲（不然會多一筆瀏覽紀錄，結算後按返回又開新的一局） */
  const starting = useRef(false)
  /** 圍棋島：棋盤大小和對手（記住上次的選擇） */
  const [goSet, setGoSet] = useState<GoSettings>(loadGoSettings)

  if (!ready) return <div className="page center">載入中…</div>
  if (!activeProfile) return <Navigate to="/profiles" replace />
  if (!island) return <Navigate to="/" replace />

  const stars = getIslandStars(island.id)
  const clears = getIslandClears(island.id)
  const boss = BOSSES[island.id]
  const bossBeaten = isBossBeaten(island.id)
  const bossOpen = bossBeaten || stars >= BOSS_UNLOCK_STARS
  const go = (path: string, extra: Partial<GoSettings> = {}) => {
    if (starting.current) return
    starting.current = true
    playSfx('enter', 0.5)
    // fromHub：上一頁就是介紹頁，離開或回介紹頁時直接回上一頁，瀏覽紀錄不會疊出兩個介紹頁
    navigate(path, { state: { fromHub: true, ...extra } })
  }
  const isGo = island.kind === 'go'
  const pickGo = (next: GoSettings) => {
    playSfx('tap', 0.3)
    setGoSet(next)
    saveGoSettings(next)
  }

  return (
    <div
      className="app-shell app-shell--hub"
      style={{
        ['--accent' as string]: island.accent,
        ['--soft' as string]: island.soft,
        ['--deep' as string]: island.deep,
        ['--tone-top' as string]: island.soft,
        ['--tone-left' as string]: island.accent,
        ['--tone-right' as string]: island.deep,
      }}
    >
      <div className="hub-wrap">
        <header className="app-topbar">
          <div>
            <p className="app-kicker">{island.short}</p>
            <h1 className="app-heading">{island.name}</h1>
            <p className="app-sub">
              ★{stars}/3 · 完成 {clears} 次
            </p>
          </div>
          <Link
            to="/"
            className="app-btn soft"
            onClick={() => playSfx('tap', 0.3)}
          >
            ← 地圖
          </Link>
        </header>

        <div className={`app-card hub-card-body${isGo ? ' hub-card-body--go' : ''}`}>
          <div className="hub-diamond" aria-hidden />
          {isGo ? (
            <>
              {/* 橫拿手機時左右兩欄：左邊介紹，右邊選棋盤、對手和開始鈕，一打開就看得到 */}
              <div className="go-intro__info">
                <p className="hub-blurb">{island.blurb}</p>
                <p className="app-muted">
                  玩法：吃子圍棋
                  <br />
                  {island.howToPlay}先吃到 {CAPTURE_TARGET} 顆子的人贏，黑棋先下。
                </p>
              </div>
              <div className="go-intro__pick">
              <div className="go-pick" role="radiogroup" aria-label="棋盤大小">
                <span className="go-pick__label">棋盤</span>
                {([9, 13] as const).map((n) => (
                  <button
                    key={n}
                    type="button"
                    role="radio"
                    aria-checked={goSet.size === n}
                    className={`go-pick__opt${goSet.size === n ? ' is-on' : ''}`}
                    onClick={() => pickGo({ ...goSet, size: n })}
                  >
                    {n} 路
                  </button>
                ))}
              </div>
              <div className="go-pick" role="radiogroup" aria-label="對手">
                <span className="go-pick__label">對手</span>
                {(['easy', 'normal', 'hard', 'two'] as GoOpponent[]).map((o) => (
                  <button
                    key={o}
                    type="button"
                    role="radio"
                    aria-checked={goSet.opponent === o}
                    className={`go-pick__opt${goSet.opponent === o ? ' is-on' : ''}`}
                    onClick={() => pickGo({ ...goSet, opponent: o })}
                  >
                    {OPPONENT_LABEL[o]}
                    <small>{o === 'easy' ? '★' : o === 'normal' ? '★★' : o === 'hard' ? '★★★' : '不算星'}</small>
                  </button>
                ))}
              </div>
              <p className="app-muted go-pick__note">
                {goSet.opponent === 'two'
                  ? '兩個人用同一台裝置輪流下，黑棋先下。'
                  : `你下黑棋先下，贏了${OPPONENT_LABEL[goSet.opponent]}拿 ${goSet.opponent === 'easy' ? 1 : goSet.opponent === 'normal' ? 2 : 3} 顆星。`}
              </p>
              <button
                type="button"
                className="app-btn block"
                style={{ marginTop: 12 }}
                onClick={() => go(`/island/${island.id}/play`, goSet)}
              >
                開始下棋
              </button>
              </div>
            </>
          ) : (
            <>
              <p className="hub-blurb">{island.blurb}</p>
              <p className="app-muted">
                玩法：{island.playMode ? MODE_LABEL[island.playMode] : ''}
                <br />
                {island.howToPlay}
                <br />
                年級：小{activeProfile.grade === 1 ? '一' : '二'}題庫
              </p>
              <button
                type="button"
                className="app-btn block"
                style={{ marginTop: 16 }}
                onClick={() => go(`/island/${island.id}/play`)}
              >
                開始探險
              </button>
            </>
          )}
        </div>

        <section
          className={`app-card hub-boss${bossOpen ? '' : ' is-locked'}${bossBeaten ? ' is-beaten' : ''}`}
          aria-label="魔王關"
        >
          <BossFigure boss={boss} size={72} className={bossOpen ? '' : 'is-shadow'} />
          <div className="hub-boss__info">
            <p className="app-kicker">魔王關{bossBeaten ? ' · 已打倒' : ''}</p>
            <p className="hub-boss__name">{bossOpen ? boss.name : '？？？'}</p>
            <p className="app-muted">
              {bossOpen
                ? isGo
                  ? `「${boss.taunt}」跟它下 9 路吃子圍棋，先吃到 ${CAPTURE_TARGET} 顆子就打倒它。`
                  : `「${boss.taunt}」答對 ${BOSS_HP} 題就能打倒它，答錯 3 次要重來。`
                : `這座島拿到 ${BOSS_UNLOCK_STARS} 顆星，魔王就會出現（現在 ${stars} 顆）。`}
            </p>
            {bossBeaten ? <p className="hub-boss__badge">破島徽章 ✓</p> : null}
            {bossOpen ? (
              <button
                type="button"
                className="app-btn block hub-boss__go"
                onClick={() => go(`/island/${island.id}/boss`)}
              >
                {bossBeaten ? '再打一次魔王' : '挑戰魔王'}
              </button>
            ) : null}
          </div>
        </section>
      </div>
    </div>
  )
}
