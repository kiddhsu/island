import { useLayoutEffect, useRef } from 'react'
import { useLocation } from 'react-router-dom'
import { registerSW } from 'virtual:pwa-register'
import { waitForPendingWrites } from 'firebase/firestore'
import { getFirebaseDb } from './firebase'

/**
 * 新版 App 的套用時機：
 * - 切回前景時去檢查有沒有新版（iOS 主畫面 App 從背景切回來不會重新載入，不主動問就永遠是舊版）
 * - 新版下載好，若剛打開／剛切回來（孩子還沒開始操作），且不在作答，馬上重新整理
 * - 其他時候先記著，等孩子下一次換頁時順便重新整理，看起來只是換頁慢一點
 * - 遊戲中不重新整理（會整輪重來）：遊戲頁之間的換頁（例如關卡→結果頁）不觸發
 */

/** 遊戲中的頁面：關卡、魔王、結果頁（結果頁靠換頁帶過來的成績，也算在遊戲流程裡） */
export function isPlayPath(pathname: string) {
  return /^\/island\/[^/]+\/(play|boss|result)\/?$/.test(pathname)
}

/** 剛打開／剛切回前景後多久內，算孩子還沒開始操作 */
const FRESH_MS = 3000
/** 切回前景時，距上次檢查不到這麼久就不再檢查 */
const CHECK_GAP_MS = 60_000
/** 重新整理前，最多等雲端存檔送出多久 */
const SAVE_WAIT_MS = 2000

let pending = false
let reloading = false
let freshSince = Date.now()
let lastCheck = Date.now()
/** 目前的路由路徑（不含 basename） */
let currentPath = routerPath()

function routerPath() {
  const base = import.meta.env.BASE_URL.replace(/\/$/, '')
  const path = window.location.pathname
  return path.startsWith(base) ? path.slice(base.length) || '/' : path
}

async function reloadNow() {
  if (reloading) return
  reloading = true
  // 還沒送上雲端的進度先送完，免得重新整理時掉資料；沒網路就最多等 SAVE_WAIT_MS
  const db = getFirebaseDb()
  if (db) {
    await Promise.race([
      waitForPendingWrites(db).catch(() => undefined),
      new Promise((resolve) => setTimeout(resolve, SAVE_WAIT_MS)),
    ])
  }
  window.location.reload()
}

function onUpdateReady() {
  pending = true
  if (Date.now() - freshSince < FRESH_MS && !isPlayPath(currentPath)) void reloadNow()
}

/** 在 main.tsx 呼叫一次：註冊 service worker，並在切回前景時檢查新版 */
export function startSwUpdates() {
  registerSW({
    immediate: true,
    onNeedReload: onUpdateReady,
    onRegisteredSW(_url, registration) {
      if (!registration) return
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState !== 'visible') return
        freshSince = Date.now()
        // 背景時已經下載好新版：切回來這一刻孩子還沒操作，直接套用
        if (pending && !isPlayPath(currentPath)) {
          void reloadNow()
          return
        }
        if (Date.now() - lastCheck < CHECK_GAP_MS) return
        lastCheck = Date.now()
        registration.update().catch(() => undefined) // 沒網路就算了，下次切回來再試
      })
    },
  })
}

/** 放在 Router 裡：有新版待套用時，孩子一換頁就重新整理（遊戲頁之間的換頁除外） */
export function DeferredReload() {
  const { pathname } = useLocation()
  const prev = useRef(pathname)
  useLayoutEffect(() => {
    const from = prev.current
    prev.current = pathname
    currentPath = pathname
    if (from === pathname || !pending) return
    if (isPlayPath(from) && isPlayPath(pathname)) return
    void reloadNow()
  }, [pathname])
  return null
}
