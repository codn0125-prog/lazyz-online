"use client";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { useCallback, useEffect, useState } from "react";
import { judgeCheckin, kst, weekDates } from "./time";
import { CHECKIN_PENALTY, type CheckinStatus, type LazyCheckin, type LazyRoom } from "./types";

/* --- Supabase (키 없으면 null → 데모 모드) ------------------------------------ */

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const SUPABASE_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";
export const isSupabaseConfigured = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);
const DEMO_ADMIN_PIN = process.env.NEXT_PUBLIC_DEMO_ADMIN_PIN || "0000";

let client: SupabaseClient | null | undefined;

export function getSupabase(): SupabaseClient | null {
  if (client !== undefined) return client;
  if (typeof window === "undefined" || !isSupabaseConfigured) return (client = null);
  try {
    client = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: { persistSession: false },
      realtime: { params: { eventsPerSecond: 12 } },
    });
  } catch {
    client = null;
  }
  return client;
}

/* --- localStorage 유틸 --------------------------------------------------------- */

const LS = {
  checkins: "lazyz-online-checkins-v1",
  rooms: "lazyz-online-rooms-v1",
  me: "lazyz-online-me-v1",
  prefs: "lazyz-online-prefs-v1",
};

function readLs<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeLs(key: string, value: unknown) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* ignore */
  }
}

/* --- 내 프로필 / 환경설정 ------------------------------------------------------ */

export interface MeProfile {
  userName: string;
  todoText: string;
  color: number;
}

export function loadMe(): MeProfile {
  return readLs<MeProfile>(LS.me, { userName: "", todoText: "", color: Math.floor(Math.random() * 6) });
}
export function saveMe(me: MeProfile) {
  writeLs(LS.me, me);
}

export interface Prefs {
  theme: "forest" | "night";
  sound: "off" | "rain" | "fire" | "lofi";
  volume: number;
  /** 맵 보기: 3D(기본) 또는 가벼운 2D */
  view: "3d" | "2d";
  /** 3D 창밖 시간대 */
  tod: "real" | "morning" | "day" | "sunset" | "evening" | "night";
  /** 3D 날씨 */
  weather: "clear" | "rain" | "snow";
  /** 절전 모드: 3D 해상도·그림자·조명 줄이기 */
  powerSave: boolean;
}
export const DEFAULT_PREFS: Prefs = {
  theme: "forest",
  sound: "off",
  volume: 0.5,
  view: "3d",
  tod: "real",
  weather: "clear",
  powerSave: false,
};
export function loadPrefs(): Prefs {
  return { ...DEFAULT_PREFS, ...readLs<Partial<Prefs>>(LS.prefs, {}) };
}
export function savePrefs(p: Prefs) {
  writeLs(LS.prefs, p);
}

/* --- 시간 (데모 모드에서 교시 수동 전환) ---------------------------------------- */

export function useNow(tickMs = 1000) {
  const [offset, setOffset] = useState(0);
  const [now, setNow] = useState<Date | null>(null);

  const setSim = useCallback((hhmmss: string | null) => {
    if (!hhmmss) {
      setOffset(0);
      return;
    }
    const [h, m, s] = hhmmss.split(":").map(Number);
    const target = h * 3600 + m * 60 + (s || 0);
    setOffset((target - kst().secOfDay) * 1000);
  }, []);

  useEffect(() => {
    const t = new URLSearchParams(window.location.search).get("t");
    if (t && /^\d{1,2}:\d{2}(:\d{2})?$/.test(t)) setSim(t);
  }, [setSim]);

  useEffect(() => {
    const update = () => setNow(new Date(Date.now() + offset));
    update();
    const id = window.setInterval(update, tickMs);
    return () => window.clearInterval(id);
  }, [offset, tickMs]);

  return { now, simulated: offset !== 0, setSim };
}

/* --- 기수(방) ------------------------------------------------------------------ */

