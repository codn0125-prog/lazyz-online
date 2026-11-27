import {
  CHECKIN_PENALTY,
  DEPOSIT as LAZY_DEPOSIT,
  type CheckinStatus,
  type LazyCheckin,
  type StatusBadge,
} from "./types";

/* --- KST 시간 유틸 ------------------------------------------------------ */

const KST_OFFSET_MS = 9 * 60 * 60 * 1000;

export interface KstClock {
  date: string; // YYYY-MM-DD
  hours: number;
  minutes: number;
  seconds: number;
  /** 자정 이후 초 */
  secOfDay: number;
  /** 0=일 ~ 6=토 */
  weekday: number;
}

export function kst(now: Date = new Date()): KstClock {
  const shifted = new Date(now.getTime() + KST_OFFSET_MS);
  const hours = shifted.getUTCHours();
  const minutes = shifted.getUTCMinutes();
  const seconds = shifted.getUTCSeconds();
  return {
    date: shifted.toISOString().slice(0, 10),
    hours,
    minutes,
    seconds,
    secOfDay: hours * 3600 + minutes * 60 + seconds,
    weekday: shifted.getUTCDay(),
  };
}

export function hhmmToMin(hhmm: string) {
  const [h, m] = hhmm.split(":").map((v) => Number(v));
  return (h || 0) * 60 + (m || 0);
}

export function fmtClock(sec: number) {
  const s = Math.max(0, Math.floor(sec));
  const mm = Math.floor(s / 60);
  const ss = s % 60;
  return `${String(mm).padStart(2, "0")}:${String(ss).padStart(2, "0")}`;
}

/* --- 출석 판정 (DB 트리거와 동일 규칙) ---------------------------------- */

/** 분 단위 내림 기준. 10:30:59 → 출석, 10:31:00 → 지각1 */
export function judgeCheckin(clock: KstClock, startTime = "10:30"): CheckinStatus {
  const diff = clock.hours * 60 + clock.minutes - hhmmToMin(startTime);
  if (diff <= 0) return "present";
  if (diff <= 10) return "late1";
  if (diff <= 30) return "late2";
  if (diff <= 60) return "late3";
  return "absent";
}

/* --- 뽀모도로 일정 ------------------------------------------------------ */

export interface Phase {
  key: "before" | "setup" | "roll" | "p1" | "break" | "p2" | "proof" | "after";
  label: string;
  /** 시작 기준 오프셋(분) */
  from: number;
  to: number;
  badge: StatusBadge;
}

/** start_time(10:30) 기준 상대 오프셋 */
export const PHASES: Phase[] = [
  { key: "setup", label: "입장 및 캠 세팅", from: -5, to: 0, badge: "break" },
  { key: "roll", label: "출석 마감", from: 0, to: 5, badge: "break" },
  { key: "p1", label: "1교시 · 50분 집중", from: 5, to: 55, badge: "focus" },
  { key: "break", label: "휴식 · 10분", from: 55, to: 65, badge: "break" },
  { key: "p2", label: "2교시 · 50분 집중", from: 65, to: 115, badge: "focus" },
  { key: "proof", label: "마무리 인증", from: 115, to: 120, badge: "done" },
];

export const COMPLETE_OPEN_OFFSET = 115; // 12:25

export interface PhaseNow {
  phase: Phase;
  /** 현재 단계 남은 초 */
  remainSec: number;
  /** 현재 단계 진행률 0~1 */
  progress: number;
  /** 시작 기준 경과 초 (음수 가능) */
  offsetSec: number;
}

export function currentPhase(clock: KstClock, startTime = "10:30"): PhaseNow {
  const startSec = hhmmToMin(startTime) * 60;
  const offsetSec = clock.secOfDay - startSec;
  const first = PHASES[0];
  const last = PHASES[PHASES.length - 1];
  if (offsetSec < first.from * 60) {
    return {
      phase: { key: "before", label: "오픈 전", from: -24 * 60, to: first.from, badge: "break" },
      remainSec: first.from * 60 - offsetSec,
      progress: 0,
      offsetSec,
    };
  }
  if (offsetSec >= last.to * 60) {
    return {
      phase: { key: "after", label: "오늘 세션 종료", from: last.to, to: 24 * 60, badge: "done" },
      remainSec: 0,
      progress: 1,
      offsetSec,
    };
  }
  const phase = PHASES.find((p) => offsetSec >= p.from * 60 && offsetSec < p.to * 60) ?? last;
  const span = (phase.to - phase.from) * 60;
  const elapsed = offsetSec - phase.from * 60;
  return { phase, remainSec: span - elapsed, progress: elapsed / span, offsetSec };
}

export function phaseClock(offsetMin: number, startTime = "10:30") {
  const total = hhmmToMin(startTime) + offsetMin;
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}


/* --- 주간 정산 ---------------------------------------------------------- */

export const WEEKDAY_LABEL = ["월", "화", "수", "목", "금"];

