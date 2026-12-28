import { useMemo, useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { IslandWorld3D } from '../components/IslandWorld3D'
import { useVersionPeek } from '../components/VersionPeek'
import { useAuthProfile } from '../context/AuthProfileContext'
import { ISLANDS } from '../data/islands'
import { getIslandStars, isBossBeaten } from '../lib/progress'
import { playSfx } from '../lib/sfx'

export function HomeMap() {
  const navigate = useNavigate()
  const { ready, activeProfile, user, cloudEnabled } =
    useAuthProfile()
  const [listOpen, setListOpen] = useState(false)
  const versionPeek = useVersionPeek()

  const starsMap = useMemo(() => {
    const m: Record<string, number> = {}
    for (const island of ISLANDS) {
      m[island.id] = getIslandStars(island.id)
    }
    return m
  }, [activeProfile?.id, activeProfile?.grade])
  const badgeMap = useMemo(() => {
    const m: Record<string, boolean> = {}
    for (const island of ISLANDS) m[island.id] = isBossBeaten(island.id)
    return m
  }, [activeProfile?.id, activeProfile?.grade])

  if (!ready) return <div className="page center">載入中…</div>
  if (!activeProfile) return <Navigate to="/profiles" replace />

  return (
    <div className="app-shell map-shell map-shell--bleed">
      <IslandWorld3D starsMap={starsMap} badgeMap={badgeMap} />

      <header className="map-topbar map-topbar--float">
        <div>
          <p className="map-kicker">ISLAND QUEST</p>
          <h1 className="map-heading" {...versionPeek.bind}>
            今天想去哪一座？
          </h1>
          {versionPeek.peek}
          <p className="map-sub">
            <span className="map-profile-mark" aria-hidden>
              {activeProfile.emoji}
            </span>{' '}
            {activeProfile.name}・小
            {activeProfile.grade === 1 ? '一' : '二'}
            {cloudEnabled && user ? '・已同步' : ''}
          </p>
        </div>
        <div className="map-top-actions">
          <button
            type="button"
            className="map-tool"
            onClick={() => {
              playSfx('tap', 0.35)
              setListOpen((v) => !v)
            }}
          >
            {listOpen ? '收合' : '清單'}
          </button>
          <button
            type="button"
            className="map-tool"
            onClick={() => {
              playSfx('tap', 0.3)
              // 換人頁記得是誰來的：按返回或「回到〇〇的地圖」可以回來（地圖這一頁留在瀏覽紀錄裡）
              if (activeProfile) navigate('/profiles', { state: { switchFrom: activeProfile.id } })
            }}
          >
            換人
          </button>
        </div>
      </header>

      {listOpen ? (
        <aside className="map-list-panel" aria-label="島嶼清單">
          <div className="map-list-head">
            <h2>全部小島</h2>
            <button
              type="button"
              className="map-tool"
              onClick={() => {
                playSfx('tap', 0.3)
                setListOpen(false)
              }}
            >
              關閉
            </button>
          </div>
          <ul>
            {ISLANDS.map((island, i) => (
              <li key={island.id}>
                <Link
                  to={`/island/${island.id}`}
                  onClick={() => playSfx('enter', 0.4)}
                >
                  <span className="map-list-num" style={{ color: island.accent }}>
                    {String(i + 1).padStart(2, '0')}
                  </span>
                  <span>
                    <strong>{island.name}</strong>
                    <small>{island.short}</small>
                  </span>
                  <span className="map-list-stars">
                    ★{starsMap[island.id] ?? 0}
                    {badgeMap[island.id] ? (
                      <span
                        className="map-list-badge"
                        style={{ ['--badge' as string]: island.accent, ['--badge-deep' as string]: island.deep }}
                        role="img"
                        aria-label="已拿到破島徽章"
                        title="破島徽章"
                      />
                    ) : null}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </aside>
      ) : null}
    </div>
  )
}
