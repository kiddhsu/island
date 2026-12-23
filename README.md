# Island Quest 學習島

國小一、二年級寓教於樂平台：**3D 小島地圖**＋**十座島的 KAPLAY 小遊戲**（石台快跑、接接樂、打地鼠、鐘塔小船、分類輸送帶、心情彈弓）。題目變成遊戲裡的門、掉落物、字卡、小船、卡片和氣球，要靠操作和反應答題，不是點選項按鈕；不做手寫／語音評分。

## 本機開發

```bash
npm install
cp .env.example .env.local   # 填入 Firebase（可選；不填也能玩，進度只存本機）
npm run dev
```

開發伺服器預設路徑需搭配 `base: /island/`。若要以根路徑本機預覽，可暫時改 `vite.config.ts` 的 `base` 與 `main.tsx` 的 `basename`。

## Firebase

1. 啟用 Authentication → Google
2. 建立 Firestore，部署本倉庫的 [`firestore.rules`](firestore.rules)（含 `island/{uid}/...`）
3. Authorized domains 加入 `localhost` 與 `kiddhsu.github.io`
4. 將 6 個 `VITE_FIREBASE_*` 寫入 `.env.local`，並在 GitHub repo Secrets 設定同名變數供 Pages 建置

進度路徑：`island/{uid}/profiles/{profileId}`、`island/{uid}/progress/{profileId}`（與一年級練習、好奇小勇者分開）。

星星與完成次數依年級分開記（key 為 `g1:island:<島>`、`g1:<島>`）：升上小二後每座島從 ☆☆☆ 重新開始，切回小一還看得到原本的成績。舊版不分年級的資料，第一次讀到時會歸到探險家當時的年級；改年級前也會先用原本的年級轉好。

## 部署

推送到 `main` 後由 GitHub Actions 部署至 GitHub Pages：

https://kiddhsu.github.io/island/

請在 GitHub repo → Settings → Pages → Source 選 **GitHub Actions**。

## 音效

介面與答題回饋音來自 [卡斯伯免費音效庫](https://www.casper.tw/sound-effects/zh-tw/)，可自由使用（[授權說明](https://www.casper.tw/sound-effects/zh-tw/license)）。

| 檔案                        | 用途         | 來源名稱        |
| --------------------------- | ------------ | --------------- |
| `public/sounds/tap.mp3`     | 按鈕輕點     | Click Crisp     |
| `public/sounds/correct.mp3` | 答對         | Confirm Bright  |
| `public/sounds/wrong.mp3`   | 答錯（柔和） | Error Blip Low  |
| `public/sounds/success.mp3` | 回合結束     | Confirm Sparkle |
| `public/sounds/enter.mp3`   | 進島／開始   | Dialog Pop      |

音量請用裝置自行調整。

## 答題特效（tsParticles＋幾何光暈）

關卡與結果頁用 `@tsparticles/slim` 做低飽和石材色方塊粒子，連擊／結算改 CSS 菱形光暈（等軸測幾何、柔霧色調）；地圖頁不載入。系統開啟「減少動態效果」時只保留 CSS 回饋。

**小遊戲**（6 種，用 [KAPLAY](https://github.com/kaplayjs/kaplay) 畫；直拿手機是撐滿畫面的直式版面，橫拿、平板、電腦是 4:3，橫拿手機的頂欄會壓成一行；題庫分一、二年級，每回合抽 8 題，越後面越快）：

| **島** | **主題** | **玩法** | **一年級** | **二年級** |
| ------ | -------- | -------- | ---------: | ---------: |
| 注音島 | 拼讀聲調；左右拖石籃，只接正確的注音（每題要碰過畫面才接得到，沒碰時石籃變淡、答案會穿過去） | 接接樂 | 64 | 72 |
| 識字島 | 常用國字；字從石洞冒出來，時間內打中正確的字 | 打地鼠 | 51 | 51 |
| 閱讀島 | 短文大意；先讀故事，再換跑道穿過正確的門（慢速） | 石台快跑 | 25 | 28 |
| 加減島 | 加減、位值（含併入的錢幣／形狀／長度）；換跑道穿過正確答案的門 | 石台快跑 | 73 | 57 |
| 時鐘島 | 認識時間；看鐘塔指針，點載著正確時刻的小船 | 鐘塔小船 | 24 | 48 |
| 安全島 | 交通／校園／生活安全；點輸送帶上最安全的做法 | 分類輸送帶 | 20 | 20 |
| 自然島 | 四季與自然觀察；點輸送帶上正確的卡片 | 分類輸送帶 | 31 | 31 |
| 健康島 | 衛生習慣；選擇題點正確卡片，排順序題照步驟一張張點（每一步有時間條，點對就補滿） | 分類輸送帶 | 30 | 30 |
| 自理島 | 生活自理；點輸送帶上正確的習慣 | 分類輸送帶 | 20 | 20 |
| 心情島 | 情緒社交；拉彈弓（或直接點）打中正確的氣球 | 心情彈弓 | 20 | 20 |

題庫合計：**一年級 358**、**二年級 377**（時鐘島僅時間題；錢幣等已併入加減島）。配對題（注音島 5 題、識字島與自然島各 1 題）目前沒有對應的小遊戲，出題時會略過。

**答錯時**：舞台上會蓋一張「正確答案是…」卡，有解說（題庫的 `explain`）就一起顯示，時鐘題改顯示指針位置；約 2.6 秒後出下一題，點一下卡片可以提早繼續。時鐘島作答時題目只寫「看看鐘塔，現在幾點？」，不再寫出指針位置；排順序題的題目後面會加「（照順序點）」。顯示用的文字集中在 `src/lib/questionText.ts`。

**結算頁**列出這回合錯的題目和正確答案；心用完提早結束時，標題改成「心用完了」並寫出實際答了幾題。錯題在下一回合一定優先出，答對才從錯題清單移除。

**確認框**（`src/components/ConfirmDialog.tsx`）：刪除探險家、改年級、遊戲中途離開（已經答過題時，按「離開」或手機的「返回」鍵）都會先問一次；遊戲中的確認框打開時，小遊戲會暫停。攔「返回」鍵用 React Router 的 `useBlocker`，所以入口改用 `createBrowserRouter`（路由仍寫在 `App.tsx` 的 `<Routes>`）。

**正確答案卡**出現後的前 0.8 秒點不掉（孩子手停不下來，不然一閃就被點掉），「點一下繼續」也等那時才出現。

**念題目**：題目列右邊的 🔊 用瀏覽器內建的中文語音念題目（`src/lib/speak.ts`，台灣語音優先）。裝置沒有中文語音、或離線時只剩線上語音，按鈕會自動隱藏。

**音效開關**：作答頁頂欄的 ♪，關掉時畫一條斜線；設定記在這台裝置（`localStorage` 的 `island-sfx-muted`）。

**結算頁**破紀錄時顯示「新紀錄！」，沒破紀錄時顯示這座島目前年級的最佳星數。暱稱最多 8 個字。

小遊戲程式在 `src/games/kplay/`：`KPlayStage.tsx` 負責建立畫布、回報答對答錯，`games/*.ts` 是各玩法，`shared.ts` 放柔霧幾何的畫法與共用工具。新增玩法的規則寫在 `.claude/skills/island-minigame/SKILL.md`。
