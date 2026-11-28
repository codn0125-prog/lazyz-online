/*
 * 게으른즈 커뮤니티 보드 (하나의 테이블 lazy_board 에 종류별로 저장)
 *  daily    : 나의 하루 (컨디션·주로 하는 일·내일 와요?·목표 결과 ○△×·내일 첫 50분 할 일)
 *  photo    : 착석 인증샷 (작게 줄인 JPEG)
 *  (tree · lunch · join 은 예전 기능이라 쓰지 않아요. DB 종류 목록에는 남겨 둬요)
 *  profile  : 멤버 프로필 / rolling : 롤링페이퍼
 *  news     : 오늘의 좋은 소식 / like : 좋은 소식 ❤️
 *  feedback : 게으른즈에 바라는 점 (호스트만 읽어요)
 */

import { getSupabase } from "./data";

export type BoardKind =
  | "daily"
  | "photo"
  | "tree"
  | "lunch"
  | "join"
  | "profile"
  | "rolling"
  | "news"
  | "like"
  | "feedback"
  | "song"
  | "report";

export interface BoardRow {
  id: string;
  room_id: string | null;
  kind: BoardKind;
  date: string;
  user_name: string;
  target: string | null;
  text: string;
  data: Record<string, unknown>;
  created_at: string;
  /** 글쓴이 확인용 해시 (브라우저 키의 sha256) */
  owner_hash?: string | null;
}

export interface DailyData {
  condition?: string;
  category?: string;
  rsvp?: string;
  result?: "○" | "△" | "×";
  next?: string;
}

export interface ProfileData {
  hometown?: string;
  job?: string;
  recent?: string;
  line?: string;
  insta?: string;
  collab?: string;
}

export const CONDITIONS = ["😴", "😐", "🙂", "🔥"];
export const CATEGORIES = ["공부", "취준", "영상편집", "디자인", "글쓰기", "개발", "기획", "기타"];
export const RSVP = ["와요", "늦어요", "못 와요"];
export const NOTICES = [
  "게으른즈 온라인 작업실에 오신 걸 환영해요",
  "지각비는 전액 공동 간식비·개근 보너스로 쓰여요",
  "오늘도 시간 많다고 방심하지 말기",
  "50분 집중 · 10분 휴식 · 끝나면 목표 ○△× 체크",
];

/* --- 저장소 ------------------------------------------------------------------------ */

const LS_KEY = "lazyz-online-board-v1";

function lsRead(): BoardRow[] {
  try {
    return JSON.parse(window.localStorage.getItem(LS_KEY) ?? "null") ?? seedDemo();
  } catch {
    return [];
  }
}
function lsWrite(rows: BoardRow[]) {
  try {
    window.localStorage.setItem(LS_KEY, JSON.stringify(rows.slice(-600)));
  } catch {
    /* 용량 초과 시 오래된 사진부터 정리 */
    const trimmed = rows.filter((r, i) => r.kind !== "photo" || i > rows.length - 20);
    try {
      window.localStorage.setItem(LS_KEY, JSON.stringify(trimmed.slice(-400)));
    } catch {
      /* ignore */
    }
  }
}

function today() {
  return new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 10);
}

