import { useCallback, useEffect, useRef, useState } from 'react'
import kaplay from 'kaplay'
import { playSfx } from '../../lib/sfx'
import type { PlayMode, Question } from '../../types'
import { PlayCountdown } from '../play/PlayCountdown'
import { createCatcher } from './games/catcher'
import { createClockBoats } from './games/clockBoats'
import { createConveyor } from './games/conveyor'
import { createRunner } from './games/runner'
import { createSling } from './games/sling'
import { createWhack } from './games/whack'
import { H, W, makeFx, readPalette, textOf, type GameFactory, type GameHandle } from './shared'

const GAMES: Record<PlayMode, GameFactory> = {
  runner: createRunner,
  catch: createCatcher,
  whack: createWhack,
  clock: createClockBoats,
  conveyor: createConveyor,
  sling: createSling,
}

/** 答題後等多久才出下一題（讓答對／答錯的動畫播完） */
const NEXT_DELAY = 650

type Props = {
  mode: PlayMode
  /** 閱讀島：放慢、多留讀題時間 */
  slow?: boolean
  question: Question
  /** 第幾題（0 起算），遊戲用來逐漸加快 */
  index: number
  onResult: (ok: boolean) => void
  /** 整輪第一題前 3、2、1 倒數 */
  introCountdown?: boolean
}

/**
 * 小遊戲舞台：題目列（React）＋ KAPLAY 畫布
 * 整輪只建一次畫布，換題時呼叫 setQuestion，遊戲畫面是連續的
 */
export function KPlayStage({ mode, slow = false, question, index, onResult, introCountdown = false }: Props) {
  const hostRef = useRef<HTMLDivElement>(null)
  const handleRef = useRef<GameHandle | null>(null)
  const resultRef = useRef(onResult)
  const lastReport = useRef(0)
  const [ready, setReady] = useState(!introCountdown)

  useEffect(() => {
    resultRef.current = onResult
  }, [onResult])

  useEffect(() => {
    const host = hostRef.current
    if (!host) return
    // 每次自己建 canvas，離開時整個拿掉（StrictMode 重跑也乾淨）
    const canvas = document.createElement('canvas')
    canvas.className = 'kplay-canvas'
    host.appendChild(canvas)
    const k = kaplay({
      canvas,
      width: W,
      height: H,
      letterbox: true,
      stretch: true,
      global: false,
      touchToMouse: true,
      debug: false,
      focus: false,
      loadingScreen: false,
      backgroundAudio: false,
      pixelDensity: Math.min(2, window.devicePixelRatio || 1),
      background: [0, 0, 0, 0],
    })
    const pal = readPalette(k, host)
    const fx = makeFx(k, pal)
    let locked = true
    const game = GAMES[mode]({
      k,
      pal,
      fx,
      slow,
      sfx: playSfx,
      report: (ok) => {
        if (locked) return
        locked = true
        lastReport.current = performance.now()
        resultRef.current(ok)
      },
    })
    // 特效畫在最上層
    k.onUpdate(fx.update)
    k.onDraw(fx.draw)
    handleRef.current = {
      setQuestion(q, n) {
        locked = false
        game.setQuestion(q, n)
      },
    }
    // 開發模式：讓自動測試查得到目標位置
    if (import.meta.env.DEV) (window as unknown as { __kplay?: unknown }).__kplay = { peek: () => game.peek?.() ?? [], canvas }
    return () => {
      handleRef.current = null
      k.quit()
      canvas.remove()
    }
  }, [mode, slow])

  // 換題：先載入這題要畫的字（字型還沒到就畫會被快取成後備字），再交給遊戲
  useEffect(() => {
    if (!ready) return
    let cancelled = false
    const wait = Math.max(0, NEXT_DELAY - (performance.now() - lastReport.current))
    const timer = window.setTimeout(async () => {
      try {
        await document.fonts.load('64px "Noto Sans TC"', textOf(question) + '◆0123456789')
      } catch {
        /* 字型載不到就用後備字 */
      }
      if (!cancelled) handleRef.current?.setQuestion(question, index)
    }, wait)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
    // 只在換題（或倒數結束）時觸發
  }, [question.id, ready]) // eslint-disable-line react-hooks/exhaustive-deps

  const onReady = useCallback(() => setReady(true), [])

  return (
    <div className="play-wrap">
      <p className="play-prompt" key={question.id}>
        {question.prompt}
      </p>
      <div className="play-stage kplay-stage" ref={hostRef}>
        {!ready && <PlayCountdown resetKey="kplay-intro" onReady={onReady} />}
      </div>
    </div>
  )
}