function defaultRoom(): LazyRoom {
  return {
    id: "demo-room-1",
    title: "게으른즈 온라인 1기",
    meet_url: process.env.NEXT_PUBLIC_MEET_URL || "https://meet.google.com/",
    start_time: "10:30",
    start_date: weekDates(kst().date)[0],
    is_active: true,
  };
}

function normRoom(r: LazyRoom): LazyRoom {
  return { ...r, start_time: String(r.start_time ?? "10:30").slice(0, 5) };
}

function localRooms(): LazyRoom[] {
  const rooms = readLs<LazyRoom[]>(LS.rooms, []);
  return rooms.length ? rooms : [defaultRoom()];
}

export async function fetchActiveRoom(): Promise<LazyRoom> {
  const sb = getSupabase();
  if (!sb) return localRooms().find((r) => r.is_active) ?? localRooms()[0];
  const { data } = await sb
    .from("lazy_rooms")
    .select("id,title,meet_url,start_time,start_date,is_active")
    .eq("is_active", true)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  return data ? normRoom(data as LazyRoom) : defaultRoom();
}

export async function fetchRooms(): Promise<LazyRoom[]> {
  const sb = getSupabase();
  if (!sb) return localRooms();
  const { data } = await sb
    .from("lazy_rooms")
    .select("id,title,meet_url,start_time,start_date,is_active")
    .order("created_at", { ascending: false });
  return ((data ?? []) as LazyRoom[]).map(normRoom);
}

/** 기수 5일(월~금). start_date 가 없으면 오늘이 속한 주 */
export function cohortDates(room: LazyRoom | null, today: string) {
  return weekDates(room?.start_date || today);
}

/* --- 호스트 ---------------------------------------------------------------------- */

export async function adminVerify(pin: string): Promise<boolean> {
  const sb = getSupabase();
  if (!sb) return pin === DEMO_ADMIN_PIN;
  const { data, error } = await sb.rpc("lazy_admin_verify", { p_pin: pin });
  return !error && data === true;
}

export async function adminSaveRoom(
  pin: string,
  room: Omit<LazyRoom, "id" | "is_active"> & { id: string | null },
  activate: boolean
): Promise<{ ok: true; room: LazyRoom } | { ok: false; message: string }> {
  const sb = getSupabase();
  if (!sb) {
    if (pin !== DEMO_ADMIN_PIN) return { ok: false, message: "PIN이 올바르지 않아요" };
    const rooms = localRooms();
    const saved: LazyRoom = {
      ...room,
      id: room.id ?? `demo-room-${Date.now()}`,
      is_active: activate || (rooms.find((r) => r.id === room.id)?.is_active ?? false),
    };
    let next = room.id ? rooms.map((r) => (r.id === room.id ? saved : r)) : [saved, ...rooms];
    if (activate) next = next.map((r) => ({ ...r, is_active: r.id === saved.id }));
    writeLs(LS.rooms, next);
    return { ok: true, room: saved };
  }
  const { data, error } = await sb.rpc("lazy_admin_save_room", {
    p_pin: pin,
    p_id: room.id,
    p_title: room.title,
    p_meet_url: room.meet_url ?? "",
    p_start_date: room.start_date,
    p_start_time: room.start_time,
    p_activate: activate,
  });
  if (error) return { ok: false, message: error.message };
  return { ok: true, room: normRoom(data as LazyRoom) };
}

/* --- 출석 ---------------------------------------------------------------------- */

export async function fetchMyCheckin(room: LazyRoom, userName: string, date: string) {
  const name = userName.trim();
  if (!name) return null;
  const sb = getSupabase();
  if (!sb) {
    return (
      readLs<LazyCheckin[]>(LS.checkins, []).find(
        (c) => c.room_id === room.id && c.user_name === name && c.date === date
      ) ?? null
    );
  }
  const { data } = await sb
    .from("lazy_checkins")
    .select("*")
    .eq("room_id", room.id)
    .eq("user_name", name)
    .eq("date", date)
    .maybeSingle();
  return (data as LazyCheckin) ?? null;
}

