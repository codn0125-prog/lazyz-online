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
}

export type Dir = "down" | "up" | "left" | "right";

export type ThemeKey = "forest" | "night";
