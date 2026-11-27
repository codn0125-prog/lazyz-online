/* 픽셀 아트 렌더러 (Canvas 2D). 모든 좌표는 월드 px. */

import { BADGE_LABEL, type Dir, type StatusBadge, type ThemeKey } from "./types";
import {
  ARMCHAIR,
  BOARD,
  BOOKSHELF,
  COLS,
  DESKS,
  DOOR,
  PARTITION_GAP,
  PARTITION_X,
  PLANTS,
  PODIUM,
  ROWS,
  RUG,
  SOFA_A,
  SOFA_B,
  STAGE,
  TEA_BAR,
  TEA_TABLE,
  TILE,
  WORLD_H,
  WORLD_W,
  type Rect,
} from "./world";

export interface Palette {
  name: string;
  floorA: string;
  floorB: string;
  floorLine: string;
  wall: string;
  wallTop: string;
  wallTrim: string;
  windowSky: string;
  windowDeco: string;
  desk: string;
  deskEdge: string;
  deskLeg: string;
  chair: string;
  stage: string;
  stageEdge: string;
  rug: string;
  rugBorder: string;
  sofa: string;
  sofaDark: string;
  wood: string;
  woodDark: string;
  leaf: string;
  leafDark: string;
  pot: string;
  text: string;
  textSub: string;
  tagBg: string;
  ambient: string | null;
  lamp: boolean;
}

export const THEMES: Record<ThemeKey, Palette> = {
  forest: {
    name: "🌿 숲속 산사",
    floorA: "#E9D7B3",
    floorB: "#E3CFA8",
    floorLine: "rgba(140,105,60,0.18)",
    wall: "#7A5A3C",
    wallTop: "#5E4329",
    wallTrim: "#A27B52",
    windowSky: "#BFE3C8",
    windowDeco: "#4E8A5A",
    desk: "#C9A06B",
    deskEdge: "#9C7448",
    deskLeg: "#7D5A36",
    chair: "#8A6A4A",
    stage: "#C79A62",
    stageEdge: "#9A7244",
    rug: "#9DBF8E",
    rugBorder: "#7EA46E",
    sofa: "#6E9B78",
    sofaDark: "#557C5E",
    wood: "#A47B4F",
    woodDark: "#7D5A36",
    leaf: "#5E9E5A",
    leafDark: "#3F7A40",
    pot: "#B86A45",
    text: "#2A211A",
    textSub: "#6B5642",
    tagBg: "rgba(255,253,248,0.94)",
    ambient: null,
    lamp: false,
  },
  night: {
    name: "📚 심야 독서실",
    floorA: "#2E3553",
    floorB: "#2A3150",
    floorLine: "rgba(255,255,255,0.05)",
    wall: "#1B2036",
    wallTop: "#12162A",
    wallTrim: "#3A4268",
    windowSky: "#0E1430",
    windowDeco: "#F6E7A0",
    desk: "#6E5638",
    deskEdge: "#4F3D27",
    deskLeg: "#3B2D1C",
    chair: "#3F3A5C",
    stage: "#4A3F6B",
    stageEdge: "#352C50",
    rug: "#4B3F72",
    rugBorder: "#3A315A",
    sofa: "#5B4B8A",
    sofaDark: "#45386C",
    wood: "#5A4630",
    woodDark: "#3E2F1F",
    leaf: "#3F7A5A",
    leafDark: "#2C5A42",
    pot: "#7A4A3A",
    text: "#FFF6E7",
    textSub: "#C9C2E0",
    tagBg: "rgba(24,28,48,0.92)",
    ambient: "rgba(10,12,30,0.18)",
    lamp: true,
  },
};

export const AVATAR_COLORS = [
  { name: "시골쥐 하늘", body: "#A6D8F5", ear: "#F7C3CF" },
  { name: "진하늘", body: "#7DBDE8", ear: "#F7C3CF" },
  { name: "솜사탕", body: "#F3C9DA", ear: "#FFF0F4" },
  { name: "노랑 햄찌", body: "#F2D28A", ear: "#F6D8C8" },
  { name: "눈송이", body: "#F4F1EA", ear: "#F3B9C4" },
  { name: "민트", body: "#A9DEC9", ear: "#F7C3CF" },
];