export type CheckinResult =
  | { ok: true; checkin: LazyCheckin; already: boolean }
  | { ok: false; message: string };

/* --- 닉네임 비밀번호 (숫자 4자리) --------------------------------------------------- */

const PIN_LS = "lazyz-online-member-pin";
const DEMO_MEMBERS_LS = "lazyz-online-demo-members";

/** 이 기기에 기억해 둔 내 닉네임 비밀번호 */
export function loadMemberPin(name: string): string {
  const saved = readLs<{ name: string; pin: string } | null>(PIN_LS, null);
  return saved && saved.name === name.trim() ? saved.pin : "";
}
export function saveMemberPin(name: string, pin: string) {
  writeLs(PIN_LS, { name: name.trim(), pin });
}

/** 이 닉네임에 이미 비밀번호가 있는지 */
export async function memberExists(name: string): Promise<boolean> {
  const n = name.trim();
  if (!n) return false;
  const sb = getSupabase();
  if (!sb) return n in readLs<Record<string, string>>(DEMO_MEMBERS_LS, {});
  const { data } = await sb.rpc("lazy_member_exists", { p_name: n });
  return !!data;
}

/** 호스트: 닉네임 비밀번호 초기화 */
export async function adminResetMember(pin: string, name: string): Promise<boolean> {
  const sb = getSupabase();
  if (!sb) {
    const m = readLs<Record<string, string>>(DEMO_MEMBERS_LS, {});
    const had = name.trim() in m;
    delete m[name.trim()];
    writeLs(DEMO_MEMBERS_LS, m);
    return had;
  }
  const { data, error } = await sb.rpc("lazy_admin_reset_member", { p_pin: pin, p_name: name.trim() });
  return !error && !!data;
}

function demoPinOk(name: string, pin: string) {
  const m = readLs<Record<string, string>>(DEMO_MEMBERS_LS, {});
  if (!(name in m)) {
    writeLs(DEMO_MEMBERS_LS, { ...m, [name]: pin });
    return true;
  }
  return m[name] === pin;
}

const WRONG_PIN = "닉네임 비밀번호가 달라요. 처음 쓰는 닉네임이라면 이미 다른 사람이 쓰고 있는 이름이에요";

export async function createCheckin(
  room: LazyRoom,
  userName: string,
  todoText: string,
  now: Date,
  pin: string
): Promise<CheckinResult> {
  const name = userName.trim();
  const todo = todoText.trim().slice(0, 80);
  if (!name) return { ok: false, message: "닉네임을 입력해 주세요" };
  if (!todo) return { ok: false, message: "오늘 할 일 1줄을 적어 주세요" };
  if (!/^[0-9]{4}$/.test(pin)) return { ok: false, message: "닉네임 비밀번호(숫자 4자리)를 적어 주세요" };

  const sb = getSupabase();
  if (!sb) {
    if (!demoPinOk(name, pin)) return { ok: false, message: WRONG_PIN };
    const clock = kst(now);
    const list = readLs<LazyCheckin[]>(LS.checkins, []);
    const exist = list.find((c) => c.room_id === room.id && c.user_name === name && c.date === clock.date);
    if (exist) return { ok: true, checkin: exist, already: true };
    const status: CheckinStatus = judgeCheckin(clock, room.start_time);
    const checkin: LazyCheckin = {
      id: `local-${Date.now()}`,
      room_id: room.id,
      user_name: name,
      date: clock.date,
      checked_at: now.toISOString(),
      todo_text: todo,
      is_completed: false,
      status,
      penalty_amount: CHECKIN_PENALTY[status],
    };
    writeLs(LS.checkins, [...list, checkin]);
    return { ok: true, checkin, already: false };
  }

  // 비밀번호 확인 + 판정(서버 시간)은 DB 함수가 해요
  const started = Date.now();
  const { data, error } = await sb.rpc("lazy_checkin", { p_room: room.id, p_name: name, p_pin: pin, p_todo: todo });
  if (error) return { ok: false, message: error.message.includes("잠겼") ? error.message : `출석 저장 실패: ${error.message}` };
  const row = data as LazyCheckin | null;
  if (!row || !row.id) return { ok: false, message: WRONG_PIN };
  const already = new Date(row.checked_at).getTime() < started - 15000;
  return { ok: true, checkin: row, already };
}

