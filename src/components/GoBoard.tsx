import { useMemo } from 'react'
import { starPoints, type GoState } from '../lib/go'

/** 一格 10 單位，棋盤四周留 8 單位 */
const CELL = 10
const PAD = 8
/** 石台的厚度（下緣看得到的左右兩面） */
const DEPTH = 5

type Props = {
  game: GoState
  /** 13 路先點一下會出現的預覽棋 */
  ghost: number | null
  /** 只剩一口氣的棋，畫上小三角提醒 */
  atari: Set<number>
  disabled: boolean
  onTap: (i: number) => void
}

/** 八角形的棋子（切面石塊），中心 (x, y) */
function stonePoints(x: number, y: number, r: number) {
  const k = r * 0.42
  return [
    [x - k, y - r], [x + k, y - r], [x + r, y - k], [x + r, y + k],
    [x + k, y + r], [x - k, y + r], [x - r, y + k], [x - r, y - k],
  ].map((p) => p.join(',')).join(' ')
}

/** 左上的亮切面 */
function facetPoints(x: number, y: number, r: number) {
  const k = r * 0.42
  return [[x - k, y - r], [x + k, y - r], [x, y], [x - r, y - k], [x - r, y + k * 0.2]]
    .map((p) => p.join(',')).join(' ')
}

/**
 * 柔霧幾何風的石台棋盤：頂面是棋盤，下緣露出左右兩個側面
 * 每個交叉點有一塊透明的點擊區，孩子點在格子附近就算
 */
export function GoBoard({ game, ghost, atari, disabled, onTap }: Props) {
  const { size, cells, last, turn } = game
  const span = (size - 1) * CELL
  const W = span + PAD * 2
  const stars = useMemo(() => starPoints(size), [size])
  const pos = (i: number) => [PAD + (i % size) * CELL, PAD + Math.floor(i / size) * CELL] as const
  const r = CELL * 0.44
  const cut = 6

  return (
    <svg
      className={`go-board${disabled ? ' is-wait' : ''}`}
      viewBox={`0 0 ${W + DEPTH} ${W + DEPTH}`}
      role="grid"
      aria-label={`${size} 路棋盤`}
    >
      {/* 石台側面：左下 accent、右下 deep */}
      <polygon className="go-side-left" points={`${cut},${W} ${W},${W} ${W + DEPTH},${W + DEPTH} ${cut + DEPTH},${W + DEPTH} ${DEPTH},${W - cut + DEPTH}`} />
      <polygon className="go-side-right" points={`${W},${cut} ${W + DEPTH},${cut + DEPTH} ${W + DEPTH},${W + DEPTH} ${W},${W}`} />
      {/* 頂面（切角） */}
      <polygon className="go-top" points={`${cut},0 ${W},0 ${W},${W - cut} ${W - cut},${W} 0,${W} 0,${cut}`} />
      {Array.from({ length: size }, (_, k) => (
        <g key={k} className="go-line">
          <line x1={PAD} y1={PAD + k * CELL} x2={PAD + span} y2={PAD + k * CELL} />
          <line x1={PAD + k * CELL} y1={PAD} x2={PAD + k * CELL} y2={PAD + span} />
        </g>
      ))}
      {stars.map((i) => {
        const [x, y] = pos(i)
        return <polygon key={`s${i}`} className="go-star" points={`${x},${y - 1.4} ${x + 1.4},${y} ${x},${y + 1.4} ${x - 1.4},${y}`} />
      })}
      {cells.map((v, i) => {
        if (!v) return null
        const [x, y] = pos(i)
        const tone = v === 1 ? 'b' : 'w'
        return (
          <g key={`c${i}`} className={`go-stone go-stone--${tone}${i === last ? ' is-last' : ''}`}>
            <polygon className="go-stone__shadow" points={stonePoints(x + 0.8, y + 1, r)} />
            <polygon className="go-stone__body" points={stonePoints(x, y, r)} />
            <polygon className="go-stone__facet" points={facetPoints(x, y, r)} />
            {i === last ? <polygon className="go-stone__last" points={`${x},${y - 1.6} ${x + 1.6},${y} ${x},${y + 1.6} ${x - 1.6},${y}`} /> : null}
            {atari.has(i) ? <polygon className="go-stone__atari" points={`${x},${y - r - 2.4} ${x + 2},${y - r + 0.8} ${x - 2},${y - r + 0.8}`} /> : null}
          </g>
        )
      })}
      {ghost !== null && !cells[ghost] ? (() => {
        const [x, y] = pos(ghost)
        return (
          <g className={`go-stone go-stone--${turn === 1 ? 'b' : 'w'} is-ghost`}>
            <polygon className="go-stone__body" points={stonePoints(x, y, r)} />
          </g>
        )
      })() : null}
      {cells.map((v, i) => {
        if (v) return null
        const [x, y] = pos(i)
        const row = Math.floor(i / size) + 1
        const col = (i % size) + 1
        return (
          <rect
            key={`t${i}`}
            className="go-hit"
            x={x - CELL / 2}
            y={y - CELL / 2}
            width={CELL}
            height={CELL}
            role="gridcell"
            aria-label={`第 ${row} 行第 ${col} 列`}
            onClick={() => {
              if (!disabled) onTap(i)
            }}
          />
        )
      })}
    </svg>
  )
}