function addDays(isoDate: string, days: number) {
  const d = new Date(`${isoDate}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** 해당 날짜가 속한 주의 월~금 날짜 */
export function weekDates(isoDate: string) {
  const d = new Date(`${isoDate}T00:00:00Z`);
  const dow = d.getUTCDay(); // 0=일
  const monday = addDays(isoDate, dow === 0 ? -6 : 1 - dow);
  return [0, 1, 2, 3, 4].map((i) => addDays(monday, i));
}

export function shiftWeek(isoDate: string, weeks: number) {
  return addDays(weekDates(isoDate)[0], weeks * 7);
}

export type SettleCell = CheckinStatus | "pending";

export interface SettleRow {
  name: string;
  cells: SettleCell[];
  totalPenalty: number;
  /** 예치금에서 실제 차감되는 금액 (예치금 한도) */
  deducted: number;
  refund: number;
  perfect: boolean;
  bonus: number;
  payout: number;
}

export interface Settlement {
  dates: string[];
  rows: SettleRow[];
  pool: number;
  perfectCount: number;
  bonusEach: number;
  remainder: number;
}

/**
 * 월~금 출석 기록으로 정산.
 * - 지나간 날의 미출석은 불참(10,000원)으로 계산
 * - 오늘은 11:31(KST) 이후에만 미출석을 불참 처리
 * - 환급 예정액 = 10,000 - 지각비 (0원 미만은 0원)
 * - 개근 보너스 = 환급 차감 합계 ÷ 개근자 수 (원 단위 내림)
 */
export function settleWeek(
  checkins: LazyCheckin[],
  anyDateInWeek: string,
  now: Date = new Date(),
  startTime = "10:30"
): Settlement {
  const dates = weekDates(anyDateInWeek);
  return settleDates(checkins, dates, now, startTime);
}

export function settleDates(
  checkins: LazyCheckin[],
  dates: string[],
  now: Date = new Date(),
  startTime = "10:30",
  /** 기록이 없어도 행을 만들 이름 (예: 나) */
  ensureNames: string[] = []
): Settlement {
  const clock = kst(now);
  const absentCutoff = hhmmToMin(startTime) + 61; // 11:31
  const nowMin = clock.hours * 60 + clock.minutes;

  const byName = new Map<string, Map<string, LazyCheckin>>();
  for (const n of ensureNames) if (n.trim()) byName.set(n.trim(), new Map());
  for (const c of checkins) {
    if (!dates.includes(c.date)) continue;
    const name = c.user_name.trim();
    if (!byName.has(name)) byName.set(name, new Map());
    byName.get(name)!.set(c.date, c);
  }

  const rows: SettleRow[] = [...byName.entries()]
    .sort(([a], [b]) => a.localeCompare(b, "ko"))
    .map(([name, days]) => {
      const cells: SettleCell[] = dates.map((date) => {
        const hit = days.get(date);
        if (hit) return hit.status;
        if (date < clock.date) return "absent";
        if (date === clock.date && nowMin >= absentCutoff) return "absent";
        return "pending";
      });
      const totalPenalty = cells.reduce(
        (sum, c) => sum + (c === "pending" ? 0 : CHECKIN_PENALTY[c]),
        0
      );
      const deducted = Math.min(totalPenalty, LAZY_DEPOSIT);
      const decided = cells.filter((c) => c !== "pending");
      const perfect = decided.length > 0 && decided.every((c) => c === "present");
      return {
        name,
        cells,
        totalPenalty,
        deducted,
        refund: LAZY_DEPOSIT - deducted,
        perfect,
        bonus: 0,
        payout: 0,
      };
    });

  const pool = rows.reduce((sum, r) => sum + r.deducted, 0);
  const perfectCount = rows.filter((r) => r.perfect).length;
  const bonusEach = perfectCount > 0 ? Math.floor(pool / perfectCount) : 0;
  const remainder = perfectCount > 0 ? pool - bonusEach * perfectCount : pool;

  for (const r of rows) {
    r.bonus = r.perfect ? bonusEach : 0;
    r.payout = r.refund + r.bonus;
  }

  return { dates, rows, pool, perfectCount, bonusEach, remainder };
}

const CELL_CSV: Record<SettleCell, string> = {
  present: "출석",
  late1: "지각1(3천)",
  late2: "지각2(4천)",
  late3: "지각3(5천)",
  absent: "불참(1만)",
  pending: "-",
};

export function settlementCsv(s: Settlement) {
  const head = [
    "닉네임",
    ...s.dates.map((d, i) => `${WEEKDAY_LABEL[i]}(${d.slice(5)})`),
    "총 지각비",
    "예치금 차감",
    "환급 예정액",
    "개근",
    "개근 보너스",
    "최종 지급액",
  ];
  const lines = s.rows.map((r) => [
    r.name,
    ...r.cells.map((c) => CELL_CSV[c]),
    r.totalPenalty,
    r.deducted,
    r.refund,
    r.perfect ? "O" : "",
    r.bonus,
    r.payout,
  ]);
  lines.push([]);
  lines.push(["차감 합계(보너스 풀)", s.pool]);
  lines.push(["개근자 수", s.perfectCount]);
  lines.push(["1인당 보너스", s.bonusEach]);
  lines.push(["단수(운영비 이월)", s.remainder]);
  const esc = (v: unknown) => {
    const str = String(v ?? "");
    return /[",\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
  };
  return [head, ...lines].map((row) => row.map(esc).join(",")).join("\n");
}

export function downloadText(text: string, fileName: string, mime = "text/csv;charset=utf-8") {
  // 엑셀 한글 깨짐 방지 BOM
  const blob = new Blob(["﻿", text], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 2000);
}
