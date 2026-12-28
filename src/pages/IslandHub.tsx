import { useRef } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import { BossFigure } from '../components/BossBar'
import { useAuthProfile } from '../context/AuthProfileContext'
import { BOSSES, BOSS_HP } from '../data/bosses'
import { getIsland } from '../data/islands'
import { BOSS_UNLOCK_STARS, getIslandClears, getIslandStars, isBossBeaten } from '../lib/progress'
import { playSfx } from '../lib/sfx'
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

  if (!ready) return <div className="page center">載入中…</div>
  if (!activeProfile) return <Navigate to="/profiles" replace />
  if (!island) return <Navigate to="/" replace />

  const stars = getIslandStars(island.id)
  const clears = getIslandClears(island.id)
  const boss = BOSSES[island.id]
  const bossBeaten = isBossBeaten(island.id)
  const bossOpen = bossBeaten || stars >= BOSS_UNLOCK_STARS
  const go = (path: string) => {
    if (starting.current) return
    starting.current = true
    playSfx('enter', 0.5)
    // fromHub：上一頁就是介紹頁，離開或回介紹頁時直接回上一頁，瀏覽紀錄不會疊出兩個介紹頁
    navigate(path, { state: { fromHub: true } })
  }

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

        <div className="app-card hub-card-body">
          <div className="hub-diamond" aria-hidden />
          <p className="hub-blurb">{island.blurb}</p>
          <p className="app-muted">
            玩法：{MODE_LABEL[island.playMode]}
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
                ? `「${boss.taunt}」答對 ${BOSS_HP} 題就能打倒它，答錯 3 次要重來。`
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
