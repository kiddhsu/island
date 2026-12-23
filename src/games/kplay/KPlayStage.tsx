import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import kaplay from 'kaplay'
import { displayPrompt } from '../../lib/questionText'
import { speak, stopSpeaking, useCanSpeak } from '../../lib/speak'
import { playSfx } from '../../lib/sfx'
import type { PlayMode, Question } from '../../types'
import { PlayCountdown } from '../play/PlayCountdown'
import { createCatcher } from './games/catcher'
import { createClockBoats } from './games/clockBoats'
import { createConveyor } from './games/conveyor'
import { createRunner } from './games/runner'
import { createSling } from './games/sling'
import { createWhack } from './games/whack'
import { freshFont, makeFx, readPalette, sizeChanged, sizeFor, textOf, type GameFactory, type GameHandle, type Size } from './shared'

const GAMES: Record<PlayMode, GameFactory> = {
  runner: createRunner,
  catch: createCatcher,
  whack: createWhack,
  clock: createClockBoats,
  conveyor: createConveyor,
  sling: createSling,
}

/** 畫布實際顯示的像素密度：裝置像素比 × 放大倍數（1～2.5，太高手機會吃力） */
function crispDensity(host: HTMLElement, size: Size) {
  const r = host.getBoundingClientRect()
  const scale = Math.min(r.width / size.W, r.height / size.H) || 1
  return Math.max(1, Math.min(2.5, (window.devicePixelRatio || 1) * scale))
}

/** 答題後等多久才出下一題（讓答對／答錯的動畫播完） */
const NEXT_DELAY = 650

/** 正確答案卡出現後這段時間內不接受點擊：孩子手停不下來，不然一閃就被點掉 */
const REVEAL_LOCK_MS = 800

/** 答錯時蓋在舞台上的正確答案卡 */
export type Reveal = { answer: string; explain: string }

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
  /** 答錯後亮出正確答案（null 表示沒有）；點一下就繼續 */
  reveal?: Reveal | null
  onRevealTap?: () => void
  /** 暫停遊戲（例如確認框打開時，時間條不能偷偷走完） */
  paused?: boolean
}

/**
 * 小遊戲舞台：題目列（React）＋ KAPLAY 畫布
 * 整輪只建一次畫布，換題時呼叫 setQuestion，遊戲畫面是連續的
 */
export function KPlayStage({
  mode,
  slow = false,
  question,
  index,
  onResult,
  introCountdown = false,
  reveal = null,
  onRevealTap,
  paused = false,
}: Props) {
  const hostRef = useRef<HTMLDivElement>(null)
  const handleRef = useRef<GameHandle | null>(null)
  const resultRef = useRef(onResult)
  const lastReport = useRef(0)
  const kRef = useRef<ReturnType<typeof kaplay> | null>(null)
  const pausedRef = useRef(paused)
  const revealAt = useRef(0)
  const canSpeak = useCanSpeak()
  const promptText = displayPrompt(question, mode)

  // 卡片一畫出來就記時間（useLayoutEffect：比使用者能點到的時間更早）
  useLayoutEffect(() => {
    if (reveal) revealAt.current = performance.now()
  }, [reveal])

  // 換題、離開時停止朗讀
  useEffect(() => stopSpeaking, [question.id])
  const [ready, setReady] = useState(!introCountdown)

  useEffect(() => {
    resultRef.current = onResult
  }, [onResult])

  useEffect(() => {
    pausedRef.current = paused
    if (kRef.current) kRef.current.debug.paused = paused
  }, [paused])

  useEffect(() => {
    const host = hostRef.current
    if (!host) return
    type Live = { k: ReturnType<typeof kaplay>; canvas: HTMLCanvasElement; game: GameHandle; size: Size }
    let live: Live | null = null
    /** 沒有題目在進行（還沒出題、或這題已回報）：可以直接重建畫布 */
    let locked = true
    /** 題目進行中轉向了：這題維持原版面（縮放置中），下一題才換 */
    let pending = false
    let resizeTimer = 0

    const measure = () => {
      const r = host.getBoundingClientRect()
      return sizeFor(r.width, r.height)
    }
    const destroy = () => {
      if (!live) return
      live.k.quit()
      live.canvas.remove()
      live = null
      kRef.current = null
    }
    // 依舞台形狀建立畫布與遊戲（直拿手機是直式版面）
    const build = () => {
      destroy()
      pending = false
      const size = measure()
      freshFont()
      const canvas = document.createElement('canvas')
      canvas.className = 'kplay-canvas'
      host.appendChild(canvas)
      const k = kaplay({
        canvas,
        width: size.W,
        height: size.H,
        letterbox: true,
        stretch: true,
        global: false,
        touchToMouse: true,
        debug: false,
        focus: false,
        loadingScreen: false,
        backgroundAudio: false,
        // 畫布會被放大到舞台大小（電腦、平板常放大 2 倍以上）：解析度跟著放大，字和邊緣才不會有鋸齒
        pixelDensity: crispDensity(host, size),
        background: [0, 0, 0, 0],
      })
      const pal = readPalette(k, host)
      const fx = makeFx(k, pal)
      const game = GAMES[mode]({
        k,
        W: size.W,
        H: size.H,
        portrait: size.portrait,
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
      live = { k, canvas, game, size }
      kRef.current = k
      k.debug.paused = pausedRef.current
      // 開發模式：讓自動測試查得到目標位置與畫布大小
      if (import.meta.env.DEV) {
        ;(window as unknown as { __kplay?: unknown }).__kplay = { peek: () => game.peek?.() ?? [], canvas, size }
      }
    }
    build()

    // 轉向或舞台大小變很多：等穩定後再處理
    const ro = new ResizeObserver(() => {
      window.clearTimeout(resizeTimer)
      resizeTimer = window.setTimeout(() => {
        if (!live || !sizeChanged(live.size, measure())) return
        if (locked) build()
        else pending = true
      }, 200)
    })
    ro.observe(host)

    handleRef.current = {
      setQuestion(q, n) {
        if (pending) build()
        locked = false
        live?.game.setQuestion(q, n)
      },
    }
    return () => {
      ro.disconnect()
      window.clearTimeout(resizeTimer)
      handleRef.current = null
      destroy()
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
      <p className={`play-prompt${canSpeak ? ' has-speak' : ''}`} key={question.id}>
        {promptText}
        {canSpeak ? (
          <button
            type="button"
            className="play-speak"
            aria-label="念題目"
            title="念題目"
            onClick={() => speak(promptText)}
          >
            🔊
          </button>
        ) : null}
      </p>
      <div className="play-stage kplay-stage" ref={hostRef}>
        {!ready && <PlayCountdown resetKey="kplay-intro" onReady={onReady} />}
        {reveal ? (
          <button
            type="button"
            className="kplay-reveal"
            aria-live="assertive"
            onClick={() => {
              if (performance.now() - revealAt.current < REVEAL_LOCK_MS) return
              onRevealTap?.()
            }}
          >
            <span className="kplay-reveal__card">
              <span className="kplay-reveal__body">
                <span className="kplay-reveal__kicker">正確答案是</span>
                <span className={`kplay-reveal__answer${reveal.answer.length > 10 ? ' is-long' : ''}`}>{reveal.answer}</span>
                {reveal.explain ? <span className="kplay-reveal__explain">{reveal.explain}</span> : null}
                <span className="kplay-reveal__tap">點一下繼續</span>
              </span>
            </span>
          </button>
        ) : null}
      </div>
    </div>
  )
}
