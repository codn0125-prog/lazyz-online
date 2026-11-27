/* 2D 작업실 월드: 레이아웃 · 충돌 · 길찾기 (좌표 단위: 월드 px, 1타일 = 16px) */

export const TILE = 16;
export const COLS = 44;
export const ROWS = 28;
export const WORLD_W = COLS * TILE;
export const WORLD_H = ROWS * TILE;

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/* --- 오브젝트 배치 (타일 좌표) ---------------------------------------------------- */

export const BOARD: Rect = { x: 2, y: 2, w: 6, h: 1 };
export const STAGE: Rect = { x: 14, y: 2, w: 16, h: 4 };
export const PODIUM: Rect = { x: 21, y: 3, w: 2, h: 1 };
export const TEA_BAR: Rect = { x: 32, y: 2, w: 10, h: 2 };
export const PARTITION_X = 29;
export const PARTITION_GAP = { from: 15, to: 17 };
export const RUG: Rect = { x: 31, y: 9, w: 7, h: 8 };
export const SOFA_A: Rect = { x: 32, y: 10, w: 5, h: 1 };
export const SOFA_B: Rect = { x: 32, y: 15, w: 5, h: 1 };
export const TEA_TABLE: Rect = { x: 33, y: 12, w: 3, h: 2 };
export const ARMCHAIR: Rect = { x: 39, y: 12, w: 1, h: 1 };
export const BOOKSHELF: Rect = { x: 38, y: 20, w: 4, h: 1 };
export const PLANTS: { x: number; y: number }[] = [
  { x: 41, y: 7 },
  { x: 30, y: 25 },
  { x: 41, y: 25 },
  { x: 1, y: 7 },
  { x: 13, y: 3 },
  { x: 30, y: 3 },
];
export const DOOR = { x: 20, w: 4 };
export const SPAWN = { x: 22 * TILE, y: 25 * TILE + 8 };

export const DESK_COUNT = 24;
export const LOUNGE_BASE = 100;

export interface Seat {
  index: number;
  kind: "desk" | "lounge";
  /** 앉았을 때 발 위치 (월드 px) */
  x: number;
  y: number;
  /** 걸어서 도착할 타일 */
  approach: { tx: number; ty: number };
  face: "up" | "down" | "left" | "right";
  /** 클릭 판정 영역 (월드 px) */
  hit: Rect;
}

/** 긴 공용 테이블 하나: 위·아래 양쪽에 12명씩 마주 앉아요 (실제 작업실 배치) */
export const TABLE: Rect = { x: 3, y: 15, w: 24, h: 2 };
export const SEATS_PER_SIDE = DESK_COUNT / 2;

export const DESKS: (Seat & { desk: Rect; side: "north" | "south" })[] = Array.from({ length: DESK_COUNT }, (_, i) => {
  const north = i < SEATS_PER_SIDE;
  const k = i % SEATS_PER_SIDE;
  const dx = TABLE.x + k * 2;
  const dy = north ? TABLE.y : TABLE.y + 1;
  return {
    index: i,
    kind: "desk" as const,
    side: north ? ("north" as const) : ("south" as const),
    x: (dx + 1) * TILE,
    // 의자 가운데 = 테이블 가장자리에서 0.75타일
    y: north ? dy * TILE - 12 : (dy + 1) * TILE + 12,
    approach: { tx: dx, ty: north ? dy - 1 : dy + 1 },
    face: north ? ("down" as const) : ("up" as const),
    desk: { x: dx, y: dy, w: 2, h: 1 },
    hit: north
      ? { x: dx * TILE - 2, y: (dy - 1) * TILE - 8, w: 2 * TILE + 4, h: 2 * TILE + 8 }
      : { x: dx * TILE - 2, y: dy * TILE, w: 2 * TILE + 4, h: 2 * TILE + 4 },
  };
});

export const LOUNGE_SEATS: Seat[] = [
  { tx: 33, ty: 10, ax: 33, ay: 11, face: "down" as const },
  { tx: 35, ty: 10, ax: 35, ay: 11, face: "down" as const },
  { tx: 33, ty: 15, ax: 33, ay: 14, face: "up" as const },
  { tx: 35, ty: 15, ax: 35, ay: 14, face: "up" as const },
  { tx: 39, ty: 12, ax: 38, ay: 12, face: "left" as const },
].map((s, k) => ({
  index: LOUNGE_BASE + k,
  kind: "lounge" as const,
  x: s.tx * TILE + 8,
  y: s.ty * TILE + 12,
  approach: { tx: s.ax, ty: s.ay },
  face: s.face,
  hit: { x: s.tx * TILE - 6, y: s.ty * TILE - 10, w: TILE + 12, h: TILE + 12 },
}));

export const ALL_SEATS: Seat[] = [...DESKS, ...LOUNGE_SEATS];

