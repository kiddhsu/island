import { useEffect, useState } from 'react'

/**
 * 念題目：用瀏覽器內建的中文語音（不用另外下載音檔）
 * 有些手機沒有中文語音；離線時線上語音也不能用，這時 useCanSpeak 會是 false，按鈕就不顯示
 */

const synth = typeof window !== 'undefined' && 'speechSynthesis' in window ? window.speechSynthesis : null

/** 挑中文語音：台灣優先，再來其他中文；離線時只能用裝置內建的 */
function pickVoice(): SpeechSynthesisVoice | null {
  if (!synth) return null
  const online = typeof navigator === 'undefined' || navigator.onLine
  const usable = synth
    .getVoices()
    .filter((v) => /^zh/i.test(v.lang) && (v.localService || online))
  const rank = (v: SpeechSynthesisVoice) =>
    (/zh[-_]TW/i.test(v.lang) ? 0 : /zh[-_](HK|Hant)/i.test(v.lang) ? 1 : 2) + (v.localService ? 0 : 0.5)
  return usable.sort((a, b) => rank(a) - rank(b))[0] ?? null
}

/** 念之前整理文字：「問：」前的換行改成停頓，全形問號念起來比較自然 */
function toSpeech(text: string) {
  return text.replace(/\s*\n+\s*/g, '。').replace(/＝？/g, '等於多少？').replace(/＋/g, '加').replace(/－/g, '減')
}

export function speak(text: string) {
  const voice = pickVoice()
  if (!synth || !voice) return
  synth.cancel()
  const u = new SpeechSynthesisUtterance(toSpeech(text))
  u.voice = voice
  u.lang = voice.lang
  u.rate = 0.9
  synth.speak(u)
}

export function stopSpeaking() {
  synth?.cancel()
}

/** 這台裝置現在能不能念中文（語音清單是非同步載入的，網路狀態也會變） */
export function useCanSpeak() {
  const [can, setCan] = useState(() => !!pickVoice())
  useEffect(() => {
    if (!synth) return
    const update = () => setCan(!!pickVoice())
    update()
    synth.addEventListener('voiceschanged', update)
    window.addEventListener('online', update)
    window.addEventListener('offline', update)
    return () => {
      synth.removeEventListener('voiceschanged', update)
      window.removeEventListener('online', update)
      window.removeEventListener('offline', update)
    }
  }, [])
  return can
}
