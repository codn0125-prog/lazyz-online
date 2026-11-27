/* 작업실 생활 기능: 지금 하는 일 · 오늘의 계획 · 꾸미기 · 공부 기록 · 한마디 (브라우저 저장) */

import { getSupabase } from "./data";

/* --- 지금 하는 일 ------------------------------------------------------------------ */

export const ACTIVITIES = [
  "📚 공부",
  "💻 노트북",
  "📖 독서",
  "✍️ 필기",
  "🧮 수학",
  "🔤 영어",
  "📝 오답노트",
  "🎨 작업",
  "📱 폰",
  "🍪 간식",
  "🙆 스트레칭",
  "😪 졸음",
  "😶 멍",
  "🚶 자리비움",
];

export const GOALS = ["수능", "공시", "토익", "자격증", "대학 시험", "코딩", "취준", "독서", "그냥 공부"];

/* --- 꾸미기 (모은 시간으로 열려요) -------------------------------------------------- */

export interface Item {
  key: string;
  label: string;
  /** 열리는 누적 집중 분 */
  unlock: number;
}

export const HATS: Item[] = [
  { key: "none", label: "없음", unlock: 0 },
  { key: "ribbon", label: "🎀 리본", unlock: 0 },
  { key: "band", label: "🔥 必勝 머리띠", unlock: 20 },
  { key: "beanie", label: "🧶 털모자", unlock: 60 },
  { key: "headphone", label: "🎧 헤드폰", unlock: 120 },
  { key: "flower", label: "🌼 꽃핀", unlock: 180 },
  { key: "crown", label: "👑 왕관", unlock: 600 },
];

export const PROPS: Item[] = [
  { key: "mug", label: "☕ 머그컵", unlock: 0 },
  { key: "plant", label: "🪴 화분", unlock: 20 },
  { key: "postit", label: "🟨 포스트잇", unlock: 30 },
  { key: "frame", label: "🖼 액자", unlock: 60 },
  { key: "calendar", label: "📅 탁상 달력", unlock: 120 },
  { key: "cat", label: "🐱 고양이 인형", unlock: 180 },
  { key: "candle", label: "🕯 향초", unlock: 300 },
];
export const MAX_PROPS = 3;

/** 20분 앉으면 주는 오늘의 기념 소품 */
export const SOUVENIR_MIN = 20;

/* --- 저장 ------------------------------------------------------------------------- */

const KEY = "lazyz-online-life-v1";

export interface PlanItem {
  text: string;
  done: boolean;
}

export interface Life {
  /** 날짜(YYYY-MM-DD) → 그날 스탠드 켜고 앉은 분 */
  log: Record<string, number>;
  planDate: string;
  plan: PlanItem[];
  activity: string;
  goal: string;
  dday: string;
  hat: string;
  props: string[];
  wishDate: string;
  wish: string;
  /** 한마디는 하루 1개 */
  noteDate: string;
  powerSave: boolean;
  /** 마지막으로 기념 소품 안내를 띄운 날 */
  souvenirDate: string;
}

export const EMPTY_LIFE: Life = {
  log: {},
  planDate: "",
  plan: [],
  activity: "📚 공부",
  goal: "그냥 공부",
  dday: "",
  hat: "ribbon",
  props: ["mug"],
  wishDate: "",
  wish: "",
  noteDate: "",
  powerSave: false,
  souvenirDate: "",
};

export function loadLife(): Life {
  if (typeof window === "undefined") return EMPTY_LIFE;
  try {
    const raw = window.localStorage.getItem(KEY);
    return raw ? { ...EMPTY_LIFE, ...(JSON.parse(raw) as Partial<Life>) } : EMPTY_LIFE;
  } catch {
    return EMPTY_LIFE;
  }
}

export function saveLife(l: Life) {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(l));
  } catch {
    /* ignore */
  }
}

export function totalMinutes(l: Life) {
  return Object.values(l.log).reduce((a, b) => a + b, 0);
}

/** 오늘 기준 최근 7일 [날짜, 분] (오래된 날부터) */
export function last7(l: Life, today: string): [string, number][] {
  const base = new Date(`${today}T00:00:00+09:00`);
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(base.getTime() - (6 - i) * 86400000);
    const key = new Date(d.getTime() + 9 * 3600000).toISOString().slice(0, 10);
    return [key, l.log[key] ?? 0] as [string, number];
  });
}

export function fmtMin(m: number) {
  const h = Math.floor(m / 60);
  return h ? `${h}시간 ${m % 60}분` : `${m}분`;
}

/** 오늘의 계획은 날짜가 바뀌면 비워요 */
export function planFor(l: Life, today: string) {
  return l.planDate === today ? l.plan : [];
}

/* --- 다음 사람에게 한마디 ---------------------------------------------------------- */

export const NOTE_PRESETS = [
  "오늘도 여기까지 온 당신, 대단해요",
  "물 한 잔 마시고 해요",
  "조금만 더 버텨요",
  "같이 끝까지 가요",
  "당신은 잘하고 있어요",
];

export const WISH_PRESETS = ["합격 기원", "꼭 붙자", "끝까지 간다", "오늘만 버티자", "모두 화이팅"];

