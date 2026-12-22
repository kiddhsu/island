---
name: island-minigame
description: 設計或修改 Island Quest 學習島的小遊戲（KAPLAY 引擎）時使用。涵蓋一年級孩子的遊戲節奏、題目怎麼變成遊戲物件、觸控操作、柔霧幾何畫法、與 GameSession 的接法。新增島、換玩法、調整難度或手感前先讀。
---

# Island Quest 小遊戲規則

學習島的每座島都是一個「真的小遊戲」：孩子要靠操作（移動、瞄準、抓時機）完成題目，不是點選項按鈕。
介面（地圖、島頁、上方資訊列、題目列、結算頁）是 React，**遊戲本體才是 KAPLAY 畫布**。

## 架構

```text
GameSession.tsx（React：抽題、心、分數、連擊、結算，介面不動）
  └─ KPlayStage.tsx（題目列＋倒數＋畫布外框）
       └─ KAPLAY 畫布 480×360（letterbox 縮放，填滿 .play-stage 的 4:3）
            └─ games/<玩法>.ts：create(ctx) → { setQuestion(q, n) }
```

- 整輪只建一次 KAPLAY，換題呼叫 `setQuestion`，**畫面不重開**，遊戲是連續的。
- 遊戲只回報 `ctx.report(ok)`；心、分數、換題、結算一律由 GameSession 決定。
- 一題只回報一次：回報後鎖住，直到下一個 `setQuestion`。
- 離開頁面時一定要 `k.quit()`，不然計時器和事件會留在背景。

## 題目變成遊戲物件

| 題型 | 做法 |
| --- | --- |
| 選擇題（choice／scenario） | 正確答案和 2～3 個干擾項變成「目標物」：門、掉落物、地鼠、船、卡片、氣球 |
| 排序題（order） | 項目依序出現或在輸送帶上循環，孩子照順序抓；抓錯就算這題錯 |
| 配對題（match） | 目前的小遊戲不用，抽題時過濾掉 |

- 題目文字放在畫布上方的 React 題目列，畫布裡只放「答案」。
- 目標物上的字：一般 22～28px，長句（10 字以上）18px 並換行，卡片寬度要放得下兩行。
- 正確答案錯過（跑過、掉出畫面、飛走）也算答錯，這樣才有時間壓力。

## 一年級的節奏

- 一題給 5～10 秒的反應時間；第一題最慢，之後每題加快約 6～8%，上限約 1.6 倍。
- 錯了不罰停：扣一顆心、搖一下、馬上接下一題。
- 回饋一定同時有「看得到」和「聽得到」：答對綠色碎片＋`correct` 音效，答錯畫面輕搖＋`wrong` 音效（柔和，不嚇人）。
- 每個遊戲都要有一點「不答題也好玩」的東西：撿寶石、地鼠表情、船的晃動、氣球飄。
- 閱讀類（長題目）要放慢：目標物出現前留時間讀題。

## 觸控

- 所有操作都要能用一根手指完成：點、拖、滑。
- 點擊判定區比畫出來的物件大 10～16px，孩子點歪也算。
- 拖曳用 `onMouseMove`／`isMouseDown`（KAPLAY 預設把觸控轉成滑鼠），畫布外框加 `touch-action: none` 避免頁面跟著捲。

## 柔霧幾何畫法（必守，詳見 `.claude/rules/monument-valley-ui.md`）

- 顏色只用島的 `--accent`／`--soft`／`--deep` 和 `tokens.css` 的 `--mv-*`，由 `palette.ts` 從 CSS 讀出來。
- 物件畫成有厚度的切角量體：頂面 soft、左面 accent、右面 deep（`shared.ts` 的 `drawSlab`、`drawCutBox`）。
- 不用圖片、不用像素風、不用大圓角和光暈；特效是小方塊碎片。
- 字型用頁面已載入的 `Noto Sans TC`，開局前先 `document.fonts.load` 需要的字，避免字型還沒到就被快取成後備字。

## 新增或修改一個玩法的步驟

1. 在 `src/games/kplay/games/` 新增 `<玩法>.ts`，匯出 `create(ctx)`。
2. 在 `KPlayStage.tsx` 的 `GAMES` 註冊，在 `types.ts` 的 `PlayMode` 加上名稱。
3. 在 `islands.ts` 設定島的 `playMode` 和 `howToPlay`（一句話講清楚怎麼操作）。
4. 若需要特別的抽題規則（例如排序題比例），改 `GameSession.tsx` 的抽題。
5. 實機檢查：手機寬度、第一題和第八題的速度、答對／答錯／錯過三種結果都要看過。
