import { useEffect, useRef, useState } from 'react'
import type { BossMeta } from '../data/bosses'

const FILL = {
  top: 'var(--soft)',
  left: 'var(--accent)',
  right: 'var(--deep)',
  ink: 'var(--mv-ink)',
  paper: 'var(--mv-paper)',
} as const

/** 幾何魔王本體（地圖、介紹頁、魔王關共用） */
export function BossFigure({ boss, size = 64, className = '' }: { boss: BossMeta; size?: number; className?: string }) {
  return (
    <svg
      className={`boss-figure ${className}`}
      viewBox="0 0 100 100"
      width={size}
      height={size}
      aria-hidden
    >
      {boss.body.map(([face, pts], i) => (
        <polygon
          key={i}
          points={pts}
          fill={FILL[face]}
          {...(face === 'paper' ? { stroke: 'var(--mv-ink)', strokeOpacity: 0.35, strokeWidth: 1 } : {})}
        />
      ))}
      {boss.lines?.map(([x1, y1, x2, y2], i) => (
        <line key={`l${i}`} x1={x1} y1={y1} x2={x2} y2={y2} stroke="var(--mv-ink)" strokeOpacity={0.5} strokeWidth={1.2} />
      ))}
      {boss.eyes.map(([x, y], i) => (
        <polygon
          key={`e${i}`}
          points={`${x},${y - 4} ${x + 3},${y} ${x},${y + 4} ${x - 3},${y}`}
          fill="var(--mv-ink)"
        />
      ))}
    </svg>
  )
}

/**
 * 魔王關上方的魔王列：魔王、名字、血條
 * hp 變少時播「被打中」，hits 變多時播「反擊」
 */
export function BossBar({ boss, hp, maxHp, misses }: { boss: BossMeta; hp: number; maxHp: number; misses: number }) {
  const [anim, setAnim] = useState<'' | 'hit' | 'attack'>('')
  const [tick, setTick] = useState(0)
  const prev = useRef({ hp, misses })

  useEffect(() => {
    const p = prev.current
    prev.current = { hp, misses }
    if (hp < p.hp) setAnim('hit')
    else if (misses > p.misses) setAnim('attack')
    else return
    setTick((t) => t + 1)
    const t = window.setTimeout(() => setAnim(''), 520)
    return () => window.clearTimeout(t)
  }, [hp, misses])

  return (
    <section
      className={`boss-bar${anim ? ` is-${anim}` : ''}${hp <= 0 ? ' is-down' : ''}`}
      aria-label={`${boss.name}，還剩 ${hp} 格血`}
    >
      <div className="boss-bar__fig">
        <BossFigure boss={boss} size={56} key={`f${tick}`} />
        {anim === 'hit' ? <span className="boss-bar__orb" key={`o${tick}`} aria-hidden /> : null}
      </div>
      <div className="boss-bar__info">
        <p className="boss-bar__name">
          {boss.name}
          <span className="boss-bar__count">
            {hp} / {maxHp}
          </span>
        </p>
        <div className="boss-bar__hp" aria-hidden>
          {Array.from({ length: maxHp }, (_, i) => (
            <span key={i} className={`boss-bar__seg${i < hp ? ' is-on' : ''}`} />
          ))}
        </div>
      </div>
    </section>
  )
}
