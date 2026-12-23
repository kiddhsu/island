import { useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { useAuthProfile } from '../context/AuthProfileContext'
import {
  PROFILE_COLORS,
  PROFILE_MARKS,
  isDefaultProfile,
} from '../lib/profiles'
import type { Grade } from '../types'
import { playSfx } from '../lib/sfx'

export function Profiles() {
  const navigate = useNavigate()
  const {
    ready,
    cloudEnabled,
    user,
    profiles,
    activeProfile,
    syncing,
    syncError,
    signInWithGoogle,
    signOutUser,
    selectProfile,
    createProfile,
    renameProfile,
    deleteProfile,
  } = useAuthProfile()

  const [name, setName] = useState('')
  const [color, setColor] = useState<string>(PROFILE_COLORS[0])
  const [emoji, setEmoji] = useState<string>(PROFILE_MARKS[0])
  const [grade, setGrade] = useState<Grade>(1)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  /** 要確認的動作：刪除探險家、或改年級 */
  const [ask, setAsk] = useState<
    { kind: 'delete' | 'grade'; id: string; name: string; grade: Grade } | null
  >(null)

  if (!ready) {
    return <div className="page center">載入中…</div>
  }

  if (activeProfile) {
    return <Navigate to="/" replace />
  }

  async function onSelect(id: string) {
    setBusy(true)
    setErr(null)
    try {
      playSfx('enter', 0.45)
      await selectProfile(id)
      navigate('/')
    } catch {
      setErr('選取失敗，請再試一次')
    } finally {
      setBusy(false)
    }
  }

  async function onCreate() {
    setBusy(true)
    setErr(null)
    try {
      const p = await createProfile({ name, color, emoji, grade })
      playSfx('success', 0.5)
      await selectProfile(p.id)
      navigate('/')
    } catch {
      setErr('建立失敗')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="app-shell">
      <div className="profiles-wrap">
        <header className="app-topbar profiles-topbar">
          <div>
            <p className="app-kicker">學習島</p>
            <h1 className="app-heading">誰要去探險？</h1>
            <p className="app-sub">選探險家，年級會決定題庫</p>
          </div>
          <div className="profiles-auth-inline">
            {cloudEnabled ? (
              user ? (
                <button
                  type="button"
                  className="app-btn soft"
                  onClick={() => void signOutUser()}
                >
                  登出
                </button>
              ) : (
                <button
                  type="button"
                  className="app-btn"
                  title="用 Google 登入，進度可同步到其他裝置"
                  onClick={() =>
                    void signInWithGoogle().catch(() =>
                      setErr('登入失敗，請確認已設定 Firebase'),
                    )
                  }
                >
                  Google 登入
                </button>
              )
            ) : (
              <span className="app-muted profiles-auth-hint">本機進度</span>
            )}
          </div>
        </header>
        {cloudEnabled && syncing ? (
          <p className="app-muted">同步中…</p>
        ) : null}
        {cloudEnabled && syncError ? <p className="error">{syncError}</p> : null}

        <section className="profile-grid">
          {profiles.map((p) => (
            <article
              key={p.id}
              className="profile-card"
              style={{ borderColor: p.color }}
            >
              <button
                type="button"
                className="profile-main"
                disabled={busy}
                onClick={() => void onSelect(p.id)}
              >
                <span
                  className="avatar"
                  style={{ background: p.color }}
                  aria-hidden
                >
                  {p.emoji}
                </span>
                <strong>{p.name}</strong>
                <small>小{p.grade === 1 ? '一' : '二'}</small>
              </button>
              <div className="profile-tools">
                <button
                  type="button"
                  onClick={() => setAsk({ kind: 'grade', id: p.id, name: p.name, grade: p.grade })}
                >
                  改為小{p.grade === 1 ? '二' : '一'}
                </button>
                {!isDefaultProfile(p) ? (
                  <button
                    type="button"
                    onClick={() => setAsk({ kind: 'delete', id: p.id, name: p.name, grade: p.grade })}
                  >
                    刪除
                  </button>
                ) : null}
              </div>
            </article>
          ))}
        </section>

        <section className="app-card">
          <h2>新增小朋友</h2>
          <label className="field">
            暱稱（最多 8 個字）
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="例如：小美"
              maxLength={8}
            />
          </label>
          <div className="field">
            <span>年級</span>
            <div className="seg">
              <button
                type="button"
                className={grade === 1 ? 'is-on' : ''}
                onClick={() => setGrade(1)}
              >
                小一
              </button>
              <button
                type="button"
                className={grade === 2 ? 'is-on' : ''}
                onClick={() => setGrade(2)}
              >
                小二
              </button>
            </div>
          </div>
          <div className="field">
            <span>顏色</span>
            <div className="swatches">
              {PROFILE_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  className={`swatch ${color === c ? 'is-on' : ''}`}
                  style={{ background: c }}
                  onClick={() => setColor(c)}
                  aria-label={c}
                />
              ))}
            </div>
          </div>
          <div className="field">
            <span>記號</span>
            <div className="swatches">
              {PROFILE_MARKS.map((mark) => (
                <button
                  key={mark}
                  type="button"
                  className={`mark-pick ${emoji === mark ? 'is-on' : ''}`}
                  onClick={() => setEmoji(mark)}
                  aria-label={`記號 ${mark}`}
                >
                  {mark}
                </button>
              ))}
            </div>
          </div>
          <button
            type="button"
            className="app-btn block"
            disabled={busy || !name.trim()}
            onClick={() => void onCreate()}
          >
            {name.trim() ? '建立並開始' : '先輸入暱稱'}
          </button>
        </section>

        {err ? <p className="error">{err}</p> : null}
      </div>
      <ConfirmDialog
        open={ask !== null}
        title={
          ask?.kind === 'delete'
            ? `要刪除「${ask.name}」嗎？`
            : `「${ask?.name ?? ''}」要改成小${ask?.grade === 1 ? '二' : '一'}嗎？`
        }
        message={
          ask?.kind === 'delete'
            ? '這位探險家的星星和進度都會清掉，刪了就找不回來。'
            : `會改用小${ask?.grade === 1 ? '二' : '一'}題庫，星星從小${ask?.grade === 1 ? '二' : '一'}的紀錄開始算。小${ask?.grade === 1 ? '一' : '二'}的星星會留著，改回來就看得到。`
        }
        confirmLabel={ask?.kind === 'delete' ? '刪除' : `改成小${ask?.grade === 1 ? '二' : '一'}`}
        danger={ask?.kind === 'delete'}
        onConfirm={() => {
          const a = ask
          setAsk(null)
          if (!a) return
          if (a.kind === 'delete') void deleteProfile(a.id)
          else void renameProfile(a.id, { grade: a.grade === 1 ? 2 : 1 })
        }}
        onCancel={() => setAsk(null)}
      />
    </div>
  )
}