/** 데모용 예시 데이터 (가상의 이웃 이름) */
function seedDemo(): BoardRow[] {
  const d = today();
  const at = (h: number) => new Date(Date.now() - h * 3600000).toISOString();
  const row = (kind: BoardKind, user: string, text: string, data: Record<string, unknown> = {}, target: string | null = null, h = 1): BoardRow => ({
    id: `demo-${kind}-${user}-${text.slice(0, 6)}-${h}`,
    room_id: null,
    kind,
    date: d,
    user_name: user,
    target,
    text,
    data,
    created_at: at(h),
  });
  const rows: BoardRow[] = [
    row("news", "새벽고양이", "오늘 처음으로 알람 한 번에 일어났어요!", {}, null, 3),
    row("news", "익명", "어제 올린 포트폴리오에 연락이 왔어요 🙌", {}, null, 5),
    row("news", "차분한여우", "포트폴리오 첫 장 드디어 끝냈어요", {}, null, 7),
    row("profile", "새벽고양이", "", { hometown: "대구", job: "영상 크리에이터", recent: "브이로그 편집", line: "매일 한 컷씩", collab: "썸네일 같이 고민할 사람" }),
    row("profile", "차분한여우", "", { hometown: "서울", job: "디자인 취준생", recent: "포트폴리오 정리", line: "천천히 꾸준히" }),
    row("profile", "졸린판다", "", { hometown: "부산", job: "개발자", recent: "사이드 프로젝트", line: "잠은 죽어서", collab: "기획자 구해요" }),
    row("daily", "새벽고양이", "자소서 2개 마무리", { condition: "🙂", category: "취준", result: "○" }),
    row("daily", "차분한여우", "토익 RC 파트5", { condition: "😐", category: "공부" }),
    row("rolling", "차분한여우", "늘 먼저 인사해 줘서 고마워요!", {}, "새벽고양이", 4),
    row("song", "새벽고양이", "편집할 때 이거 틀면 손이 빨라져요", { title: "Sunday Morning", artist: "Maroon 5", color: "#8EC9EE" }, null, 2),
    row("song", "졸린판다", "코딩용 가사 없는 노래", { title: "Lofi Study Mix", artist: "Various", color: "#F2DD6B" }, null, 6),
  ];
  return rows;
}

/* --- 읽기 · 쓰기 -------------------------------------------------------------------- */

export async function fetchBoard(roomId: string | null, kinds: BoardKind[], opts: { date?: string; dates?: string[] } = {}): Promise<BoardRow[]> {
  const sb = getSupabase();
  if (sb && roomId) {
    let q = sb.from("lazy_board").select("*").eq("room_id", roomId).in("kind", kinds).order("created_at", { ascending: false }).limit(400);
    if (opts.date) q = q.eq("date", opts.date);
    if (opts.dates?.length) q = q.in("date", opts.dates);
    const { data } = await q;
    return (data ?? []) as BoardRow[];
  }
  if (typeof window === "undefined") return [];
  return lsRead()
    .filter((r) => kinds.includes(r.kind))
    .filter((r) => (opts.date ? r.date === opts.date : true))
    .filter((r) => (opts.dates?.length ? opts.dates.includes(r.date) : true))
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
}

export async function addBoard(
  roomId: string | null,
  row: { kind: BoardKind; user_name: string; text?: string; target?: string | null; data?: Record<string, unknown>; date?: string }
): Promise<{ ok: boolean; message?: string }> {
  const full = {
    owner_hash: await ownerHash(),
    room_id: roomId,
    kind: row.kind,
    date: row.date ?? today(),
    user_name: row.user_name.slice(0, 20),
    target: row.target ?? null,
    text: (row.text ?? "").slice(0, 300),
    data: row.data ?? {},
  };
  const sb = getSupabase();
  if (sb && roomId) {
    const { error } = await sb.from("lazy_board").insert(full);
    return error ? { ok: false, message: "저장하지 못했어요. 잠시 뒤 다시 해 주세요" } : { ok: true };
  }
  const rows = lsRead();
  rows.push({ ...full, id: Math.random().toString(36).slice(2, 12), created_at: new Date().toISOString() });
  lsWrite(rows);
  return { ok: true };
}

/** 같은 사람·같은 날의 마지막 행만 남기기 (daily, profile 처럼 "최신이 정답"인 것) */
export function latestBy(rows: BoardRow[], key: (r: BoardRow) => string = (r) => r.user_name) {
  const m = new Map<string, BoardRow>();
  for (const r of rows) {
    const k = key(r);
    const prev = m.get(k);
    if (!prev || prev.created_at < r.created_at) m.set(k, r);
  }
  return m;
}

/** 호스트: 바라는 점 읽기 (Supabase 는 PIN 확인 RPC) */
export async function fetchFeedback(pin: string, roomId: string | null): Promise<BoardRow[]> {
  const sb = getSupabase();
  if (sb) {
    const { data } = await sb.rpc("lazy_admin_feedback", { p_pin: pin, p_room_id: roomId });
    return (data ?? []) as BoardRow[];
  }
  return lsRead()
    .filter((r) => r.kind === "feedback" || r.kind === "report")
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
}