function rect(ctx: CanvasRenderingContext2D, c: string, x: number, y: number, w: number, h: number) {
  ctx.fillStyle = c;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

function px(r: Rect) {
  return { x: r.x * TILE, y: r.y * TILE, w: r.w * TILE, h: r.h * TILE };
}

/* --- 정적 배경 (오프스크린 캐시) ------------------------------------------------- */

export function renderStatic(p: Palette, ctx: CanvasRenderingContext2D) {
  // 바닥
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      rect(ctx, (x + y) % 2 ? p.floorA : p.floorB, x * TILE, y * TILE, TILE, TILE);
    }
  }
  ctx.fillStyle = p.floorLine;
  for (let y = 0; y < ROWS; y++) ctx.fillRect(0, y * TILE, WORLD_W, 1);
  for (let y = 0; y < ROWS; y++) {
    const off = (y % 2) * 24;
    for (let x = off; x < WORLD_W; x += 48) ctx.fillRect(x, y * TILE, 1, TILE);
  }

  // 벽 (위/좌/우/아래)
  rect(ctx, p.wallTop, 0, 0, WORLD_W, TILE);
  rect(ctx, p.wall, 0, TILE, WORLD_W, TILE);
  rect(ctx, p.wallTrim, 0, 2 * TILE - 2, WORLD_W, 2);
  rect(ctx, p.wallTop, 0, 0, TILE, WORLD_H);
  rect(ctx, p.wallTop, WORLD_W - TILE, 0, TILE, WORLD_H);
  rect(ctx, p.wallTop, 0, WORLD_H - TILE, WORLD_W, TILE);
  // 문
  rect(ctx, p.wood, DOOR.x * TILE, WORLD_H - TILE, DOOR.w * TILE, TILE);
  rect(ctx, p.woodDark, DOOR.x * TILE + DOOR.w * 8 - 1, WORLD_H - TILE, 2, TILE);
  rect(ctx, p.wallTrim, DOOR.x * TILE + 4, WORLD_H - TILE + 6, DOOR.w * TILE - 8, 2);

  // 창문
  [9, 24, 31].forEach((wx) => {
    const x = wx * TILE + 2;
    rect(ctx, p.wallTrim, x - 2, 2, 28 + 4, 26);
    rect(ctx, p.windowSky, x, 4, 28, 22);
    if (p.lamp) {
      // 별 + 달
      rect(ctx, p.windowDeco, x + 5, 8, 1, 1);
      rect(ctx, p.windowDeco, x + 18, 6, 1, 1);
      rect(ctx, p.windowDeco, x + 22, 14, 1, 1);
      ctx.fillStyle = p.windowDeco;
      ctx.beginPath();
      ctx.arc(x + 11, 15, 4, 0, Math.PI * 2);
      ctx.fill();
      rect(ctx, p.windowSky, x + 12, 11, 4, 6);
    } else {
      // 나무
      rect(ctx, p.windowDeco, x + 3, 12, 8, 10);
      rect(ctx, p.windowDeco, x + 15, 9, 9, 13);
      rect(ctx, "#8BC49A", x + 5, 14, 3, 3);
    }
    rect(ctx, p.wallTrim, x + 13, 4, 2, 22);
  });

  // 규칙/랭킹 보드
  const b = px(BOARD);
  rect(ctx, p.woodDark, b.x - 2, b.y - 14, b.w + 4, b.h + 14);
  rect(ctx, "#2F4A3A", b.x, b.y - 12, b.w, b.h + 10);
  ctx.fillStyle = "#F7F1E0";
  ctx.font = "bold 7px 'Pretendard Variable', sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("📋 규칙 · 랭킹", b.x + b.w / 2, b.y);
  ctx.fillStyle = "rgba(247,241,224,0.55)";
  ctx.fillRect(b.x + 8, b.y + 4, b.w - 16, 1);
  ctx.fillRect(b.x + 14, b.y + 8, b.w - 28, 1);
  ctx.textAlign = "left";

  // 호스트 단상
  const s = px(STAGE);
  rect(ctx, p.stageEdge, s.x, s.y + 2, s.w, s.h);
  rect(ctx, p.stage, s.x, s.y, s.w, s.h - 4);
  for (let x = s.x + 8; x < s.x + s.w; x += 16) rect(ctx, p.stageEdge, x, s.y + 4, 1, s.h - 12);
  rect(ctx, p.stageEdge, s.x + s.w / 2 - 20, s.y + s.h - 4, 40, 4); // 계단
  // 현수막
  rect(ctx, "#E2633A", s.x + 40, TILE + 2, s.w - 80, 11);
  ctx.fillStyle = "#FFF6E7";
  ctx.font = "bold 7px 'Pretendard Variable', sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("게으른즈 온라인 작업실", s.x + s.w / 2, TILE + 10);
  ctx.textAlign = "left";
  // 연단
  const pd = px(PODIUM);
  rect(ctx, p.woodDark, pd.x + 2, pd.y - 4, pd.w - 4, pd.h + 4);
  rect(ctx, p.wood, pd.x + 4, pd.y - 2, pd.w - 8, pd.h);
  rect(ctx, "#2B2B2B", pd.x + pd.w / 2 - 1, pd.y - 10, 2, 7); // 마이크
  rect(ctx, "#555", pd.x + pd.w / 2 - 2, pd.y - 12, 4, 3);

  // 티 바
  const t = px(TEA_BAR);
  rect(ctx, p.woodDark, t.x, t.y, t.w, t.h);
  rect(ctx, p.wood, t.x, t.y, t.w, t.h - 6);
  [8, 30, 52, 74, 120, 140].forEach((o, i) => {
    rect(ctx, i % 2 ? "#F7F1E0" : "#E9C07A", t.x + o, t.y + 6, 7, 8);
    rect(ctx, p.woodDark, t.x + o + 7, t.y + 8, 2, 3);
  });
  ctx.fillStyle = p.text;
  ctx.font = "bold 6px 'Pretendard Variable', sans-serif";
  ctx.fillText("☕ TEA BAR", t.x + 88, t.y + 13);

  // 파티션 (자습존 | 라운지)
  for (let y = 7; y < ROWS - 1; y++) {
    if (y >= PARTITION_GAP.from && y <= PARTITION_GAP.to) continue;
    rect(ctx, p.woodDark, PARTITION_X * TILE + 4, y * TILE, 8, TILE);
    rect(ctx, p.wood, PARTITION_X * TILE + 5, y * TILE, 6, TILE - 2);
  }

  // 존 라벨
  ctx.font = "bold 7px 'Pretendard Variable', sans-serif";
  ctx.fillStyle = p.textSub;
  ctx.fillText("✏️ 집중 자습존 · 조용히", 2 * TILE, 6 * TILE + 10);
  ctx.fillText("🛋 휴식 라운지", 31 * TILE, 6 * TILE + 10);

  // 러그
  const r = px(RUG);
  rect(ctx, p.rugBorder, r.x, r.y, r.w, r.h);
  rect(ctx, p.rug, r.x + 3, r.y + 3, r.w - 6, r.h - 6);
  for (let i = 0; i < 6; i++) rect(ctx, p.rugBorder, r.x + 10 + i * 16, r.y + r.h / 2, 6, 2);

  // 소파
  [SOFA_A, SOFA_B].forEach((so, i) => {
    const q = px(so);
    const back = i === 0 ? q.y - 2 : q.y + q.h - 6;
    rect(ctx, p.sofaDark, q.x, back, q.w, 8);
    rect(ctx, p.sofa, q.x + 2, q.y + 2, q.w - 4, q.h - 4);
    rect(ctx, p.sofaDark, q.x, q.y, 4, q.h);
    rect(ctx, p.sofaDark, q.x + q.w - 4, q.y, 4, q.h);
    for (let k = 1; k < so.w; k++) rect(ctx, p.sofaDark, q.x + k * TILE, q.y + 3, 1, q.h - 6);
  });
  // 티테이블
  const tt = px(TEA_TABLE);
  rect(ctx, p.woodDark, tt.x + 2, tt.y + 4, tt.w - 4, tt.h - 4);
  rect(ctx, p.wood, tt.x + 2, tt.y + 2, tt.w - 4, tt.h - 8);
  rect(ctx, "#F7F1E0", tt.x + 12, tt.y + 8, 6, 5);
  rect(ctx, "#F7F1E0", tt.x + 28, tt.y + 10, 6, 5);
  rect(ctx, "#E9C07A", tt.x + 20, tt.y + 6, 5, 4);
  // 안락의자
  const ac = px(ARMCHAIR);
  rect(ctx, p.sofaDark, ac.x, ac.y - 2, ac.w, ac.h + 2);
  rect(ctx, p.sofa, ac.x + 2, ac.y + 2, ac.w - 6, ac.h - 6);
  // 책장
  const bs = px(BOOKSHELF);
  rect(ctx, p.woodDark, bs.x, bs.y - 10, bs.w, bs.h + 10);
  const books = ["#D9534F", "#5B8DB8", "#E9C07A", "#6E9B78", "#A47BB8", "#F2A65A"];
  for (let i = 0; i < 14; i++) rect(ctx, books[i % books.length], bs.x + 3 + i * 4, bs.y - 7 + (i % 3), 3, 9 - (i % 3));
  rect(ctx, p.wood, bs.x, bs.y + 4, bs.w, 3);

  // 화분
  PLANTS.forEach((pl) => {
    const x = pl.x * TILE;
    const y = pl.y * TILE;
    rect(ctx, p.pot, x + 4, y + 9, 8, 7);
    rect(ctx, p.leafDark, x + 2, y + 1, 12, 9);
    rect(ctx, p.leaf, x + 4, y - 2, 8, 8);
    rect(ctx, p.leaf, x + 1, y + 4, 4, 4);
    rect(ctx, p.leaf, x + 11, y + 3, 4, 4);
  });

  // 의자 (책상 아래)
  DESKS.forEach((d) => {
    rect(ctx, p.chair, d.x - 6, d.y - 8, 12, 7);
    rect(ctx, p.deskLeg, d.x - 6, d.y - 2, 12, 2);
  });
}