export function seatByIndex(index: number): Seat | undefined {
  return ALL_SEATS.find((s) => s.index === index);
}

/* --- 충돌 그리드 ------------------------------------------------------------------- */

function inRect(x: number, y: number, r: Rect) {
  return x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;
}

const BLOCKED: boolean[][] = (() => {
  const g: boolean[][] = [];
  for (let y = 0; y < ROWS; y++) {
    const row: boolean[] = [];
    for (let x = 0; x < COLS; x++) {
      let b = false;
      if (y <= 1 || y >= ROWS - 1 || x === 0 || x === COLS - 1) b = true;
      if (inRect(x, y, BOARD) || inRect(x, y, PODIUM) || inRect(x, y, TEA_BAR)) b = true;
      if (x === PARTITION_X && y >= 7 && !(y >= PARTITION_GAP.from && y <= PARTITION_GAP.to)) b = true;
      if ([SOFA_A, SOFA_B, TEA_TABLE, ARMCHAIR, BOOKSHELF].some((r) => inRect(x, y, r))) b = true;
      if (PLANTS.some((p) => p.x === x && p.y === y)) b = true;
      if (DESKS.some((d) => inRect(x, y, d.desk))) b = true;
      row.push(b);
    }
    g.push(row);
  }
  return g;
})();

export function isBlockedTile(tx: number, ty: number) {
  if (tx < 0 || ty < 0 || tx >= COLS || ty >= ROWS) return true;
  return BLOCKED[ty][tx];
}

/** 발 위치(x,y) 기준 작은 박스가 막힌 타일과 겹치는지 */
export function collides(x: number, y: number) {
  const left = Math.floor((x - 4) / TILE);
  const right = Math.floor((x + 4) / TILE);
  const top = Math.floor((y - 4) / TILE);
  const bottom = Math.floor((y - 0.01) / TILE);
  for (let ty = top; ty <= bottom; ty++) {
    for (let tx = left; tx <= right; tx++) {
      if (isBlockedTile(tx, ty)) return true;
    }
  }
  return false;
}

export function tileOf(x: number, y: number) {
  return { tx: Math.floor(x / TILE), ty: Math.floor((y - 4) / TILE) };
}

export function tileCenter(tx: number, ty: number) {
  return { x: tx * TILE + 8, y: ty * TILE + 12 };
}

/** 가장 가까운 걸을 수 있는 타일 */
export function nearestWalkable(tx: number, ty: number) {
  if (!isBlockedTile(tx, ty)) return { tx, ty };
  for (let r = 1; r < 6; r++) {
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (!isBlockedTile(tx + dx, ty + dy)) return { tx: tx + dx, ty: ty + dy };
      }
    }
  }
  return null;
}

/** 8방향 BFS (모서리 끼기 금지). 시작 타일 제외, 도착 타일 포함 경로 */
export function findPath(from: { tx: number; ty: number }, to: { tx: number; ty: number }) {
  if (isBlockedTile(to.tx, to.ty)) return null;
  const key = (x: number, y: number) => y * COLS + x;
  const prev = new Map<number, number>();
  const start = key(from.tx, from.ty);
  const goal = key(to.tx, to.ty);
  const queue = [start];
  prev.set(start, -1);
  const dirs = [
    [1, 0], [-1, 0], [0, 1], [0, -1],
    [1, 1], [1, -1], [-1, 1], [-1, -1],
  ];
  while (queue.length) {
    const cur = queue.shift()!;
    if (cur === goal) break;
    const cx = cur % COLS;
    const cy = Math.floor(cur / COLS);
    for (const [dx, dy] of dirs) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (isBlockedTile(nx, ny)) continue;
      if (dx && dy && (isBlockedTile(cx + dx, cy) || isBlockedTile(cx, cy + dy))) continue;
      const k = key(nx, ny);
      if (prev.has(k)) continue;
      prev.set(k, cur);
      queue.push(k);
    }
  }
  if (!prev.has(goal)) return null;
  const path: { tx: number; ty: number }[] = [];
  let k = goal;
  while (k !== start && k !== -1) {
    path.unshift({ tx: k % COLS, ty: Math.floor(k / COLS) });
    k = prev.get(k)!;
  }
  return path;
}

export function hitTest(r: Rect, x: number, y: number) {
  return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
}

export function tileRectPx(r: Rect): Rect {
  return { x: r.x * TILE, y: r.y * TILE, w: r.w * TILE, h: r.h * TILE };
}

/** 라운지 안의 랜덤 걷기 목표 (NPC 용) */
export function randomLoungeTile() {
  for (let i = 0; i < 30; i++) {
    const tx = 30 + Math.floor(Math.random() * 12);
    const ty = 7 + Math.floor(Math.random() * 19);
    if (!isBlockedTile(tx, ty)) return { tx, ty };
  }
  return { tx: 34, ty: 18 };
}
