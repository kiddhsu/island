import { useEffect, useRef } from 'react'
import { playSfx } from '../lib/sfx'

type Props = {
  open: boolean
  title: string
  message: string
  confirmLabel: string
  cancelLabel?: string
  /** 會清掉資料的動作（刪除）：確認鈕用珊瑚色 */
  danger?: boolean
  onConfirm: () => void
  onCancel: () => void
}

/**
 * 柔霧幾何的確認框：刪除、改年級、遊戲中離開這類點錯就回不去的動作用
 * 預設焦點在「取消」，孩子亂點比較不會誤觸
 */
export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel,
  cancelLabel = '先不要',
  danger = false,
  onConfirm,
  onCancel,
}: Props) {
  const cancelRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!open) return
    cancelRef.current?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onCancel])

  if (!open) return null

  return (
    <div className="confirm-backdrop" onClick={onCancel}>
      <div
        className="confirm-card"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-title"
        aria-describedby="confirm-message"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="confirm-body">
          <h2 id="confirm-title">{title}</h2>
          <p id="confirm-message">{message}</p>
          <div className="confirm-actions">
            <button
              ref={cancelRef}
              type="button"
              className="app-btn block confirm-safe"
              onClick={() => {
                playSfx('tap', 0.3)
                onCancel()
              }}
            >
              {cancelLabel}
            </button>
            <button
              type="button"
              className={`app-btn soft block${danger ? ' confirm-danger' : ''}`}
              onClick={() => {
                playSfx('tap', 0.3)
                onConfirm()
              }}
            >
              {confirmLabel}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
