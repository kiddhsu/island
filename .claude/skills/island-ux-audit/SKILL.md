---
name: island-ux-audit
description: Island Quest 學習島的 UX 巡檢：在手機、平板直拿橫拿與電腦五種尺寸實際操作整個網站，量溢出、觸控大小、字級、對比、遊戲物件重疊，走完回合、魔王關、圍棋、斷網流程，截圖後整理成三類報告。使用者說「跑一次 UX 巡檢」「實測專案有沒有不順手或不合邏輯」「檢查 UI/UX 能不能優化」時使用。
---

# 學習島 UX 巡檢

目的：每次巡檢的範圍都一樣，不靠抽樣，不漏掉以前查過的地方。
這是**找問題**的流程。要不要改、怎麼改，照下方「報告」的分類交給使用者決定。

腳本都在 `scripts/`，放在專案裡但不進 App、不影響 build 和部署。
Playwright、axe-core 裝在暫存區，**不要**裝進專案的 package.json。

## 0. 準備（每個工作階段一次）

```bash
T="<scratchpad>/ux-tools"; mkdir -p "$T" && cd "$T"
test -d node_modules/axe-core || (npm init -y >/dev/null && npm i playwright-core axe-core --no-audit --no-fund)
```

- 瀏覽器用 Edge：`C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe`（其他電腦用 `EDGE` 環境變數指定）。
- 輸出資料夾 `O="<scratchpad>/ux-out-<日期>"`，每次巡檢用新的。
- 所有腳本都用 `drive.mjs` 執行：`node drive.mjs <步驟檔> <尺寸名>`。

| 環境變數 | 用途 |
|---|---|
| `UX_TOOLS` | 上面的 ux-tools 資料夾（必填） |
| `UX_OUT` | 輸出資料夾，截圖在 `shots/`，發現寫進 `findings.jsonl`（必填） |
| `UX_PROFILE` | 瀏覽器資料夾。**每種尺寸用全新的**，才會從「第一次進站」開始 |
| `VW` `VH` | 視窗大小 |
| `BASE` | 預設 `http://localhost:5181/island` |
| `ISLS` | rounds.mjs 要跑的島，逗號分隔 |
| `UX_GRADE` | rounds.mjs 設 2 就改玩小二題庫（預設小一）。小一、小二題目不同，兩個年級都要各跑一次 |
| `UX_OFFLINE` | 斷網檢查時設 1，外部網域的載入失敗不算錯 |

## 1. 靜態檢查（不用開瀏覽器）

在 repo 根目錄執行：

```bash
node .claude/skills/island-ux-audit/scripts/static-checks.mjs
```

輸出都是「待確認」，要自己判斷：
- **色票、圓角、glow**：對照 `.claude/rules/monument-valley-ui.md`。深色按鈕上的淺色字用 `--mv-paper`，不要寫 `#fff`。
- **介紹頁玩法說明 vs 舞台提示**：同一個操作要用同一種說法。
- **按鈕用字**：同一個動作在不同頁面是否用不同的字。
- **小一數學題超過 100**：小一題目或正確答案不該超過 100；錯誤選項裡故意放的「加錯」陷阱（例如 68－61 的選項 129）不算。
- **長題目、長選項**：再到截圖確認有沒有折行、被切掉。

## 2. 瀏覽器巡檢（五種尺寸）

測試掛鉤 `window.__kplay` 只在開發模式有，所以一定要用**開發伺服器**：

```bash
cd island && (npx vite --port 5181 --strictPort > /dev/null 2>&1 &)
```

**依序**跑下面五種尺寸，不要平行（同時開多個瀏覽器，計時和動畫會不準）：

| 尺寸名 | VW×VH |
|---|---|
| phone-p | 390×844 |
| phone-l | 844×390 |
| tab-p | 820×1180 |
| tab-l | 1180×820 |
| desk | 1366×900 |

```bash
cd .claude/skills/island-ux-audit/scripts
UX_TOOLS="$T" UX_OUT="$O" UX_PROFILE="$T/prof-phone-p" VW=390 VH=844 node drive.mjs sweep.mjs phone-p
```

`sweep.mjs` 每種尺寸會走一遍（約 46 張截圖、5～8 分鐘）：
1. 第一次進站 → 選人頁（axe）→ 編輯探險家對話框 → 改年級確認框
2. 地圖（axe、標籤互相重疊）→ 島嶼清單 → 地圖詳細卡
3. 11 座島的介紹頁，檢查「開始」按鈕在第一屏
4. 10 座答題島的作答畫面、遊戲物件重疊取樣、故意答錯看答錯卡；第一次順便看離開確認框
5. 心用完的結算頁（axe）、全對的結算頁
6. 魔王關：解鎖後的介紹頁 → 作答 → 結算
7. 圍棋兩人對下 → 雙方停一手 → 結果 → 看看棋盤