/* --- 책상 (아바타보다 뒤) ---------------------------------------------------------- */

export function drawDesk(
  ctx: CanvasRenderingContext2D,
  p: Palette,
  i: number,
  occupied: boolean,
  mine: boolean,
  t: number
) {
  const d = DESKS[i].desk;
  const x = d.x * TILE;
  const y = d.y * TILE;
  if (p.lamp && occupied) {
    const g = ctx.createRadialGradient(x + 26, y + 2, 2, x + 26, y + 2, 34);
    g.addColorStop(0, "rgba(255,214,120,0.45)");
    g.addColorStop(1, "rgba(255,214,120,0)");
    ctx.fillStyle = g;
    ctx.fillRect(x - 12, y - 30, 70, 70);
  }
  rect(ctx, p.deskLeg, x + 2, y + 10, 3, 6);
  rect(ctx, p.deskLeg, x + 27, y + 10, 3, 6);
  rect(ctx, p.deskEdge, x, y + 8, 32, 4);
  rect(ctx, p.desk, x, y - 2, 32, 11);
  if (mine) {
    ctx.strokeStyle = "#FF6A2C";
    ctx.lineWidth = 1;
    ctx.strokeRect(x - 0.5, y - 2.5, 33, 15);
  }
  // 노트북 + 책
  rect(ctx, "#4C4A5E", x + 8, y - 1, 13, 7);
  rect(ctx, occupied ? "#9FD0F0" : "#6C6A80", x + 9, y, 11, 5);
  rect(ctx, "#E2633A", x + 2, y + 1, 4, 6);
  rect(ctx, "#5B8DB8", x + 3, y + 2, 4, 6);
  // 스탠드
  rect(ctx, p.woodDark, x + 26, y - 6, 1, 8);
  rect(ctx, p.lamp && occupied ? "#FFE08A" : "#D8C9A8", x + 23, y - 8, 7, 3);
  // 김 나는 머그
  if (occupied) {
    rect(ctx, "#F7F1E0", x + 22, y + 3, 4, 4);
    const steam = Math.floor(t / 400) % 2;
    rect(ctx, "rgba(255,255,255,0.6)", x + 23 + steam, y - 1, 1, 2);
  }
  // 번호
  ctx.fillStyle = p.textSub;
  ctx.font = "6px 'Pretendard Variable', sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(String(i + 1), x + 16, DESKS[i].face === "down" ? y - 22 : y + 30);
  ctx.textAlign = "left";
}