const NOTES_KEY = "lazyz-online-notes-v1";
const DEMO_NOTES = ["어제 여기서 3시간 했어요. 오늘도 할 수 있어요!", "물 마시고 어깨 한 번 펴기 🙆", "같이 끝까지 가요"];

export interface RoomNote {
  text: string;
  from: string;
  at: string;
}

/** 다른 사람이 남긴 최근 한마디 하나 (내 것 제외) */
export async function fetchRoomNote(roomId: string | null, me: string): Promise<RoomNote | null> {
  const sb = getSupabase();
  if (sb && roomId) {
    const { data } = await sb
      .from("lazy_notes")
      .select("text, user_name, created_at")
      .eq("room_id", roomId)
      .neq("user_name", me)
      .order("created_at", { ascending: false })
      .limit(20);
    if (!data?.length) return null;
    const pick = data[Math.floor(Math.random() * data.length)];
    return { text: pick.text, from: pick.user_name, at: pick.created_at };
  }
  let list: RoomNote[] = [];
  try {
    list = JSON.parse(window.localStorage.getItem(NOTES_KEY) ?? "[]");
  } catch {
    /* ignore */
  }
  const others = list.filter((n) => n.from !== me);
  if (others.length) return others[Math.floor(Math.random() * others.length)];
  return { text: DEMO_NOTES[Math.floor(Math.random() * DEMO_NOTES.length)], from: "지난 기수 누군가", at: "" };
}

export async function leaveRoomNote(roomId: string | null, me: string, text: string) {
  const t = text.trim().slice(0, 60);
  if (!t) return { ok: false, message: "한마디를 적어 주세요" };
  const sb = getSupabase();
  if (sb && roomId) {
    const { error } = await sb.from("lazy_notes").insert({ room_id: roomId, user_name: me, text: t });
    return error ? { ok: false, message: "남기지 못했어요. 잠시 뒤 다시 해 주세요" } : { ok: true, message: "" };
  }
  try {
    const list: RoomNote[] = JSON.parse(window.localStorage.getItem(NOTES_KEY) ?? "[]");
    list.unshift({ text: t, from: me, at: new Date().toISOString() });
    window.localStorage.setItem(NOTES_KEY, JSON.stringify(list.slice(0, 30)));
  } catch {
    /* ignore */
  }
  return { ok: true, message: "" };
}

/* --- 이번 주 공부 카드 (1080×1350 PNG) ----------------------------------------------- */

export async function saveWeekCard(name: string, days: [string, number][]) {
  const W = 1080;
  const H = 1350;
  const cv = document.createElement("canvas");
  cv.width = W;
  cv.height = H;
  const c = cv.getContext("2d");
  if (!c) return false;
  const g = c.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, "#DFF1FB");
  g.addColorStop(1, "#FFF6E7");
  c.fillStyle = g;
  c.fillRect(0, 0, W, H);
  c.fillStyle = "#2A211A";
  c.textAlign = "center";
  c.font = "800 64px 'Pretendard Variable', Pretendard, sans-serif";
  c.fillText("이번 주 공부 카드", W / 2, 170);
  c.font = "600 38px 'Pretendard Variable', Pretendard, sans-serif";
  c.fillStyle = "#6B5642";
  c.fillText(`${name} · 게으른즈 온라인`, W / 2, 235);
  const total = days.reduce((a, [, m]) => a + m, 0);
  c.fillStyle = "#2A211A";
  c.font = "900 120px 'Pretendard Variable', Pretendard, sans-serif";
  c.fillText(fmtMin(total), W / 2, 420);
  const max = Math.max(60, ...days.map(([, m]) => m));
  const bw = 96;
  const gap = (W - 160 - bw * 7) / 6;
  const baseY = 1080;
  days.forEach(([d, m], i) => {
    const x = 80 + i * (bw + gap);
    const h = Math.round((m / max) * 480);
    c.fillStyle = m ? "#7FB8E6" : "#E5DCCB";
    c.beginPath();
    c.roundRect(x, baseY - Math.max(h, 8), bw, Math.max(h, 8), 18);
    c.fill();
    c.fillStyle = "#6B5642";
    c.font = "700 32px 'Pretendard Variable', Pretendard, sans-serif";
    const wd = "일월화수목금토"[new Date(`${d}T12:00:00+09:00`).getDay()];
    c.fillText(wd, x + bw / 2, baseY + 50);
    if (m) {
      c.fillStyle = "#2A211A";
      c.font = "700 28px 'Pretendard Variable', Pretendard, sans-serif";
      c.fillText(m >= 60 ? `${Math.round((m / 60) * 10) / 10}h` : `${m}m`, x + bw / 2, baseY - Math.max(h, 8) - 16);
    }
  });
  c.fillStyle = "#8A7458";
  c.font = "600 30px 'Pretendard Variable', Pretendard, sans-serif";
  c.fillText("#게으른즈 #온라인작업실 #같이공부", W / 2, 1250);
  const blob = await new Promise<Blob | null>((r) => cv.toBlob(r, "image/png"));
  if (!blob) return false;
  const file = new File([blob], "lazyz-week.png", { type: "image/png" });
  const nav = navigator as Navigator & { canShare?: (d: unknown) => boolean };
  if (nav.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: "이번 주 공부 카드" });
      return true;
    } catch {
      /* 취소하면 다운로드로 */
    }
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "lazyz-week.png";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  return true;
}
