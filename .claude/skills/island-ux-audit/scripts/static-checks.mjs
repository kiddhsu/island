// 靜態檢查：不用開瀏覽器，在 repo 根目錄執行 node .claude/skills/island-ux-audit/scripts/static-checks.mjs
// 輸出「待確認」清單：不是每一條都是錯，要人看過再決定
import fs from 'node:fs'
import path from 'node:path'

const root = process.cwd()
const rd = (p) => fs.readFileSync(path.join(root, p), 'utf8')
const out = []
const note = (cat, where, msg) => out.push({ cat, where, msg })

/* ── 1. CSS：柔霧幾何規則 ── */
for (const f of fs.readdirSync(path.join(root, 'src/styles'))) {
  if (!f.endsWith('.css') || f === 'tokens.css') continue
  rd('src/styles/' + f).split('\n').forEach((line, i) => {
    const at = `src/styles/${f}:${i + 1}`
    if (/^\s*(\/\*|\*)/.test(line)) return
    const hex = line.match(/#[0-9a-fA-F]{3,8}\b/g)
    if (hex) note('色票', at, `寫死的色碼 ${hex.join(' ')}（應改用 --mv-* 或島色）`)
    const r = line.match(/border-radius:\s*([^;]+)/)
    if (r && /(50%|999|[1-9]\d+px|\d+(\.\d+)?rem)/.test(r[1]) && !/\b0\b/.test(r[1].trim())) {
      const px = Math.max(...[...r[1].matchAll(/(\d+(?:\.\d+)?)(px|rem|%)/g)].map(([, n, u]) => (u === 'rem' ? n * 16 : u === '%' ? 99 : +n)))
      if (px >= 12) note('形狀', at, `大圓角 ${r[1].trim()}（柔霧幾何用切角）`)
    }
    // glow：x、y 都是 0、模糊大於 0（0 0 0 2px 這種是外框線，不算）
    const sh = line.match(/(?:box-shadow|drop-shadow)[:(]\s*([^;]+)/)
    if (sh && sh[1].split(/,(?![^(]*\))/).some((one) => {
      const n = [...one.replace(/\b(inset)\b/, '').matchAll(/(-?\d*\.?\d+)(px|rem)?/g)].map((m) => +m[1])
      return n.length >= 3 && n[0] === 0 && n[1] === 0 && n[2] > 0
    })) note('陰影', at, '疑似 glow（柔霧幾何用短位移陰影）')
  })
}

/* ── 1b. 沒在用的樣式（舊玩法留下的 class） ── */
const code = []
const walk = (d) => { for (const f of fs.readdirSync(d)) { const p = path.join(d, f); if (fs.statSync(p).isDirectory()) walk(p); else if (/\.(tsx?|html)$/.test(f)) code.push(fs.readFileSync(p, 'utf8')) } }
walk(path.join(root, 'src')); code.push(rd('index.html'))
const all = code.join('\n')
const unused = {}
for (const f of fs.readdirSync(path.join(root, 'src/styles'))) {
  if (!f.endsWith('.css')) continue
  const css = rd('src/styles/' + f).replace(/\/\*[\s\S]*?\*\//g, '').replace(/url\([^)]*\)/g, '')
  for (const [, c] of css.matchAll(/\.([a-z][\w-]*)/g)) {
    const stem = c.split(/--|__/)[0]
    // 樣板字串組出來的 class（如 fx-gem--${kind}）用前綴判斷
    if (all.includes(c) || all.includes(stem + '--${') || all.includes(stem + '__${') || all.includes(stem + '-${')) continue
    ;(unused[f] ??= new Set()).add(c)
  }
}

/* ── 2. 用字一致性 ── */
const islands = rd('src/data/islands.ts')
const how = [...islands.matchAll(/id: "(\w+)",[\s\S]*?howToPlay: "([^"]+)"/g)].map((m) => [m[1], m[2]])
const hints = []
for (const f of fs.readdirSync(path.join(root, 'src/games/kplay/games'))) {
  const s = rd('src/games/kplay/games/' + f)
  // drawText 的 text 欄位，以及 drawHint(k, pal, '提示') 的第三個參數
  for (const m of s.matchAll(/(?:text: |drawHint\([^,]+,[^,]+, )'([^']{6,})'/g)) if (/點|拖|拉|按|放/.test(m[1])) hints.push([f, m[1]])
}
const words = {}
for (const f of ['src/pages/Result.tsx', 'src/pages/IslandHub.tsx', 'src/pages/GameSession.tsx', 'src/pages/GoGame.tsx', 'src/components/ConfirmDialog.tsx']) {
  if (!fs.existsSync(path.join(root, f))) continue
  for (const m of rd(f).matchAll(/>\s*([^<>{}\n]*(?:回|再|離開|繼續|開始)[^<>{}\n]*?)\s*</g)) {
    const w = m[1].trim()
    if (w && w.length <= 10) (words[w] ??= new Set()).add(path.basename(f))
  }
}

/* ── 3. 題庫長度 ── */
const bankDir = path.join(root, 'src/data/banks')
const longQ = []
const longC = []
const bigG1 = []
for (const d of fs.readdirSync(bankDir).filter((x) => fs.statSync(path.join(bankDir, x)).isDirectory())) {
  for (const g of ['g1', 'g2']) {
    const p = path.join(bankDir, d, g + '.json')
    if (!fs.existsSync(p)) continue
    for (const q of JSON.parse(fs.readFileSync(p, 'utf8'))) {
      const len = [...(q.prompt ?? '').replace(/\n/g, '')].length
      if (len > 40) longQ.push(`${d}/${g} ${q.id} ${len} 字`)
      // 小一的數學題：題目或正確答案出現大於 100 的數（錯誤選項故意放的陷阱不算）
      if (g === 'g1' && d === 'number') {
        const ans = q.choices?.[q.answerIndex] ?? ''
        const nums = `${q.prompt ?? ''} ${ans}`.match(/\d+/g) ?? []
        if (nums.some((n) => Number(n) > 100)) bigG1.push(`${d}/${g} ${q.id}：${q.prompt}（答案 ${ans}）`)
      }
      for (const c of [...(q.choices ?? []), ...(q.items ?? [])]) if ([...c].length > 10) longC.push(`${d}/${g} ${q.id}「${c}」${[...c].length} 字`)
    }
  }
}

/* ── 輸出 ── */
const by = (c) => out.filter((o) => o.cat === c)
console.log('# 靜態檢查（待確認）\n')
for (const c of ['色票', '形狀', '陰影']) {
  console.log(`## ${c}：${by(c).length} 處`)
  by(c).slice(0, 30).forEach((o) => console.log(`- ${o.where} ${o.msg}`))
  if (by(c).length > 30) console.log(`- …另 ${by(c).length - 30} 處`)
  console.log()
}
const nUnused = Object.values(unused).reduce((n, x) => n + x.size, 0)
console.log(`## 沒在用的樣式：${nUnused} 個 class（上面標出的色票、形狀問題若都在這裡，刪掉即可）`)
for (const [f, set] of Object.entries(unused)) console.log(`- ${f}（${set.size}）：${[...set].slice(0, 25).join(' ')}${set.size > 25 ? ' …' : ''}`)
console.log()
console.log('## 玩法說明（介紹頁） vs 舞台提示：請對照說法是否一致')
how.forEach(([id, t]) => console.log(`- ${id}：${t}`))
console.log('舞台提示：')
hints.forEach(([f, t]) => console.log(`- ${f}：${t}`))
console.log('\n## 按鈕／動作用字（同一件事是否有不同說法）')
Object.entries(words).forEach(([w, fs_]) => console.log(`- 「${w}」：${[...fs_].join('、')}`))
console.log(`\n## 題目超過 40 字：${longQ.length} 題（手機橫拿時題目列會變高）`)
longQ.forEach((x) => console.log('- ' + x))
console.log(`\n## 選項超過 10 字：${longC.length} 個（遊戲字卡可能折行）`)
longC.slice(0, 40).forEach((x) => console.log('- ' + x))
if (longC.length > 40) console.log(`- …另 ${longC.length - 40} 個`)
console.log(`\n## 小一數學題超過 100：${bigG1.length} 題（題目或正確答案；錯誤選項不算）`)
bigG1.forEach((x) => console.log('- ' + x))
