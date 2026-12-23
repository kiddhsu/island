export type SfxName = 'tap' | 'correct' | 'wrong' | 'success' | 'enter'

const FILES: Record<SfxName, string> = {
  tap: 'tap.mp3',
  correct: 'correct.mp3',
  wrong: 'wrong.mp3',
  success: 'success.mp3',
  enter: 'enter.mp3',
}

const cache = new Map<SfxName, HTMLAudioElement>()

/* ── 靜音開關：記在這台裝置上，下次打開還是一樣 ── */
const MUTE_KEY = 'island-sfx-muted'
const listeners = new Set<(muted: boolean) => void>()
let muted = (() => {
  try {
    return localStorage.getItem(MUTE_KEY) === '1'
  } catch {
    return false
  }
})()

export function isMuted() {
  return muted
}

export function setMuted(next: boolean) {
  muted = next
  try {
    localStorage.setItem(MUTE_KEY, next ? '1' : '0')
  } catch {
    /* 無痕模式寫不進去就只在這次有效 */
  }
  for (const fn of listeners) fn(next)
}

export function onMutedChange(fn: (muted: boolean) => void) {
  listeners.add(fn)
  return () => {
    listeners.delete(fn)
  }
}

function urlFor(name: SfxName) {
  return `${import.meta.env.BASE_URL}sounds/${FILES[name]}`
}

function getAudio(name: SfxName) {
  let audio = cache.get(name)
  if (!audio) {
    audio = new Audio(urlFor(name))
    audio.preload = 'auto'
    cache.set(name, audio)
  }
  return audio
}

export function preloadSfx(
  names: SfxName[] = ['tap', 'correct', 'wrong', 'success', 'enter'],
) {
  for (const name of names) {
    try {
      getAudio(name)
    } catch {
      /* ignore */
    }
  }
}

export function playSfx(name: SfxName, volume = 0.55) {
  if (typeof window === 'undefined' || muted) return
  try {
    const base = getAudio(name)
    const node = base.cloneNode(true) as HTMLAudioElement
    node.volume = Math.min(1, Math.max(0, volume))
    void node.play().catch(() => {
      /* 瀏覽器可能擋自動播放；等使用者點過後即可 */
    })
  } catch {
    /* ignore */
  }
}
