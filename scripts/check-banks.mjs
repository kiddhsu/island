// 題庫檢查：build 前會自動跑（npm run build），也可以單獨跑：npm run check:banks
// 錯誤（會擋下 build）：
//   選項重複、answerIndex 超出範圍、選項超過 12 個字、常見簡體字、
//   排順序題的答案不是題目卡片的排列、配對題重複、
//   加減島自動驗算（加法、減法、算錢、位值：從題目抓數字自己算，跟正確答案和解說比對；
//   減到 0 或負數；小一超過 100、小二超過 1000）、時鐘島指針和正確答案對不上
// 提醒（不擋 build）：沒有解說、解說只重複答案、遊戲不會出的題型
// 加上 --all 會列出全部提醒
import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'data', 'banks')
const MAX_CHOICE = 12
// 台灣正體不會用、但常被混進來的簡體字
const SIMPLIFIED = /[们这说时吗对东车书门问长见电马开过转乱给让还没话请谁读写学习认识发头脸买卖钱饭鸡鸟鱼猫园树叶边远进运动场个为从会么样师听记设计课题选择错误观视风气热灯红绿黄蓝颜块级应该将关乐兴举丢两亲价众优伞伤儿养写军农决冻净减击则刚创别剧办务劳华单卫厅历压厕县参双变号吓员响团围图圆圣坏坚声处备复够夺奋奖妇妈宁宝实宽对寻导将尔层岁岛币帅带帮庆库废弃张弯弹强归当录忆忧怀态总恶恼惊惯愿戏战扑执扩扫扬扰护报担拥择挂挡挤挥捡换据摆摇敌数断无旧显晒晓暂术机杀杂权条极构枪柜标样桥梦检楼欢残毁毕汇汉汤沟泪泼洁洒浅测济浓涨温湾湿满滚灭灵灾烂烟烦烧热爱爷牵状独猪献环现画疗疯盐监盖盘矿码砖确碍礼祸离种积称稳穷笔笼简类粮紧约纪纸线练组细织终经结绕络绝统继续维缓编缩网罗罚职联肠肤肿胀胆胜脑脏脚脱艺节苏苹药莲获营虑虽虾蚁蚂补装觉规触订认讨训议许论访证评识诉词试诗详语误读谈谢贝负财责败货质购贴贵费贺资赏赔赛赢赶轨轮软轻较辆输达迁违连迟适递遗邮针钟钢钥铁铃铅银链锁锅错镜闪闭闯闲间闹队阳阴阵阶际陆险随难雾韩页顶项顺须顾预领频飞饥饮饱饼饿馆驾验骑骗鸭鹅麦齐齿龄龙龟签]/

const errors = []
const warns = { noExplain: [], echo: [], short: [], unused: [], sameAsG1: [] }
const nums = (t) => (String(t ?? '').match(/\d+/g) ?? []).map(Number)
const norm = (t) => String(t ?? '').replace(/\+/g, '＋').replace(/-/g, '－').replace(/=/g, '＝').replace(/\s/g, '')

/** 加減島：從題目自己算一次，回傳錯誤訊息（沒錯回傳空陣列） */
function checkNumber(q, grade) {
  const out = []
  const kind = (q.id.match(/^number-\d-([a-z]+)-/) ?? [])[1]
  const ans = q.choices?.[q.answerIndex]
  const limit = grade === 1 ? 100 : 1000
  const ns = nums(q.prompt)
  let expect = null
  if (kind === 'add' || kind === 'sub' || kind === 'money') {
    if (ns.length !== 2) return [`題目要有兩個數字，現在抓到 ${ns.length} 個`]
    const [a, b] = ns
    expect = kind === 'sub' ? a - b : a + b
    if (kind === 'sub' && expect <= 0) out.push(`減到 ${expect}（${a}－${b}），情境不自然`)
    const op = kind === 'sub' ? '－' : '＋'
    if (q.explain && !norm(q.explain).includes(`${a}${op}${b}＝${expect}`)) out.push(`解說應該寫出「${a}${op}${b}＝${expect}」，現在是「${q.explain}」`)
  } else if (kind === 'place') {
    // 題目第一個數是金額；題目裡寫出的「X 張百元、X 個十元、X 個一元」要和金額相符，「幾」問的那一位就是答案
    const n = ns[0]
    const digit = { 百: Math.floor(n / 100), 十: Math.floor(n / 10) % 10, 一: n % 10 }
    if (/全部換成幾個十元/.test(q.prompt)) {
      expect = Math.floor(n / 10)
      if (n % 10) out.push(`${n} 元不能全部換成十元`)
    } else {
      for (const [, v, unit] of q.prompt.matchAll(/(\d+|幾)\s*(?:張|個)(百|十|一)元/g)) {
        if (v === '幾') expect = unit === '十' && grade === 1 ? Math.floor(n / 10) : digit[unit]
        else if (Number(v) !== digit[unit]) out.push(`${n} 的${unit}位是 ${digit[unit]}，題目寫 ${v}`)
      }
      if (expect === null) out.push('題目要用「幾張百元、幾個十元、幾個一元」問其中一位')
    }
    const parts = q.explain?.match(/(\d+)\s*個百[^\d]*(\d+)\s*個十[^\d]*(\d+)\s*個一/) ?? q.explain?.match(/()(\d+)\s*個十[^\d]*(\d+)\s*個一/)
    if (parts && Number(parts[1] || 0) * 100 + Number(parts[2]) * 10 + Number(parts[3]) !== n) out.push(`解說的拆法加起來不是 ${n}：「${q.explain}」`)
  } else return out
  if (Number(ans) !== expect) out.push(`正確答案應該是 ${expect}，現在標的是 ${ans}`)
  const big = [...ns, Number(ans)].filter((v) => v > limit)
  if (big.length) out.push(`小${grade === 1 ? '一' : '二'}題目超過 ${limit}：${big.join('、')}`)
  return out
}