/* --- 내 글 고치기 · 거두기 · 신고 · 안 보기 ----------------------------------------- */

const KEY_LS = "lazyz-online-owner-key";
let hashCache: string | null = null;

function ownerKey() {
  let k = window.localStorage.getItem(KEY_LS);
  if (!k) {
    const a = new Uint8Array(24);
    crypto.getRandomValues(a);
    k = Array.from(a, (b) => b.toString(16).padStart(2, "0")).join("");
    window.localStorage.setItem(KEY_LS, k);
  }
  return k;
}

/** 이 브라우저가 쓴 글 표시용 해시 */
export async function ownerHash() {
  if (typeof window === "undefined") return null;
  if (hashCache) return hashCache;
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(ownerKey()));
  hashCache = Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, "0")).join("");
  return hashCache;
}

export async function editBoard(roomId: string | null, id: string, text: string) {
  const t = text.trim().slice(0, 300);
  const sb = getSupabase();
  if (sb && roomId) {
    const { data } = await sb.rpc("lazy_board_edit", { p_id: id, p_key: ownerKey(), p_text: t });
    return !!data;
  }
  const h = await ownerHash();
  const rows = lsRead();
  const r = rows.find((x) => x.id === id && x.owner_hash === h);
  if (!r) return false;
  r.text = t;
  lsWrite(rows);
  return true;
}

export async function removeBoard(roomId: string | null, id: string) {
  const sb = getSupabase();
  if (sb && roomId) {
    const { data } = await sb.rpc("lazy_board_remove", { p_id: id, p_key: ownerKey() });
    return !!data;
  }
  const h = await ownerHash();
  const rows = lsRead();
  const next = rows.filter((x) => !(x.id === id && x.owner_hash === h));
  lsWrite(next);
  return next.length !== rows.length;
}

/** 호스트: 신고된 글 내리기 */
export async function adminRemove(pin: string, id: string) {
  const sb = getSupabase();
  if (sb) {
    const { data, error } = await sb.rpc("lazy_admin_remove", { p_pin: pin, p_id: id });
    return !error && !!data;
  }
  const rows = lsRead();
  lsWrite(rows.filter((x) => x.id !== id));
  return true;
}

const BLOCK_LS = "lazyz-online-hidden-v1";
/** 내 화면에서만 숨길 글쓴이 */
export function hiddenNames(): string[] {
  try {
    return JSON.parse(window.localStorage.getItem(BLOCK_LS) ?? "[]");
  } catch {
    return [];
  }
}
export function setHiddenNames(names: string[]) {
  window.localStorage.setItem(BLOCK_LS, JSON.stringify([...new Set(names)].slice(-200)));
}

/* --- 착석 인증샷 ------------------------------------------------------------------ */

const PHOTO_DAY_LS = "lazyz-online-photo-day";

/** 사진을 줄여서 오늘의 착석 인증으로 올려요 */
export async function uploadDeskPhoto(roomId: string | null, me: string, file: File) {
  const img = await shrinkImage(file);
  const res = await addBoard(roomId, { kind: "photo", user_name: me, data: { img } });
  if (res.ok) markPhotoPrompted();
  return res;
}

/** 오늘 인증샷 팝업을 이미 띄웠거나 올렸는지 */
export function photoPromptedToday() {
  try {
    return window.localStorage.getItem(PHOTO_DAY_LS) === today();
  } catch {
    return true;
  }
}
export function markPhotoPrompted() {
  try {
    window.localStorage.setItem(PHOTO_DAY_LS, today());
  } catch {
    /* ignore */
  }
}

/* --- 사진 줄이기 --------------------------------------------------------------------- */

export async function shrinkImage(file: File, max = 720, quality = 0.62): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((res, rej) => {
      const i = new Image();
      i.onload = () => res(i);
      i.onerror = rej;
      i.src = url;
    });
    const k = Math.min(1, max / Math.max(img.width, img.height));
    const cv = document.createElement("canvas");
    cv.width = Math.round(img.width * k);
    cv.height = Math.round(img.height * k);
    cv.getContext("2d")!.drawImage(img, 0, 0, cv.width, cv.height);
    return cv.toDataURL("image/jpeg", quality);
  } finally {
    URL.revokeObjectURL(url);
  }
}
