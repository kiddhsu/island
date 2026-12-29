import { useEffect, useRef, useState } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { useAuthProfile } from '../context/AuthProfileContext'
import {
  PROFILE_COLORS,
  PROFILE_MARKS,
  isDefaultProfile,
} from '../lib/profiles'
import type { Grade } from '../types'
import { playSfx } from '../lib/sfx'
import { countBossBadges } from '../lib/progress'
import { ISLANDS } from '../data/islands'

const ISLAND_IDS = ISLANDS.map((i) => i.id)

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
  /** 孩子自己點過顏色／記號後，就不再自動換 */
  const pickedRef = useRef({ color: false, emoji: false })
  // 新增表單預設選還沒有人用的顏色和記號，兩張卡片才不會長得一樣
  useEffect(() => {
    const usedColors = new Set(profiles.map((p) => p.color))
    const usedMarks = new Set(profiles.map((p) => p.emoji))
    if (!pickedRef.current.color) setColor(PROFILE_COLORS.find((c) => !usedColors.has(c)) ?? PROFILE_COLORS[0])
    if (!pickedRef.current.emoji) setEmoji(PROFILE_MARKS.find((m) => !usedMarks.has(m)) ?? PROFILE_MARKS[0])
  }, [profiles])
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  /** 要確認的動作：刪除探險家、或改年級 */
  const [ask, setAsk] = useState<
    { kind: 'delete' | 'grade'; id: string; name: string; grade: Grade } | null
  >(null)
  /** 編輯中的探險家：名字、顏色、記號都能改，星星保留 */
  const [edit, setEdit] = useState<
    { id: string; name: string; color: string; emoji: string } | null
  >(null)

  // 從地圖按「換人」進來：目前的探險家先不取消（選了別人才換），按返回或「回到〇〇的地圖」就回原本的地圖
  const location = useLocation()
  const switchFrom = (location.state as { switchFrom?: string } | null)?.switchFrom ?? null
  const backTo = switchFrom ? profiles.find((p) => p.id === switchFrom) ?? null : null

  if (!ready) {
    return <div className="page center">載入中…</div>
  }

  if (activeProfile && !backTo) {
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
    <div className="app-shell app-shell--center">
      <div className="profiles-wrap">
        <header className="app-topbar profiles-topbar">
          <div>
            <p className="app-kicker">學習島</p>
            <h1 className="app-heading">誰要去探險？</h1>
            <p className="app-sub">選探險家，年級會決定題庫</p>
            {backTo ? (
              <button
                type="button"
                className="app-btn soft profiles-back"
                disabled={busy}
                onClick={() => {
                  playSfx('tap', 0.3)
                  navigate(-1)
                }}
              >
                ← 回到{backTo.name}的地圖
              </button>
            ) : null}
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
                <small>
                  小{p.grade === 1 ? '一' : '二'} · 徽章 {countBossBadges(p.id, ISLAND_IDS)}／{ISLAND_IDS.length}
                </small>
              </button>
              <div className={`profile-tools${isDefaultProfile(p) ? '' : ' has-delete'}`}>
                <button
                  type="button"
                  onClick={() => setEdit({ id: p.id, name: p.name, color: p.color, emoji: p.emoji })}
                >
                  編輯
                </button>
                <button
                  type="button"
                  onClick={() => setAsk({ kind: 'grade', id: p.id, name: p.name, grade: p.grade })}
                >
                  改為小{p.grade === 1 ? '二' : '一'}
                </button>
                {!isDefaultProfile(p) ? (
                  <button
                    type="button"
                    className="profile-tools__delete"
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
                  onClick={() => { pickedRef.current.color = true; setColor(c) }}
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
                  onClick={() => { pickedRef.current.emoji = true; setEmoji(mark) }}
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
      {edit ? (
        <div
          className="confirm-backdrop"
          onClick={(e) => {
            if (e.target === e.currentTarget) setEdit(null)
          }}
          onKeyDown={(e) => {
            if (e.key === 'Escape') setEdit(null)
          }}
        >
          <div className="confirm-card confirm-card--edit" role="dialog" aria-modal="true" aria-labelledby="edit-title">
            <div className="confirm-body profile-edit">
              <h2 id="edit-title">編輯探險家</h2>
              <label className="field">
                <span>暱稱（最多 8 個字）</span>
                <input
                  value={edit.name}
                  maxLength={8}
                  autoFocus
                  onChange={(e) => setEdit({ ...edit, name: e.target.value })}
                />
              </label>
              <div className="field">
                <span>顏色</span>
                <div className="swatches">
                  {PROFILE_COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      className={`swatch ${edit.color === c ? 'is-on' : ''}`}
                      style={{ background: c }}
                      onClick={() => setEdit({ ...edit, color: c })}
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
                      className={`mark-pick ${edit.emoji === mark ? 'is-on' : ''}`}
                      onClick={() => setEdit({ ...edit, emoji: mark })}
                      aria-label={`記號 ${mark}`}
                    >
                      {mark}
                    </button>
                  ))}
                </div>
              </div>
              <p>星星和完成次數都會留著。</p>
              <div className="confirm-actions">
                <button type="button" className="app-btn ghost" onClick={() => setEdit(null)}>
                  先不要
                </button>
                <button
                  type="button"
                  className="app-btn"
                  disabled={busy || !edit.name.trim()}
                  onClick={() => {
                    const e = edit
                    setEdit(null)
                    setBusy(true)
                    void renameProfile(e.id, { name: e.name.trim(), color: e.color, emoji: e.emoji })
                      .then(() => playSfx('success', 0.4))
                      .catch(() => setErr('儲存失敗，請再試一次'))
                      .finally(() => setBusy(false))
                  }}
                >
                  {edit.name.trim() ? '儲存' : '先輸入暱稱'}
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}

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
            : `會改用小${ask?.grade === 1 ? '二' : '一'}題庫，星星從小${ask?.grade === 1 ? '二' : '一'}的紀錄開始算。小${ask?.grade === 1 ? '一' : '二'}的星星會留著，改回來就看得到。圍棋島不分年級，星星不受影響。`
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