/** 時鐘島：「時針指 H、分針指 M」對應的正確說法 */
function checkClock(q) {
  const m = q.prompt.match(/時針指\s*(\d+)\s*[、,，]\s*分針指\s*(\d+)/)
  if (!m) return ['題目要寫成「時針指 X、分針指 Y」，遊戲才畫得出鐘面']
  const h = ((Number(m[1]) - 1 + 12) % 12) + 1
  const min = (Number(m[2]) % 12) * 5
  const label = min === 0 ? `${h} 點整` : `${h} 點 ${min} 分`
  const ans = q.choices?.[q.answerIndex]
  // 半點也可以寫「H 點半」（小一課本的說法）
  if (ans === label || (min === 30 && ans === `${h} 點半`)) return []
  return [`時針指 ${m[1]}、分針指 ${m[2]} 應該是「${label}」，現在標的是「${ans}」`]
}

for (const island of readdirSync(root)) {
  const dir = join(root, island)
  if (!statSync(dir).isDirectory()) continue
  const g1Prompts = existsSync(join(dir, 'g1.json')) ? new Set(JSON.parse(readFileSync(join(dir, 'g1.json'), 'utf8')).map((q) => q.prompt)) : new Set()
  for (const file of readdirSync(dir).filter((f) => f.endsWith('.json'))) {
    const qs = JSON.parse(readFileSync(join(dir, file), 'utf8'))
    if (file === 'g2.json') for (const q of qs) if (g1Prompts.has(q.prompt)) warns.sameAsG1.push(`${island}/g2.json ${q.id}：${q.prompt}`)
    for (const q of qs) {
      const where = `${island}/${file} ${q.id}`
      const choices = q.choices ?? []
      if (choices.some((c) => /^-\d/.test(c))) errors.push(`${where}：選項有負數，小一、小二還沒學`)
      if (choices.length) {
        if (new Set(choices).size !== choices.length) errors.push(`${where}：選項重複 ${choices.join(' / ')}`)
        if (!(q.answerIndex >= 0 && q.answerIndex < choices.length)) errors.push(`${where}：answerIndex 超出範圍`)
      }
      for (const c of [...choices, ...(q.items ?? [])]) {
        if ([...c].length > MAX_CHOICE) errors.push(`${where}：選項超過 ${MAX_CHOICE} 個字「${c}」`)
      }
      const m = JSON.stringify(q).match(SIMPLIFIED)
      if (m) errors.push(`${where}：疑似簡體字「${m[0]}」`)

      const grade = file.startsWith('g1') ? 1 : 2
      if (q.engine === 'order') {
        const a = [...(q.items ?? [])].sort().join('|')
        const b = [...(q.correctOrder ?? [])].sort().join('|')
        if (a !== b) errors.push(`${where}：排順序的答案和題目卡片不一樣`)
        if (new Set(q.items).size !== (q.items ?? []).length) errors.push(`${where}：排順序的卡片重複`)
      }
      if (q.engine === 'match') errors.push(`${where}：遊戲不會出配對題，請改成選擇題或情境題`)
      if (island === 'number') for (const e of checkNumber(q, grade)) errors.push(`${where}：${e}`)
      if (island === 'measure') for (const e of checkClock(q)) errors.push(`${where}：${e}`)

      // 提醒：遊戲只出選擇題、情境題，健康島另外出排順序題
      const played = q.engine === 'choice' || q.engine === 'scenario' || (q.engine === 'order' && island === 'health')
      if (!played) warns.unused.push(`${where}（${q.engine}）`)
      // 時鐘島的解說由遊戲依時間自動產生；排順序題答錯時直接列出正確順序
      else if (island !== 'measure' && q.engine !== 'order') {
        const ans = choices[q.answerIndex] ?? ''
        const ex = String(q.explain ?? '').trim()
        if (!ex) warns.noExplain.push(`${where}：${q.prompt.replace(/\n+/g, ' ')}`)
        else if (/^正確(答案)?是「[^」]*」。?$/.test(ex) || ex.replace(/[。！]/g, '') === ans) warns.echo.push(`${where}：「${ex}」`)
        // 生活、社會類的島要說出為什麼；加減（列式）、注音（拼法）、閱讀（引用原句）本來就短
        else if (!['number', 'zhuyin', 'reading'].includes(island) && [...ex.replace(/[。！]/g, '')].length <= 10) warns.short.push(`${where}：「${ex}」`)
      }
    }
  }
}

const all = process.argv.includes('--all')
const show = (title, list) => {
  if (!list.length) return
  console.log(`提醒：${title}（${list.length} 題）`)
  for (const x of all ? list : list.slice(0, 5)) console.log('  ' + x)
  if (!all && list.length > 5) console.log(`  …另 ${list.length - 5} 題（加 --all 看全部）`)
}
show('沒有解說', warns.noExplain)
show('解說只重複答案', warns.echo)
show('解說太短，可能只是口號', warns.short)
show('遊戲不會出的題型', warns.unused)
show('小二和小一題目相同（時鐘島的半點、整點題選項寫法不同，可以留）', warns.sameAsG1)

if (errors.length) {
  console.error(`題庫檢查沒過（${errors.length} 項）：\n` + errors.join('\n'))
  process.exit(1)
}
console.log('題庫檢查通過')
