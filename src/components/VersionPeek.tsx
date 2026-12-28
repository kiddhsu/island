import { useEffect, useRef, useState, type CSSProperties, type MouseEvent } from 'react'

/** 長按多久才浮出 */
const HOLD_MS = 1000
/** 浮出後多久淡出 */
const SHOW_MS = 2500

/**
 * 給大人確認目前是哪一版：長按標題 1 秒，畫面下方淡淡浮出「🌱 建置時間」，幾秒後消失。
 * 用法：const { bind, peek } = useVersionPeek()；<h1 {...bind}>…</h1>{peek}
 */
export function useVersionPeek() {
  const [show, setShow] = useState(false)
  const holdTimer = useRef<number | undefined>(undefined)
  const hideTimer = useRef<number | undefined>(undefined)

  useEffect(
    () => () => {
      window.clearTimeout(holdTimer.current)
      window.clearTimeout(hideTimer.current)
    },
    [],
  )

  const cancel = () => window.clearTimeout(holdTimer.current)
  const start = () => {
    cancel()
    holdTimer.current = window.setTimeout(() => {
      setShow(true)
      window.clearTimeout(hideTimer.current)
      hideTimer.current = window.setTimeout(() => setShow(false), SHOW_MS)
    }, HOLD_MS)
  }

  const bind = {
    onPointerDown: start,
    onPointerUp: cancel,
    onPointerLeave: cancel,
    onPointerCancel: cancel,
    // iOS 長按文字會跳出選取／放大鏡選單，關掉
    onContextMenu: (e: MouseEvent) => e.preventDefault(),
    style: { WebkitTouchCallout: 'none', WebkitUserSelect: 'none', userSelect: 'none' } as CSSProperties,
  }

  const peek = (
    <span aria-hidden={!show} style={{ ...PEEK_STYLE, opacity: show ? 0.75 : 0 }}>
      🌱 {__BUILD_DATE__}
    </span>
  )

  return { bind, peek }
}

const PEEK_STYLE: CSSProperties = {
  position: 'fixed',
  left: '50%',
  bottom: 'calc(env(safe-area-inset-bottom, 0px) + 16px)',
  transform: 'translateX(-50%)',
  padding: '4px 12px',
  borderRadius: 999,
  background: 'rgba(0, 0, 0, 0.55)',
  color: '#fff',
  fontSize: 13,
  lineHeight: 1.4,
  pointerEvents: 'none',
  transition: 'opacity 0.3s',
  zIndex: 9999,
}
