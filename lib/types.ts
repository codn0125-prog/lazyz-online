export type CheckinStatus = "present" | "late1" | "late2" | "late3" | "absent";

export const CHECKIN_PENALTY: Record<CheckinStatus, number> = {
  present: 0,
  late1: 3000,
  late2: 4000,
  late3: 5000,
  absent: 10000,
};

export const CHECKIN_LABEL: Record<CheckinStatus, string> = {
  present: "출석",
  late1: "지각 1단계",
  late2: "지각 2단계",
  late3: "지각 3단계",
  absent: "불참",
};

/** 보증금 */
export const DEPOSIT = 10000;

export interface LazyRoom {
  id: string;
  title: string;
  meet_url: string | null;
  start_time: string; // "10:30"
  start_date: string | null; // 기수 시작 월요일 YYYY-MM-DD
  is_active: boolean;
}

export interface LazyCheckin {
  id: string;
  room_id: string | null;
  user_name: string;
  date: string; // YYYY-MM-DD (KST)
  checked_at: string;
  todo_text: string | null;
  is_completed: boolean;
  status: CheckinStatus;
  penalty_amount: number;
}

export type StatusBadge = "focus" | "break" | "done";

export const BADGE_LABEL: Record<StatusBadge, string> = {
  focus: "🔥 집중중",
  break: "☕ 휴식중",
  done: "✅ 완주",
};

/** Presence 로 공유하는 내 상태 (위치는 Broadcast 로 따로 자주 보냄) */
export interface AvatarState {
  userName: string;
  seatIndex: number; // -1 = 서 있음/라운지
  statusBadge: StatusBadge;
  todoText: string;
  color: number; // 아바타 색 팔레트 인덱스
  x: number; // 월드 px
  y: number;
  dir: Dir;
  /** 지금 하는 일 (예: "📚 공부") */
  activity?: string;
  /** 책상 스탠드 켜짐 = 집중 중 */
  lamp?: boolean;
  /** 스탠드를 켠 시각 (ms) → 머리 위 "N분" */
  sitSince?: number;
  /** 오늘의 계획 [완료, 전체] */
  plan?: [number, number];
  /** 오늘의 바람 (창밖 풍등) */
  wish?: string;
  /** 모자 키 */
  hat?: string;
  /** 책상 소품 키 */
  props?: string[];
  /** 누가 건넨 커피 (있으면 책상에 테이크아웃 컵) */
  cup?: string;
}

export interface RemoteAvatar extends AvatarState {
  id: string;
  /** 보간용 목표 위치 */
  tx: number;
  ty: number;
  moving: boolean;
  npc?: boolean;
  /** NPC 길찾기 경로 (월드 px) */
  path?: { x: number; y: number }[];
  /** 잠깐 머리 위에 뜨는 이모트 (👋 인사 · 🙇 꾸벅 · 🙆 기지개) */
  emote?: string;
  emoteUntil?: number;
  /** 마지막으로 점프한 시각 (ms) */
  jumpAt?: number;
}

/** 인사 · 쪽지 (실시간 전송만, 저장 안 함) */
export interface SocialEvent {
  id: string;
  kind: "wave" | "bow" | "note" | "stretch" | "coffee" | "poke" | "jump";
  from: string;
  fromName: string;
  /** null = 방 전체 */
  to: string | null;
  text?: string;
  at: number;
}

export type Dir = "down" | "up" | "left" | "right";

export type ThemeKey = "forest" | "night";