/* --- 아바타 ------------------------------------------------------------------------- */

export function drawAvatar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  colorIdx: number,
  dir: Dir,
  moving: boolean,
  seated: boolean,
  t: number
) {
  const c = AVATAR_COLORS[((colorIdx % AVATAR_COLORS.length) + AVATAR_COLORS.length) % AVATAR_COLORS.length];
  const step = moving ? Math.floor(t / 140) % 2 : 0;
  const bob = moving ? step : seated ? 0 : Math.floor(t / 700) % 2 ? 0 : 0;
  const X = Math.round(x);
  const Y = Math.round(y) - bob - (seated ? 3 : 0);
  const outline = "#3B2E24";

  // 그림자
  ctx.fillStyle = "rgba(0,0,0,0.18)";
  ctx.beginPath();
  ctx.ellipse(X, Math.round(y), 7, 2.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // 꼬리
  if (dir === "up" || dir === "left" || dir === "right") {
    const tx = dir === "left" ? X + 5 : dir === "right" ? X - 6 : X;
    rect(ctx, c.ear, tx - 1, Y - 5, 2, 2);
    rect(ctx, c.ear, tx + (dir === "left" ? 1 : -1), Y - 7, 2, 2);
  }
  // 발
  if (!seated) {
    rect(ctx, outline, X - 5, Y - 2 + (step ? -1 : 0), 3, 2);
    rect(ctx, outline, X + 2, Y - 2 + (step ? 0 : -1), 3, 2);
  }
  // 몸
  rect(ctx, outline, X - 6, Y - 11, 12, 10);
  rect(ctx, c.body, X - 5, Y - 10, 10, 8);
  if (dir !== "up") rect(ctx, "#F7EEE2", X - 3, Y - 8, 6, 5);
  // 귀
  rect(ctx, outline, X - 9, Y - 25, 6, 6);
  rect(ctx, outline, X + 3, Y - 25, 6, 6);
  rect(ctx, c.body, X - 8, Y - 24, 4, 4);
  rect(ctx, c.body, X + 4, Y - 24, 4, 4);
  if (dir !== "up") {
    rect(ctx, c.ear, X - 7, Y - 23, 2, 2);
    rect(ctx, c.ear, X + 5, Y - 23, 2, 2);
  }
  // 머리
  rect(ctx, outline, X - 7, Y - 21, 14, 11);
  rect(ctx, c.body, X - 6, Y - 20, 12, 9);
  // 얼굴
  if (dir === "down") {
    rect(ctx, "#241C15", X - 4, Y - 17, 2, 2);
    rect(ctx, "#241C15", X + 2, Y - 17, 2, 2);
    rect(ctx, "#E0736A", X - 1, Y - 14, 2, 1);
    rect(ctx, "rgba(240,140,130,0.55)", X - 6, Y - 14, 2, 1);
    rect(ctx, "rgba(240,140,130,0.55)", X + 4, Y - 14, 2, 1);
  } else if (dir === "left") {
    rect(ctx, "#241C15", X - 5, Y - 17, 2, 2);
    rect(ctx, "#E0736A", X - 7, Y - 14, 2, 1);
  } else if (dir === "right") {
    rect(ctx, "#241C15", X + 3, Y - 17, 2, 2);
    rect(ctx, "#E0736A", X + 5, Y - 14, 2, 1);
  }
}

function roundRectPath(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function clip(ctx: CanvasRenderingContext2D, text: string, max: number) {
  if (ctx.measureText(text).width <= max) return text;
  let s = text;
  while (s.length > 1 && ctx.measureText(`${s}…`).width > max) s = s.slice(0, -1);
  return `${s}…`;
}

const BADGE_BG: Record<StatusBadge, string> = {
  focus: "#FFE2D2",
  break: "#EFE3CF",
  done: "#D6F0E2",
};
const BADGE_FG: Record<StatusBadge, string> = {
  focus: "#B4491B",
  break: "#6B5642",
  done: "#0E6B4C",
};

/** 닉네임 · 상태 뱃지 · 할 일 말풍선 (화면 좌표, CSS px 기준 — 확대율과 무관하게 읽히는 크기) */
export function drawLabels(
  ctx: CanvasRenderingContext2D,
  p: Palette,
  sx: number,
  headY: number,
  name: string,
  badge: StatusBadge,
  todo: string,
  isMe: boolean,
  showTodo: boolean,
  compact = false,
  maxW = 130
) {
  const X = Math.round(sx);
  let base = Math.round(headY) - 4;
  const F = "'Pretendard Variable', Pretendard, sans-serif";

  if (compact) {
    // 좁은 책상 간격용: "🔥 닉네임" 한 줄 + 짧은 말풍선
    ctx.font = `800 10.5px ${F}`;
    const emoji = BADGE_LABEL[badge].split(" ")[0];
    const label = clip(ctx, `${emoji} ${name}`, maxW - 8);
    const lw = ctx.measureText(label).width + 10;
    ctx.fillStyle = isMe ? "#FF6A2C" : p.tagBg;
    roundRectPath(ctx, X - lw / 2, base - 14, lw, 16, 8);
    ctx.fill();
    ctx.fillStyle = isMe ? "#FFFFFF" : p.text;
    ctx.fillText(label, X - lw / 2 + 5, base - 2);
    if (!showTodo || !todo) return;
    base -= 20;
    ctx.font = `600 9.5px ${F}`;
    const t = clip(ctx, todo, maxW - 12);
    const w = ctx.measureText(t).width + 12;
    ctx.fillStyle = "#FFFDF8";
    ctx.strokeStyle = "rgba(120,90,50,0.35)";
    ctx.lineWidth = 1;
    roundRectPath(ctx, X - w / 2, base - 13, w, 16, 5);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(X - 3, base + 3);
    ctx.lineTo(X + 3, base + 3);
    ctx.lineTo(X, base + 6);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#2A211A";
    ctx.fillText(t, X - w / 2 + 6, base - 1.5);
    return;
  }

  ctx.font = `800 11px ${F}`;
  const nameText = clip(ctx, isMe ? `${name} (나)` : name, 96);
  const nameW = ctx.measureText(nameText).width;
  ctx.font = `800 9.5px ${F}`;
  const badgeText = BADGE_LABEL[badge];
  const badgeW = ctx.measureText(badgeText).width + 10;
  const total = nameW + 10 + 4 + badgeW;
  const left = X - total / 2;

  ctx.fillStyle = isMe ? "#FF6A2C" : p.tagBg;
  roundRectPath(ctx, left, base - 14, nameW + 10, 16, 8);
  ctx.fill();
  ctx.fillStyle = isMe ? "#FFFFFF" : p.text;
  ctx.font = `800 11px ${F}`;
  ctx.fillText(nameText, left + 5, base - 2);

  ctx.fillStyle = BADGE_BG[badge];
  roundRectPath(ctx, left + nameW + 14, base - 13.5, badgeW, 15, 7.5);
  ctx.fill();
  ctx.fillStyle = BADGE_FG[badge];
  ctx.font = `800 9.5px ${F}`;
  ctx.fillText(badgeText, left + nameW + 19, base - 2.5);

  if (!showTodo || !todo) return;

  base -= 20;
  ctx.font = `600 10.5px ${F}`;
  const t = clip(ctx, `📝 ${todo}`, 130);
  const w = ctx.measureText(t).width + 14;
  ctx.fillStyle = "#FFFDF8";
  ctx.strokeStyle = "rgba(120,90,50,0.35)";
  ctx.lineWidth = 1;
  roundRectPath(ctx, X - w / 2, base - 15, w, 18, 6);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(X - 4, base + 3);
  ctx.lineTo(X + 4, base + 3);
  ctx.lineTo(X, base + 7);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#2A211A";
  ctx.fillText(t, X - w / 2 + 7, base - 2);
}

export function drawAmbient(ctx: CanvasRenderingContext2D, p: Palette) {
  if (!p.ambient) return;
  ctx.fillStyle = p.ambient;
  ctx.fillRect(0, 0, WORLD_W, WORLD_H);
}
