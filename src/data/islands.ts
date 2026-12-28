import type { IslandId, PlayMode } from "../types";

export type IslandMeta = {
  id: IslandId;
  name: string;
  short: string;
  blurb: string;
  howToPlay: string;
  /** 3D 地圖極座標：角度（度）、半徑 */
  angle: number;
  radius: number;
  /** 頂面／亮面 */
  accent: string;
  /** 左側面 */
  soft: string;
  /** 右側面／暗面 */
  deep: string;
  /** 答題玩法（圍棋島沒有） */
  playMode?: PlayMode;
  /** 圍棋島：不出題，改成下吃子圍棋 */
  kind?: "go";
  /** 慢速：目標物出現前多留時間讀題（閱讀島） */
  slow?: boolean;
};

export const ISLANDS: IslandMeta[] = [
  {
    id: "zhuyin",
    name: "注音島",
    short: "拼讀聲調",
    blurb: "接住正確注音！",
    howToPlay: "左右拖動籃子，只接住正確的答案；漏接或接錯都算錯。",
    angle: 210,
    radius: 4.2,
    accent: "#9bb8e8",
    soft: "#c5d6f0",
    deep: "#4a628a",
    playMode: "catch",
  },
  {
    id: "chars",
    name: "識字島",
    short: "常用國字",
    blurb: "國字從石洞冒出來，看準正確的字就打下去！",
    howToPlay: "字會從石洞冒出來，看準正確的字就點下去。",
    angle: 242.7,
    radius: 4.6,
    accent: "#e8a878",
    soft: "#f2d4b8",
    deep: "#8a5230",
    playMode: "whack",
  },
  {
    id: "reading",
    name: "閱讀島",
    short: "短文大意",
    blurb: "讀完短文，在浮空石道上穿過正確答案的門。",
    howToPlay: "先讀故事，再換跑道，穿過寫著正確答案的門。",
    angle: 275.5,
    radius: 4.1,
    accent: "#7dba92",
    soft: "#c5e4d0",
    deep: "#3a6b4c",
    playMode: "runner",
    slow: true,
  },
  {
    id: "number",
    name: "加減島",
    short: "加減位值",
    blurb: "在浮空石道上奔跑，穿過寫著正確答案的門。",
    howToPlay: "點旁邊的石道（或滑一下）換跑道，穿過寫著正確答案的門。",
    angle: 308.2,
    radius: 4.5,
    accent: "#e0c46a",
    soft: "#f0e4b0",
    deep: "#8a7030",
    playMode: "runner",
  },
  {
    id: "measure",
    name: "時鐘島",
    short: "認識時間",
    blurb: "看鐘塔上的時針分針，找出載著正確時刻的小船。",
    howToPlay: "看鐘塔上的指針，點載著正確時刻的小船。",
    angle: 340.9,
    radius: 4.0,
    accent: "#6eb8b0",
    soft: "#c2e4e0",
    deep: "#2f6b66",
    playMode: "clock",
  },
  {
    id: "safety",
    name: "安全島",
    short: "交通校園",
    blurb: "在守護之路上，選出最安全的做法。",
    howToPlay: "卡片在輸送帶上滑過來，點最安全的那一張放進箱子。",
    angle: 13.6,
    radius: 4.4,
    accent: "#e07a5f",
    soft: "#f0c4b4",
    deep: "#8a3a28",
    playMode: "conveyor",
  },
  {
    id: "nature",
    name: "自然島",
    short: "四季觀察",
    blurb: "觀察四季與自然，從輸送帶挑出正確的卡片。",
    howToPlay: "卡片在輸送帶上滑過來，點正確的那一張放進箱子。",
    angle: 46.4,
    radius: 4.2,
    accent: "#6fbfa0",
    soft: "#c8e8d8",
    deep: "#2f6b52",
    playMode: "conveyor",
  },
  {
    id: "health",
    name: "健康島",
    short: "衛生習慣",
    blurb: "練習洗手、刷牙等好習慣，照步驟把卡片排好。",
    howToPlay: "點正確的卡片放進箱子；排順序題要照順序一張一張點。",
    angle: 79.1,
    radius: 3.9,
    accent: "#5eb8a8",
    soft: "#bce8e0",
    deep: "#2a6b60",
    playMode: "conveyor",
  },
  {
    id: "selfcare",
    name: "自理島",
    short: "生活自理",
    blurb: "從輸送帶挑出正確的生活習慣，放進箱子。",
    howToPlay: "卡片在輸送帶上滑過來，點正確的那一張放進箱子。",
    angle: 111.8,
    radius: 4.3,
    accent: "#c4a890",
    soft: "#e8dcc8",
    deep: "#6d5238",
    playMode: "conveyor",
  },
  {
    id: "mood",
    name: "心情島",
    short: "情緒社交",
    blurb: "用彈弓打中正確的心情氣球，練習好好表達。",
    howToPlay: "往後拉再放開，用彈弓打中正確的氣球；也可以直接點氣球。",
    angle: 144.5,
    radius: 4.0,
    accent: "#b894d4",
    soft: "#e0d0f0",
    deep: "#5a3a7a",
    playMode: "sling",
  },
  {
    id: "go",
    name: "圍棋島",
    short: "吃子圍棋",
    blurb: "在石台棋盤上下吃子圍棋，先吃到 5 顆子就贏。",
    howToPlay: "輪到你時點棋盤的交叉點放一顆黑棋；把對方的棋圍到沒有氣就能吃掉。",
    angle: 177.3,
    radius: 4.2,
    accent: "#9aa4b0",
    soft: "#d6dbe1",
    deep: "#3e4854",
    kind: "go",
  },
];

export function getIsland(id: string): IslandMeta | undefined {
  return ISLANDS.find((i) => i.id === id);
}

export function islandPosition(island: IslandMeta): [number, number, number] {
  const rad = (island.angle * Math.PI) / 180;
  return [Math.cos(rad) * island.radius, 0.35, Math.sin(rad) * island.radius];
}