自動量測（lib.mjs）：左右溢出、按鈕小於 44px（橫拿 40px）、字小於 12px、文字被截斷、主要按鈕在不在第一屏、axe 的對比和無障礙規則、地圖標籤互相重疊、頁面錯誤與載入失敗。

## 3. 完整回合（判定是否正確）

```bash
UX_TOOLS="$T" UX_OUT="$O" UX_PROFILE="$T/prof-rounds-p" VW=390 VH=844 node drive.mjs rounds.mjs rounds-p
ISLS=number,mood,zhuyin UX_TOOLS="$T" UX_OUT="$O" UX_PROFILE="$T/prof-rounds-l" VW=844 VH=390 node drive.mjs rounds.mjs rounds-l
```

每座島照「對、錯、不作答、對…」玩一輪，檢查答錯卡顯示正確答案，結算是答對 6 / 8、錯題 2 題。直拿跑全部 10 座，橫拿至少挑 3 座。

## 4. 斷網

要 build 後的預覽伺服器（開發伺服器沒有 service worker）：

```bash
cd island && npm run build && (npx vite preview --port 5182 --strictPort > /dev/null 2>&1 &)
UX_OFFLINE=1 BASE=http://localhost:5182/island UX_TOOLS="$T" UX_OUT="$O" UX_PROFILE="$T/prof-off" VW=390 VH=844 node drive.mjs offline.mjs offline
```

預覽伺服器不會把 `/island` 轉成 `/island/`，GitHub Pages 會。看到 `HTTP 404: …/island` 是腳本網址的問題，不是 App 的錯。

## 5. 看截圖（不能省）

自動量測抓不到「好不好用」。每一類畫面至少看一張，`findings.jsonl` 有標出來的一定要看。看的時候問：

- **柔霧幾何**：拿掉島名還認得出風格嗎？主物件是量體還是扁按鈕？有沒有新顏色、圓角、glow？
- **一年級孩子**：題目字夠大嗎？操作提示看得到、看得懂嗎？有沒有要靠文字解釋的隱藏規則？
- **擁擠和遮擋**：字卡、氣球、按鈕有沒有疊在一起或被切掉？橫拿時主要按鈕要捲動才看得到嗎？
- **前後一致**：說明、提示、按鈕的說法一樣嗎？結果和狀態列對得上嗎？
- **流程**：返回鍵、離開、再玩一次、換人之後回到合理的地方嗎？

## 6. 收尾

1. 截圖複製到 `C:\Users\kidd.hsu\Pictures\<YYYY-MM-DD>-學習島UX巡檢\`，報告裡提到的截圖要重新命名成看得懂的中文檔名。
2. 用 PID 停掉自己啟動的 5181、5182 伺服器（PowerShell：`Get-CimInstance Win32_Process -Filter "Name='node.exe'" | Where-Object { $_.CommandLine -like '*vite*5181*' }`）。

## 報告

用繁體中文寫給使用者，每項都說明在哪個尺寸、哪個畫面看到，並附截圖檔名。分三類：

| 類別 | 內容 | 處理方式 |
|---|---|---|
| **明確的錯** | 判定錯、文字和實際行為不符、被切掉、溢出、頁面錯誤 | 使用者授權的話可以直接修 |
| **不符標準** | 對比不足、觸控太小、字太小、違反柔霧幾何規則 | 同上 |
| **取捨建議** | 版面、按鈕主次、玩法節奏、用字風格 | 列出選項和建議，讓使用者選 |

最後附「檢查過、沒有問題的地方」，讓使用者知道這次的範圍。

## 已知限制

- 聲音、真的手指觸控、iPad Safari、孩子實際的感受，這套流程碰不到，要請使用者在平板上試。
- 遊戲畫布裡的字，axe 檢查不到對比，要看截圖。
- 隨機出題：少見的情況（最長題目、圍棋平手以外的結局）不一定每次都遇到，看到可疑時另外寫小腳本重現。

## 定期自動跑（選用）

- 本機密集巡檢：`/loop` 搭配「跑一次 UX 巡檢，只報告新的問題」。
- 雲端每週一次：`/schedule`。雲端拿不到這台電腦的 Edge 和圖片資料夾，要改用 Playwright 內建的 Chromium，截圖附在報告或 PR 裡。