export async function completeCheckin(checkin: LazyCheckin, pin: string): Promise<CheckinResult> {
  const sb = getSupabase();
  if (!sb) {
    if (!demoPinOk(checkin.user_name, pin)) return { ok: false, message: WRONG_PIN };
    const list = readLs<LazyCheckin[]>(LS.checkins, []);
    writeLs(
      LS.checkins,
      list.map((c) => (c.id === checkin.id ? { ...c, is_completed: true } : c))
    );
    return { ok: true, checkin: { ...checkin, is_completed: true }, already: false };
  }
  const { data, error } = await sb.rpc("lazy_checkin_update", { p_id: checkin.id, p_pin: pin, p_todo: null, p_complete: true });
  if (error) return { ok: false, message: error.message };
  const row = data as LazyCheckin | null;
  if (!row || !row.id) return { ok: false, message: WRONG_PIN };
  return { ok: true, checkin: row, already: false };
}

export async function fetchCheckins(roomId: string | null, dates: string[]): Promise<LazyCheckin[]> {
  const sb = getSupabase();
  if (!sb) {
    return readLs<LazyCheckin[]>(LS.checkins, [])
      .filter((c) => dates.includes(c.date) && (!roomId || c.room_id === roomId))
      .sort((a, b) => a.checked_at.localeCompare(b.checked_at));
  }
  let q = sb
    .from("lazy_checkins")
    .select("*")
    .gte("date", dates[0])
    .lte("date", dates[dates.length - 1])
    .order("checked_at", { ascending: true });
  if (roomId) q = q.eq("room_id", roomId);
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  return ((data ?? []) as LazyCheckin[]).filter((c) => dates.includes(c.date));
}

/** 데모 모드: 정산 확인용 샘플 기록 (기존 실제 기록은 유지) */
export function seedDemo(roomId: string, dates: string[]) {
  const today = kst().date;
  const plan: Record<string, CheckinStatus[]> = {
    느림보곰: ["present", "present", "present", "present", "present"],
    새벽고양이: ["present", "late1", "present", "present", "present"],
    차분한여우: ["present", "present", "present", "present", "present"],
    졸린판다: ["late2", "present", "late3", "present", "present"],
    부지런토끼: ["present", "present", "present", "present", "present"],
    늦잠펭귄: ["absent", "present", "late1", "present", "present"],
  };
  const todos = ["자소서 2개 마무리", "토익 RC 파트5", "포트폴리오 정리", "블로그 글 1편", "강의 3개 듣기", "이력서 업데이트"];
  const rest = readLs<LazyCheckin[]>(LS.checkins, []).filter((c) => !c.id.startsWith("demo-"));
  const taken = new Set(rest.map((c) => `${c.room_id}|${c.user_name}|${c.date}`));
  const seeded: LazyCheckin[] = [];
  Object.entries(plan).forEach(([name, statuses], n) => {
    statuses.forEach((status, i) => {
      const date = dates[i];
      if (!date || date > today || status === "absent") return;
      if (taken.has(`${roomId}|${name}|${date}`)) return;
      const minute = { present: 25 + n, late1: 35, late2: 50, late3: 70, absent: 95 }[status];
      const hh = 10 + Math.floor(minute / 60);
      const mm = minute % 60;
      seeded.push({
        id: `demo-${name}-${date}`,
        room_id: roomId,
        user_name: name,
        date,
        checked_at: new Date(`${date}T${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}:00+09:00`).toISOString(),
        todo_text: todos[n],
        is_completed: date < today,
        status,
        penalty_amount: CHECKIN_PENALTY[status],
      });
    });
  });
  writeLs(LS.checkins, [...rest, ...seeded]);
}
