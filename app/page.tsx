"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ControlBar } from "@/components/ControlBar";
import { Modal } from "@/components/Modal";
import { useToast } from "@/components/Toast";
import { WorldCanvas, type MeAvatar } from "@/components/WorldCanvas";
import dynamic from "next/dynamic";
import { Loading3D } from "@/components/World3DLoading";
import { RoomTabs, type PersonRow } from "@/components/RoomTabs";
import { lowEndDevice, ThreeBoundary, webglAvailable } from "@/components/ThreeBoundary";
import { Community } from "@/components/Community";
import { MyDay } from "@/components/MyDay";
import { FocusMode } from "@/components/FocusMode";
import { PhotoPrompt } from "@/components/PhotoPrompt";
import { photoPromptedToday } from "@/lib/board";
import { NOTICES } from "@/lib/board";
import { fetchRoomNote, loadLife, planFor, saveLife, SOUVENIR_MIN, EMPTY_LIFE, type Life, type RoomNote } from "@/lib/social";
import type { SocialEvent } from "@/lib/types";

const World3D = dynamic(() => import("@/components/World3D"), {
  ssr: false,
  loading: () => (
    <div className="relative h-[520px] w-full overflow-hidden rounded-[10px]">
      <Loading3D />
    </div>
  ),
});
import {
  cohortDates,
  completeCheckin,
  createCheckin,
  fetchActiveRoom,
  fetchCheckins,
  fetchMyCheckin,
  isSupabaseConfigured,
  loadMe,
  loadPrefs,
  loadMemberPin,
  memberExists,
  saveMemberPin,
  DEFAULT_PREFS,
  saveMe,
  savePrefs,
  useNow,
  type MeProfile,
  type Prefs,
} from "@/lib/data";
import { AVATAR_COLORS } from "@/lib/draw";
import { EMOTE, usePresence } from "@/lib/presence";
import { saveLazyCard } from "@/lib/share-card";
import { playSound, setVolume } from "@/lib/sound";
import {
  COMPLETE_OPEN_OFFSET,
  currentPhase,
  hhmmToMin,
  judgeCheckin,
  kst,
  PHASES,
  phaseClock,
  settleDates,
  WEEKDAY_LABEL,
  type SettleCell,
} from "@/lib/time";
import {
  CHECKIN_LABEL,
  CHECKIN_PENALTY,
  DEPOSIT,
  type AvatarState,
  type CheckinStatus,
  type LazyCheckin,
  type LazyRoom,
  type StatusBadge,
} from "@/lib/types";
import { cn, won } from "@/lib/utils";

const statusTone: Record<CheckinStatus, string> = {
  present: "bg-mint-soft text-mint-deep",
  late1: "bg-[#FFF6DD] text-[#9A6C00]",
  late2: "bg-[#FFEFC7] text-[#8A6100]",
  late3: "bg-[#FFE2B8] text-[#8A5300]",
  absent: "bg-[#FFD3BD] text-[#A63A22]",
};

const cellView: Record<SettleCell, { label: string; cls: string }> = {
  present: { label: "✓", cls: "bg-mint-soft text-mint-deep" },
  late1: { label: "3", cls: "bg-[#FFF6DD] text-[#9A6C00]" },
  late2: { label: "4", cls: "bg-[#FFEFC7] text-[#8A6100]" },
  late3: { label: "5", cls: "bg-[#FFE2B8] text-[#8A5300]" },
  absent: { label: "✕", cls: "bg-[#FFD3BD] text-[#A63A22]" },
  pending: { label: "", cls: "bg-[#F4EAD9] text-[#C4B49C]" },
};

function hhmm(iso: string) {
  const c = kst(new Date(iso));
  return `${String(c.hours).padStart(2, "0")}:${String(c.minutes).padStart(2, "0")}`;
}

function WorldView({ mode, onFail, ...props }: { mode: Prefs["view"]; onFail: () => void } & Parameters<typeof WorldCanvas>[0]) {
  if (mode === "2d") return <WorldCanvas {...props} />;
  return (
    <ThreeBoundary fallback={<WorldCanvas {...props} />} onFail={onFail}>
      <World3D {...props} />
    </ThreeBoundary>
  );
}

export default function RoomPage() {
  const toast = useToast();
  const { now, simulated, setSim } = useNow();
  const [prefs, setPrefs] = useState<Prefs>(DEFAULT_PREFS);
  const [profile, setProfile] = useState<MeProfile>({ userName: "", todoText: "", color: 0 });
  const [entered, setEntered] = useState(false);
  const [seatIndex, setSeatIndex] = useState(-1);
  const [room, setRoom] = useState<LazyRoom | null>(null);
  const [checkin, setCheckin] = useState<LazyCheckin | null>(null);
  const [records, setRecords] = useState<LazyCheckin[]>([]);
  const [busy, setBusy] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [boardOpen, setBoardOpen] = useState(false);
  const [hostOpen, setHostOpen] = useState(false);
  const [demoControls, setDemoControls] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null);
  /* 작업실 생활 (공부 기록·계획·꾸미기) */
  const [life, setLifeState] = useState<Life>(EMPTY_LIFE);
  const setLife = useCallback((l: Life) => {
    setLifeState(l);
    saveLife(l);
  }, []);
  const [lamp, setLamp] = useState(false);
  const [sitSince, setSitSince] = useState<number | null>(null);
  const [myEmote, setMyEmote] = useState<{ e: string; until: number } | null>(null);
  const [inbox, setInbox] = useState<SocialEvent[]>([]);
  const [unread, setUnread] = useState(0);
  const [pickId, setPickId] = useState<string | null>(null);
  const [dm, setDm] = useState("");
  const [roomNote, setRoomNote] = useState<RoomNote | null>(null);
  const [inviter, setInviter] = useState<string | null>(null);
  const [cup, setCup] = useState<{ from: string; until: number } | null>(null);
  const [pin, setPin] = useState("");
  const [focusOpen, setFocusOpen] = useState(false);
  /** 맵 안 "출석" 탭 열기 요청 (휴대폰) */
  const [checkinReq, setCheckinReq] = useState(0);
  const [photoSeat, setPhotoSeat] = useState<string | null>(null);
  /* 넓은 화면(1024px~)이면 출석 카드는 오른쪽, 좁으면 맵 위 */
  const [wide, setWide] = useState(true);
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1024px)");
    const on = () => setWide(mq.matches);
    on();
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  const [nameTaken, setNameTaken] = useState<boolean | null>(null);
  const [boardKey, setBoardKey] = useState(0);
  const [guideOpen, setGuideOpen] = useState(false);
  const [notifyOn, setNotifyOn] = useState(false);

  const clock = now ? kst(now) : null;
  const today = clock?.date ?? "";
  const startTime = room?.start_time ?? "10:30";
  const phaseNow = clock ? currentPhase(clock, startTime) : null;
  const completeOpen = clock ? clock.hours * 60 + clock.minutes >= hhmmToMin(startTime) + COMPLETE_OPEN_OFFSET : false;
  const dates = useMemo(() => (today ? cohortDates(room, today) : []), [room, today]);

  /* 초기 로드 */
  useEffect(() => {
    const me = loadMe();
    setProfile(me);
    setEntered(Boolean(me.userName.trim()));
    {
      const p = loadPrefs();
      let chosen = false;
      try {
        chosen = "view" in JSON.parse(window.localStorage.getItem("lazyz-online-prefs-v1") ?? "{}");
      } catch {
        /* ignore */
      }
      // 3D 를 못 쓰는 기기는 2D 로, 저사양 기기는 처음에만 2D 로
      if (p.view === "3d" && (!webglAvailable() || (!chosen && lowEndDevice()))) p.view = "2d";
      setPrefs(p);
    }
    setLifeState(loadLife());
    const by = new URLSearchParams(window.location.search).get("by");
    if (by && by !== me.userName) setInviter(by.slice(0, 20));
    setDemoControls(!isSupabaseConfigured || new URLSearchParams(window.location.search).has("demo"));
    fetchActiveRoom()
      .then(async (r) => {
        setRoom(r);
        if (me.userName) {
          const found = await fetchMyCheckin(r, me.userName, kst().date);
          if (found) setCheckin(found);
        }
      })
      .finally(() => setLoaded(true));
  }, []);

  useEffect(() => {
    if (loaded) saveMe(profile);
  }, [profile, loaded]);

  /* 사운드 */
  useEffect(() => {
    if (!loaded) return;
    savePrefs(prefs);
  }, [prefs, loaded]);
  const soundRef = useRef<Prefs["sound"]>("off");
  function changePrefs(next: Prefs) {
    if (next.sound !== soundRef.current) {
      playSound(next.sound, next.volume);
      soundRef.current = next.sound;
    } else if (next.volume !== prefs.volume) {
      setVolume(next.volume);
    }
    setPrefs(next);
  }
  useEffect(() => () => playSound("off", 0), []);

  /* 기수 기록 (출석부·내 보증금·랭킹) */
  const refresh = useCallback(() => {
    if (!room || !dates.length) return;
    fetchCheckins(room.id, dates)
      .then(setRecords)
      .catch(() => {});
  }, [room, dates]);
  useEffect(() => {
    refresh();
    const id = window.setInterval(refresh, 20000);
    return () => window.clearInterval(id);
  }, [refresh]);

  const todayBoard = records.filter((r) => r.date === today);
  const settle = useMemo(
    () => (dates.length ? settleDates(records, dates, now ?? new Date(), startTime) : null),
    [records, dates, now, startTime]
  );
  const myRow = useMemo(() => {
    const name = profile.userName.trim();
    if (!name || !dates.length) return undefined;
    const mine = records.filter((r) => r.user_name === name);
    return settleDates(mine, dates, now ?? new Date(), startTime, [name]).rows[0];
  }, [records, dates, now, startTime, profile.userName]);

  /* 내 상태 → Presence */
  const badge: StatusBadge = checkin?.is_completed
    ? "done"
    : seatIndex >= 0 && seatIndex < 100 && phaseNow?.phase.badge === "focus"
      ? "focus"
      : "break";

  const myPlan = useMemo(() => planFor(life, today).filter((p) => p.text.trim()), [life, today]);
  const myWish = life.wishDate === today ? life.wish : "";

  const mineState: AvatarState | null = useMemo(() => {
    if (!entered || !profile.userName.trim()) return null;
    return {
      userName: profile.userName.trim(),
      seatIndex,
      statusBadge: badge,
      todoText: (checkin?.todo_text ?? profile.todoText).trim(),
      color: profile.color,
      x: 0,
      y: 0,
      dir: "up",
      activity: focusOpen ? "📵 폰 내려놓음" : life.activity,
      lamp,
      sitSince: lamp && sitSince ? sitSince : undefined,
      plan: myPlan.length ? ([myPlan.filter((p) => p.done).length, myPlan.length] as [number, number]) : undefined,
      wish: myWish || undefined,
      hat: life.hat,
      props: life.props,
      cup: cup && now && cup.until > now.getTime() ? cup.from : undefined,
    };
  }, [entered, profile.userName, profile.todoText, profile.color, seatIndex, badge, checkin?.todo_text, life.activity, focusOpen, lamp, sitSince, myPlan, myWish, life.hat, life.props, cup, now && cup ? now.getTime() > cup.until : false]);

  const onSocial = useCallback(
    (ev: SocialEvent) => {
      if (ev.kind === "note") {
        setInbox((l) => [ev, ...l].slice(0, 50));
        setUnread((n) => n + 1);
        toast(`✉️ ${ev.fromName}님 쪽지 · ${ev.text ?? ""}`, "info");
      } else if (ev.kind === "coffee") {
        setCup({ from: ev.fromName, until: Date.now() + 40 * 60000 });
        toast(`☕ ${ev.fromName}님이 커피를 건넸어요. 책상에 올려 뒀어요`);
      } else if (ev.kind === "poke") {
        ding();
        toast(`🔔 ${ev.fromName}님이 톡 깨웠어요. 졸지 말고 힘내요!`, "info");
      } else if (ev.kind === "wave") toast(`👋 ${ev.fromName}님이 ${ev.to ? "나에게" : ""} 손을 흔들었어요`, "info");
      else if (ev.kind === "bow") toast(`🙇 ${ev.fromName}님이 꾸벅 인사했어요`, "info");
      else toast(`🙆 ${ev.fromName}님이 기지개를 켜요 · 같이 몸 풀어요`, "info");
    },
    [toast]
  );
  const { clientId, remotesRef, version, connected, sendMove, sendSocial } = usePresence(mineState, !isSupabaseConfigured, onSocial);

  function social(kind: SocialEvent["kind"], to: string | null, text?: string) {
    if (!mineState) return;
    sendSocial(kind, to, text);
    if (kind !== "note") setMyEmote({ e: EMOTE[kind], until: Date.now() + 3200 });
    if (kind === "wave" && !to) toast("방 전체에 손을 흔들었어요 👋", "info");
    if (kind === "bow" && !to) toast("모두에게 꾸벅 인사했어요 🙇", "info");
  }

  /* 닉네임 비밀번호: 이 기기에 기억해 둔 번호 불러오기 + 이미 있는 닉네임인지 */
  useEffect(() => {
    const n = profile.userName.trim();
    setPin((p) => loadMemberPin(n) || (n ? p : ""));
    if (!n) return setNameTaken(null);
    const id = window.setTimeout(() => {
      void memberExists(n).then(setNameTaken);
    }, 400);
    return () => window.clearTimeout(id);
  }, [profile.userName]);

  /* 새로고침해도 30분 안이면 앉아 있던 자리로 */
  const restored = useRef(false);
  useEffect(() => {
    if (!restored.current) return;
    try {
      window.sessionStorage.setItem("lazyz-online-seat", JSON.stringify({ i: seatIndex, at: Date.now() }));
    } catch {
      /* ignore */
    }
  }, [seatIndex]);
  useEffect(() => {
    if (restored.current || !mineState || !clientId) return;
    restored.current = true;
    try {
      const saved = JSON.parse(window.sessionStorage.getItem("lazyz-online-seat") ?? "null") as { i: number; at: number } | null;
      if (saved && saved.i >= 0 && Date.now() - saved.at < 30 * 60000) {
        window.setTimeout(() => {
          const taken = [...remotesRef.current.values()].some((r) => r.seatIndex === saved.i);
          if (taken) return;
          setSeatIndex(saved.i);
          toast("다시 오셨네요. 앉아 있던 자리로 돌아왔어요 🪑", "info");
        }, 2500);
      }
    } catch {
      /* ignore */
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mineState?.userName, clientId]);

  /* 스탠드: 책상에 앉으면 켜지고, 일어나면 꺼져요 */
  useEffect(() => {
    if (seatIndex >= 0 && seatIndex < 100) {
      setLamp(true);
      setSitSince(Date.now());
    } else {
      setLamp(false);
      setSitSince(null);
    }
  }, [seatIndex]);

  /* 스탠드 켜고 앉은 1분마다 공부 기록 +1 · 20분이면 기념 소품 안내 */
  const lifeRef = useRef(life);
  lifeRef.current = life;

  /* 교시가 바뀌면 알림 (소리 + 브라우저 알림) */
  const phaseKey = phaseNow?.phase.key;
  const lastPhase = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (!phaseKey) return;
    const prev = lastPhase.current;
    lastPhase.current = phaseKey;
    if (!prev || prev === phaseKey) return;
    const label = phaseNow?.phase.label ?? "";
    chime();
    toast(`🔔 ${label} 시작!`, "info");
    if (notifyOn && typeof Notification !== "undefined" && Notification.permission === "granted") {
      try {
        new Notification("게으른즈 온라인", { body: `${label} 시작!` });
      } catch {
        /* ignore */
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phaseKey]);
  useEffect(() => {
    if (!lamp || !today) return;
    const id = window.setInterval(() => {
      const l = lifeRef.current;
      const todayMin = (l.log[today] ?? 0) + 1;
      const next: Life = { ...l, log: { ...l.log, [today]: todayMin } };
      if (todayMin >= SOUVENIR_MIN && l.souvenirDate !== today) {
        next.souvenirDate = today;
        toast(`🎁 오늘 ${SOUVENIR_MIN}분 앉았어요! 꾸미기에서 새 소품을 확인해 보세요`);
      }
      setLife(next);
    }, 60000);
    return () => window.clearInterval(id);
  }, [lamp, today, setLife, toast]);

  /* 이모트는 3초 뒤 사라져요 */
  useEffect(() => {
    if (!myEmote) return;
    const id = window.setTimeout(() => setMyEmote(null), Math.max(0, myEmote.until - Date.now()));
    return () => window.clearTimeout(id);
  }, [myEmote]);

  /* 입장하면 다른 사람이 남긴 한마디 하나 */
  useEffect(() => {
    if (!entered || !profile.userName) return;
    let alive = true;
    fetchRoomNote(room?.id ?? null, profile.userName).then((n) => alive && setRoomNote(n));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entered, room?.id]);

  // 자리 충돌: 같은 자리에 id 가 더 작은 실제 사용자가 있으면 내가 일어난다
  useEffect(() => {
    if (seatIndex < 0 || !clientId) return;
    for (const r of remotesRef.current.values()) {
      if (!r.npc && r.seatIndex === seatIndex && r.id < clientId) {
        setSeatIndex(-1);
        toast(`${r.userName}님이 먼저 앉았어요. 다른 자리를 골라 주세요`, "warn");
        return;
      }
    }
  }, [version, seatIndex, clientId, remotesRef, toast]);

  const onlineCount = remotesRef.current.size + (mineState ? 1 : 0);

  const nowMs = now?.getTime() ?? Date.now();
  const minutesOf = (since?: number) => (since ? Math.max(0, Math.floor((Date.now() - since) / 60000)) : null);
  const meAvatar: MeAvatar | null = mineState
    ? {
        userName: mineState.userName,
        color: mineState.color,
        badge,
        todo: mineState.todoText,
        activity: mineState.activity,
        minutes: minutesOf(mineState.sitSince),
        plan: mineState.plan,
        wish: mineState.wish,
        hat: mineState.hat,
        props: mineState.props,
        cup: mineState.cup,
        emote: myEmote && myEmote.until > nowMs ? myEmote.e : undefined,
      }
    : null;

  // 이 방 사람들 · 오늘 다 같이 모은 시간
  const people: PersonRow[] = useMemo(() => {
    const rows: PersonRow[] = [...remotesRef.current.values()].map((r) => ({
      id: r.id,
      name: r.userName,
      activity: r.activity ?? (r.statusBadge === "focus" ? "📚 공부" : "☕ 휴식"),
      minutes: minutesOf(r.sitSince),
      badge: r.statusBadge,
      isMe: false,
    }));
    if (meAvatar) rows.unshift({ id: "me", name: meAvatar.userName, activity: meAvatar.activity ?? "", minutes: meAvatar.minutes ?? null, badge, isMe: true });
    return rows.sort((a, b) => Number(b.isMe) - Number(a.isMe) || (b.minutes ?? -1) - (a.minutes ?? -1));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [version, nowMs, meAvatar?.userName, meAvatar?.minutes, meAvatar?.activity, badge]);
  const roomMinutes = people.reduce((a, p) => a + (p.minutes ?? 0), 0);
  const wishes = useMemo(() => {
    const w = [...remotesRef.current.values()].map((r) => r.wish).filter(Boolean) as string[];
    if (myWish) w.unshift(myWish);
    return w;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [version, myWish]);
  const picked = pickId ? remotesRef.current.get(pickId) ?? null : null;

  /* 액션 */
  function enter() {
    if (!profile.userName.trim()) {
      toast("닉네임을 적어 주세요", "warn");
      nameRef.current?.focus();
      return;
    }
    setEntered(true);
    toast("작업실에 들어왔어요 · 빈 책상을 눌러 앉아 보세요 🪑");
  }

  async function handleCheckin() {
    if (!room || !now || busy) return;
    setBusy(true);
    const res = await createCheckin(room, profile.userName, profile.todoText, now, pin);
    setBusy(false);
    if (!res.ok) {
      toast(res.message, "warn");
      return;
    }
    saveMemberPin(profile.userName, pin);
    setNameTaken(true);
    setCheckin(res.checkin);
    setEntered(true);
    refresh();
    const c = res.checkin;
    if (res.already) toast(`오늘은 이미 ${CHECKIN_LABEL[c.status]} 처리됐어요`, "info");
    else
      toast(
        c.status === "present"
          ? `출석 완료 · ${hhmm(c.checked_at)} 정시 🎉`
          : `${CHECKIN_LABEL[c.status]} · ${hhmm(c.checked_at)} · 지각비 ${won(c.penalty_amount)}`,
        c.status === "present" ? "ok" : "warn"
      );
  }

  /** 닉네임이 필요할 때: 넓은 화면은 오른쪽 출석 카드로, 좁은 화면은 맵 안 출석 탭을 열어요 */
  function askName() {
    toast("출석 카드에 닉네임을 적고 입장해 주세요", "info");
    if (wide) nameRef.current?.focus();
    else setCheckinReq((n) => n + 1);
  }

  /** 출석 시간대(시작 30분 전 ~ 불참 마감)에 책상에 앉으면 자동 출석. 처리했으면 true */
  function autoCheckinOnSit() {
    if (checkin || busy || !room || !clock) return false;
    const nowMin = clock.hours * 60 + clock.minutes;
    const st = hhmmToMin(startTime);
    if (!dates.includes(today) || nowMin < st - 30 || nowMin > st + 60) return false;
    if (!profile.todoText.trim()) {
      toast("앉았어요! 출석 카드에 오늘 할 일 1줄만 적으면 출석돼요", "info");
      if (!wide) setCheckinReq((n) => n + 1);
      else document.getElementById("todo")?.focus();
      return true;
    }
    if (!/^[0-9]{4}$/.test(pin)) {
      toast("앉았어요! 닉네임 비밀번호 4자리만 적으면 출석돼요", "info");
      if (!wide) setCheckinReq((n) => n + 1);
      else document.getElementById("mpin")?.focus();
      return true;
    }
    void handleCheckin();
    return true;
  }

  async function handleComplete() {
    if (!checkin || busy) return;
    if (!completeOpen) {
      toast("2교시가 끝난 뒤(12:25~) 완주 체크할 수 있어요", "info");
      return;
    }
    let p = pin || loadMemberPin(checkin.user_name);
    if (!p) p = (window.prompt("닉네임 비밀번호(숫자 4자리)를 적어 주세요") ?? "").trim();
    if (!p) return;
    setBusy(true);
    const res = await completeCheckin(checkin, p);
    setBusy(false);
    if (!res.ok) return toast(res.message, "warn");
    saveMemberPin(checkin.user_name, p);
    setCheckin(res.checkin);
    refresh();
    toast("오늘 2시간 완주! 🎉 인증샷을 저장해 보세요");
  }

  async function handleCard() {
    if (!checkin) return;
    const ok = await saveLazyCard({
      date: checkin.date,
      userName: checkin.user_name,
      todoText: checkin.todo_text ?? "",
      statusLabel: CHECKIN_LABEL[checkin.status],
      checkedAt: hhmm(checkin.checked_at),
      fileName: `lazyz-${checkin.date}-${checkin.user_name}.png`,
    });
    toast(ok ? "인증샷을 저장했어요 · 인스타 스토리에 올려 보세요" : "저장에 실패했어요", ok ? "ok" : "warn");
  }

  const predicted = clock ? judgeCheckin(clock, startTime) : "present";
  const meetUrl = room?.meet_url || "https://meet.google.com/";
  const ranking = [...todayBoard].sort((a, b) => a.checked_at.localeCompare(b.checked_at));

  const checkinCard = (
          <section className="card p-4">
            {!checkin ? (
              <>
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-[17px] font-bold">{entered ? "오늘 출석 체크" : "작업실 입장"}</h2>
                  <span className={cn("rounded-full px-2 py-0.5 text-[10.5px] font-extrabold", statusTone[predicted])}>
                    지금 출석하면 {CHECKIN_LABEL[predicted]}
                  </span>
                </div>
                <label className="label mt-3 block" htmlFor="nick">
                  닉네임
                </label>
                <div className="mt-1 flex gap-1.5">
                  <input
                    id="nick"
                    ref={nameRef}
                    className="field"
                    maxLength={20}
                    placeholder="단톡방 닉네임 그대로"
                    value={profile.userName}
                    onChange={(e) => setProfile((p) => ({ ...p, userName: e.target.value }))}
                    onKeyDown={(e) => e.key === "Enter" && !entered && enter()}
                  />
                  <button
                    type="button"
                    title="귀여운 닉네임 지어 주기"
                    aria-label="닉네임 지어 주기"
                    onClick={() => setProfile((p) => ({ ...p, userName: randomNickname() }))}
                    className="btn btn-line w-12 flex-none text-[18px]"
                  >
                    🎲
                  </button>
                </div>
                <div className="mt-2 flex items-center gap-1.5">
                  <span className="text-[11px] font-bold text-sub">아바타</span>
                  {AVATAR_COLORS.map((c, i) => (
                    <button
                      key={i}
                      type="button"
                      aria-label={`아바타 색 ${i + 1}`}
                      onClick={() => setProfile((p) => ({ ...p, color: i }))}
                      className={cn(
                        "h-6 w-6 rounded-full border-2 transition",
                        profile.color === i ? "scale-110 border-carrot" : "border-white"
                      )}
                      style={{ background: c.body }}
                    />
                  ))}
                </div>
                <label className="label mt-3 flex items-baseline justify-between" htmlFor="mpin">
                  <span>닉네임 비밀번호 (숫자 4자리)</span>
                  {nameTaken !== null && profile.userName.trim() && (
                    <span className="font-mono text-[10.5px] font-semibold text-sub">
                      {nameTaken ? "이미 있는 닉네임 · 내 번호를 적어요" : "처음 쓰는 닉네임 · 지금 정해요"}
                    </span>
                  )}
                </label>
                <input
                  id="mpin"
                  className="field mt-1 font-mono tracking-[0.4em]"
                  inputMode="numeric"
                  autoComplete="off"
                  maxLength={4}
                  placeholder="••••"
                  value={pin}
                  onChange={(e) => setPin(e.target.value.replace(/[^0-9]/g, "").slice(0, 4))}
                />
                <p className="mt-1 text-[10.5px] font-semibold text-sub">
                  남이 내 닉네임으로 대신 출석하지 못하게 막아요. 이 기기에는 기억해 둬요. 잊어버리면 호스트에게 초기화를 부탁하세요.
                </p>
                <label className="label mt-3 block" htmlFor="todo">
                  오늘 할 일 1줄
                </label>
                <input
                  id="todo"
                  className="field mt-1"
                  maxLength={80}
                  placeholder="예) 포트폴리오 2장 정리"
                  value={profile.todoText}
                  onChange={(e) => setProfile((p) => ({ ...p, todoText: e.target.value }))}
                  onKeyDown={(e) => e.key === "Enter" && void handleCheckin()}
                />
                <div className="mt-3 flex gap-2">
                  {!entered && (
                    <button type="button" onClick={enter} className="btn btn-line h-12 flex-1 text-[13.5px]">
                      입장만
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleCheckin}
                    disabled={busy || !room}
                    className="btn btn-primary h-12 flex-[2] text-[14.5px]"
                  >
                    {busy ? "기록 중…" : "출석 체크"}
                  </button>
                </div>
                <p className="mt-2 text-[10.5px] font-bold leading-relaxed text-ink">
                  출석 시간(시작 30분 전~)에 작업실 책상에 앉으면 자동으로 출석돼요.
                </p>
                <p className="mt-1 text-[10.5px] leading-relaxed text-[#A08D76]">
                  {isSupabaseConfigured ? "판정은 서버 시간 기준이에요. " : ""}~10:30:59 출석 · 10:31~40 3천 · 10:41~11:00 4천 ·
                  11:01~30 5천 · 11:31~ 불참 1만
                </p>
              </>
            ) : (
              <>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[11.5px] font-bold text-sub">
                      {checkin.user_name} · {hhmm(checkin.checked_at)} 출석
                    </p>
                    <p className="mt-1 text-[16px] font-extrabold leading-snug">📝 {checkin.todo_text}</p>
                  </div>
                  <span className={cn("flex-none rounded-full px-2 py-0.5 text-[11px] font-extrabold", statusTone[checkin.status])}>
                    {CHECKIN_LABEL[checkin.status]}
                  </span>
                </div>
                {checkin.is_completed ? (
                  <>
                    <p className="mt-3 rounded-xl bg-mint-soft px-3 py-2 text-[12.5px] font-bold text-mint-deep">
                      ✅ 오늘 2시간 완주!
                    </p>
                    <button type="button" onClick={handleCard} className="btn btn-ink mt-2.5 h-12 w-full text-[14px]">
                      📸 완주 인증샷 저장
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={handleComplete}
                    disabled={busy}
                    className={cn("btn mt-3 h-12 w-full text-[14px]", completeOpen ? "btn-primary" : "btn-soft")}
                  >
                    {completeOpen ? "✅ 오늘 할 일 완주!" : `🔒 ${phaseClock(COMPLETE_OPEN_OFFSET, startTime)} 이후 완주 체크`}
                  </button>
                )}
              </>
            )}
          </section>
  );

  return (
    <div className="min-h-screen">
      <ControlBar
        roomTitle={room?.title ?? "게으른즈 온라인"}
        meetUrl={meetUrl}
        startTime={startTime}
        clock={clock}
        phaseNow={phaseNow}
        simulated={simulated}
        online={onlineCount}
        connected={connected}
        prefs={prefs}
        onPrefs={changePrefs}
        demoControls={demoControls}
        onSim={setSim}
      />

      {/* 공지 띠 */}
      <div className="border-b-[1.5px] border-ink bg-butter text-ink">
        <div className="mx-auto flex max-w-[1320px] items-center gap-2 px-3 py-1 font-mono text-[11.5px] font-semibold sm:px-4">
          <div className="relative flex-1 overflow-hidden whitespace-nowrap">
            <div className="inline-block animate-[ticker_38s_linear_infinite] pl-[100%]">{[...NOTICES, room?.title ? `지금 ${room.title} 진행 중` : ""].filter(Boolean).join("   /   ")}</div>
          </div>
          <button
            type="button"
            className="flex-none border-l-[1.5px] border-ink pl-2 hover:underline"
            onClick={async () => {
              if (typeof Notification === "undefined") return toast("이 브라우저는 알림을 지원하지 않아요", "info");
              const p = Notification.permission === "granted" ? "granted" : await Notification.requestPermission();
              setNotifyOn(p === "granted" ? !notifyOn : false);
              toast(p === "granted" ? (notifyOn ? "교시 알림을 껐어요" : "교시가 바뀌면 알려 드릴게요 🔔") : "브라우저 알림이 막혀 있어요. 소리·화면 알림만 울려요", "info");
            }}
          >
            {notifyOn ? "교시 알림 켜짐" : "교시 알림 받기"}
          </button>
          <button type="button" className="flex-none border-l-[1.5px] border-ink pl-2 hover:underline" onClick={() => setGuideOpen(true)}>
            처음 왔어요?
          </button>
        </div>
      </div>

      {/* ---- 3D 작업실: 화면을 가득 채워 맨 위에 ---- */}
      <div className="mx-auto max-w-[1320px] px-3 pt-3 sm:px-4">
          <WorldView
            mode={prefs.view}
            onFail={() => {
              toast("이 기기에서는 3D 화면이 잘 안 떠서 2D 맵으로 바꿨어요", "info");
              changePrefs({ ...prefs, view: "2d" });
            }}
            theme={prefs.theme}
            me={meAvatar}
            seatIndex={seatIndex}
            onSeatChange={(i) => {
              setSeatIndex(i);
              if (i >= 100) toast("라운지 소파에 앉았어요 ☕", "info");
              else if (i >= 0) {
                if (!autoCheckinOnSit()) toast(`${i + 1}번 책상에 앉았어요 🪑`);
                if (!photoPromptedToday()) window.setTimeout(() => setPhotoSeat(`${i + 1}번 책상`), 900);
              }
            }}
            remotesRef={remotesRef}
            sendMove={sendMove}
            onOpenBoard={() => setBoardOpen(true)}
            onOpenHost={() => setHostOpen(true)}
            onNeedName={() => {
              askName();
            }}
            onInfo={(m) => toast(m, "info")}
            onPickAvatar={(id) => setPickId(id)}
            online={onlineCount}
            topInfo={`${room?.title ?? "작업실"} · 지금 ${onlineCount}명 · ${phaseNow?.phase.label ?? ""}`}
            onFocusMode={() => setFocusOpen(true)}
            onJump={() => sendSocial("jump", null)}
            paused={focusOpen}
            tod={prefs.tod}
            weather={prefs.weather}
            powerSave={prefs.powerSave}
            wishes={wishes}
            lamp={lamp}
            overlay={
              <RoomTabs
                inMap
                checkedIn={!!checkin}
                checkinPanel={
                  <>
                    {checkinCard}
                    {mineState && today && (
                      <MyDay
                        me={mineState.userName}
                        roomId={room?.id ?? null}
                        today={today}
                        dates={dates}
                        checkinTodo={checkin?.todo_text ?? null}
                        myRow={settle?.rows.find((r) => r.name === mineState.userName) ?? myRow ?? null}
                        toast={toast}
                        onSaved={() => setBoardKey((k) => k + 1)}
                      />
                    )}
                  </>
                }
                me={meAvatar ? { userName: meAvatar.userName, color: profile.color } : null}
                roomTitle={room?.title ?? "게으른즈 온라인"}
                roomId={room?.id ?? null}
                today={today}
                life={life}
                setLife={setLife}
                onColor={(c) => setProfile((p) => ({ ...p, color: c }))}
                atDesk={seatIndex >= 0 && seatIndex < 100}
                lamp={lamp}
                onLamp={(on) => {
                  setLamp(on);
                  setSitSince(on ? Date.now() : null);
                  toast(on ? "💡 스탠드를 켰어요 · 집중 시작!" : "스탠드를 껐어요 · 잠깐 쉬어요", "info");
                }}
                people={people}
                roomMinutes={roomMinutes}
                onPick={(id) => (id === "me" ? null : setPickId(id))}
                onSocialAll={(k) => social(k, null)}
                inbox={inbox}
                unread={unread}
                onReadInbox={() => setUnread(0)}
                roomNote={roomNote}
                prefs={prefs}
                onPrefs={changePrefs}
                phaseEndLabel={phaseNow?.phase.label ?? ""}
                phaseEndSec={phaseNow && phaseNow.phase.key !== "after" ? phaseNow.remainSec : null}
                toast={toast}
                onNeedName={() => {
                  askName();
                }}
                onFocusMode={() => setFocusOpen(true)}
              />
            }
          />
      </div>

      <main className="mx-auto grid max-w-[1320px] gap-4 px-3 pb-10 pt-4 sm:px-4 lg:grid-cols-[1fr_340px]">
        {/* ---- 맵 ---- */}
        <section className="min-w-0">
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 px-1">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-[11px] text-sub">
              <span>책상 = 집중</span>
              <span>라운지 = 휴식</span>
              <span>보드 = 규칙·랭킹</span>
              <span>단상 = 호스트 공지</span>
              <span>쥐를 누르면 인사·커피·쪽지</span>
            </div>
            <div className="flex items-center gap-1 text-[11.5px] font-bold">
              <span className="mr-1 text-sub">맵 보기</span>
              {(["3d", "2d"] as const).map((v) => (
                <button
                  key={v}
                  type="button"
                  aria-pressed={prefs.view === v}
                  onClick={() => changePrefs({ ...prefs, view: v })}
                  className={
                    prefs.view === v
                      ? "rounded-[6px] border-[1.5px] border-ink bg-ink px-2.5 py-1 text-paper"
                      : "rounded-[6px] border-[1.5px] border-ink/30 px-2.5 py-1 text-sub hover:border-ink"
                  }
                >
                  {v === "3d" ? "3D" : "2D · 가벼움"}
                </button>
              ))}
            </div>
          </div>
          <div className="mt-3">
          {phaseNow?.phase.key === "break" && (
            <p className="mb-2 border-l-4 border-ink bg-butter px-3 py-2 text-[12.5px] font-bold text-ink">
              ☕ 휴식 시간이에요 · 무료 Meet 60분 제한 때문에 끊겼다면 위 버튼으로 <b>재입장</b>해 주세요.
            </p>
          )}
          {inviter && (
            <p className="mb-2 flex items-center gap-2 border-l-4 border-sky bg-paper px-3 py-2 text-[12.5px] font-bold text-ink">
              {inviter}님이 같이 앉자고 불렀어요 · 지금 {onlineCount}명 같이 있어요
              <button type="button" className="ml-auto text-sub" onClick={() => setInviter(null)} aria-label="닫기">
                ✕
              </button>
            </p>
          )}
          {roomNote && entered && (
            <p className="mb-2 flex items-center gap-2 border-l-4 border-butter bg-paper px-3 py-2 text-[12.5px] font-semibold text-ink">
              누군가 남긴 한마디 — “{roomNote.text}”
              <button type="button" className="ml-auto text-sub" onClick={() => setRoomNote(null)} aria-label="닫기">
                ✕
              </button>
            </p>
          )}
          </div>
          {!isSupabaseConfigured && (
            <p className="mt-3 border-l-4 border-line bg-paper px-3 py-2 text-[11.5px] font-semibold leading-relaxed text-[#8A7458]">
              데모 모드 — Supabase 키가 없어 기록은 이 브라우저에만 저장되고, 같은 브라우저의 다른 탭과만 실시간으로
              보여요. 이웃 6명은 가상 NPC예요. 위의 <b>데모 교시 전환</b> 버튼으로 시간대를 바꿔 테스트할 수 있어요.
            </p>
          )}
          <Community
            roomId={room?.id ?? null}
            today={today}
            dates={dates}
            me={mineState?.userName ?? null}
            checkins={todayBoard}
            refreshKey={boardKey}
            toast={toast}
            onNeedName={() => {
              askName();
            }}
          />
        </section>

        {/* ---- 사이드바 ---- */}
        <aside className="space-y-4">
          {wide && checkinCard}

          {mineState && today && (
            <MyDay
              me={mineState.userName}
              roomId={room?.id ?? null}
              today={today}
              dates={dates}
              checkinTodo={checkin?.todo_text ?? null}
              myRow={settle?.rows.find((r) => r.name === mineState.userName) ?? myRow ?? null}
              toast={toast}
              onSaved={() => setBoardKey((k) => k + 1)}
            />
          )}

          {/* 내 보증금 */}
          <section className="card p-4">
            <div className="flex items-center justify-between">
              <h2 className="text-[17px] font-bold">내 보증금</h2>
              <span className="text-[10.5px] font-bold text-sub">{room?.title}</span>
            </div>
            {profile.userName.trim() ? (
              <>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  <div className="rounded-xl bg-[#FBF5EA] px-3 py-2">
                    <p className="text-[10px] font-bold text-sub">남은 보증금</p>
                    <p className="stat-num text-[20px] text-mint-deep">{won(myRow?.refund ?? DEPOSIT)}</p>
                  </div>
                  <div className="rounded-xl bg-[#FBF5EA] px-3 py-2">
                    <p className="text-[10px] font-bold text-sub">누적 지각비</p>
                    <p className="stat-num text-[20px] text-[#A63A22]">{won(myRow?.totalPenalty ?? 0)}</p>
                  </div>
                </div>
                <div className="mt-2.5 grid grid-cols-5 gap-1.5">
                  {dates.map((d, i) => {
                    const cell: SettleCell = myRow?.cells[i] ?? (d < today ? "absent" : "pending");
                    return (
                      <div key={d} className="text-center">
                        <p className={cn("text-[10px] font-bold", d === today ? "text-carrot" : "text-sub")}>
                          {WEEKDAY_LABEL[i]}
                        </p>
                        <div
                          className={cn(
                            "mt-0.5 flex h-8 items-center justify-center rounded-lg text-[12px] font-extrabold",
                            cellView[cell].cls,
                            d === today && "ring-2 ring-carrot/30"
                          )}
                        >
                          {cellView[cell].label}
                        </div>
                      </div>
                    );
                  })}
                </div>
                <p className="mt-2 text-[10.5px] leading-relaxed text-[#A08D76]">
                  보증금 {won(DEPOSIT)} − 지각비 = 금요일 환급. 개근하면 다른 사람 지각비를 N빵으로 더 받아요
                  {settle && settle.perfectCount > 0 && myRow?.perfect && (
                    <b className="text-mint-deep"> (현재 예상 +{won(settle.bonusEach)})</b>
                  )}
                  .
                </p>
              </>
            ) : (
              <p className="mt-2 text-[12px] font-semibold text-sub">닉네임을 적으면 이번 기수 기록이 보여요.</p>
            )}
          </section>

          {/* 오늘의 출석부 */}
          <section className="card p-4">
            <div className="flex items-center justify-between">
              <h2 className="text-[17px] font-bold">오늘의 출석부</h2>
              <span className="text-[11px] font-bold text-sub">
                {todayBoard.length}명 · 완주 {todayBoard.filter((b) => b.is_completed).length}
              </span>
            </div>
            {ranking.length === 0 ? (
              <p className="mt-3 rounded-xl bg-[#FBF5EA] px-3 py-4 text-center text-[12px] font-semibold text-sub">
                아직 아무도 출석하지 않았어요.
              </p>
            ) : (
              <ul className="mt-2.5 max-h-[300px] space-y-1.5 overflow-y-auto pr-1">
                {ranking.map((b) => (
                  <li key={b.id} className="flex items-center gap-2 rounded-xl bg-[#FBF5EA] px-2.5 py-2">
                    <span className="w-10 flex-none text-[11px] font-bold tabular-nums text-sub">{hhmm(b.checked_at)}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[12.5px] font-extrabold">
                        {b.user_name} {b.is_completed && "✅"}
                      </span>
                      <span className="block truncate text-[11px] text-sub">{b.todo_text}</span>
                    </span>
                    <span className={cn("flex-none rounded-full px-1.5 py-0.5 text-[10px] font-extrabold", statusTone[b.status])}>
                      {CHECKIN_LABEL[b.status]}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </aside>
      </main>

      {/* 규칙·랭킹 보드 */}
      <Modal open={!!pickId} onClose={() => { setPickId(null); setDm(""); }} title={picked ? `🐭 ${picked.userName}` : "자리를 떠났어요"}>
        {picked ? (
          <div>
            <p className="text-[13px] font-semibold text-sub">
              {picked.activity ?? "📚 공부"}
              {picked.sitSince ? ` · ${minutesOf(picked.sitSince)}분째` : ""}
              {picked.plan ? ` · 📝 계획 ${picked.plan[0]}/${picked.plan[1]}` : ""}
            </p>
            {picked.todoText && <p className="mt-1 rounded-xl bg-white px-3 py-2 text-[13px] font-semibold">💭 {picked.todoText}</p>}
            {picked.wish && <p className="mt-1 text-[12.5px] font-semibold text-sub">🏮 오늘의 바람 · {picked.wish}</p>}
            {!mineState ? (
              <p className="mt-3 text-[12.5px] font-bold text-sub">입장하면 인사와 쪽지를 보낼 수 있어요.</p>
            ) : (
              <>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  <button type="button" className="btn btn-soft h-9 px-3 text-[12.5px]" onClick={() => { social("wave", picked.id); toast(`${picked.userName}님에게 손을 흔들었어요 👋`, "info"); }}>
                    👋 손 흔들기
                  </button>
                  <button type="button" className="btn btn-soft h-9 px-3 text-[12.5px]" onClick={() => { social("bow", picked.id); toast(`${picked.userName}님에게 꾸벅 🙇`, "info"); }}>
                    🙇 꾸벅
                  </button>
                  <button type="button" className="btn btn-soft h-9 px-3 text-[12.5px]" onClick={() => { social("coffee", picked.id); toast(`${picked.userName}님에게 커피를 건넸어요 ☕`); }}>
                    ☕ 커피 건네기
                  </button>
                  <button type="button" className="btn btn-soft h-9 px-3 text-[12.5px]" onClick={() => { social("poke", picked.id); toast(`${picked.userName}님을 톡 깨웠어요 🔔`, "info"); }}>
                    🔔 깨우기
                  </button>
                </div>
                <form
                  className="mt-3"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!dm.trim()) return;
                    social("note", picked.id, dm.trim());
                    toast(`${picked.userName}님에게 쪽지를 보냈어요 ✉️`);
                    setDm("");
                    setPickId(null);
                  }}
                >
                  <textarea
                    value={dm}
                    onChange={(e) => setDm(e.target.value)}
                    maxLength={120}
                    rows={3}
                    placeholder="응원 한마디나 쪽지를 적어요 (120자) · 이 사람에게만 보여요"
                    className="field w-full resize-none py-2 text-[13px]"
                  />
                  <button className="btn btn-primary mt-2 h-10 w-full text-[13px]">✉️ 쪽지 보내기</button>
                  <p className="mt-1.5 text-[10.5px] font-semibold text-sub">쪽지는 저장되지 않고, 지금 접속해 있는 사람에게만 실시간으로 전해져요.</p>
                </form>
              </>
            )}
          </div>
        ) : (
          <p className="text-[13px] font-semibold text-sub">이 사람은 방을 나갔어요.</p>
        )}
      </Modal>

      <PhotoPrompt
        open={!!photoSeat}
        onClose={() => setPhotoSeat(null)}
        roomId={room?.id ?? null}
        me={mineState?.userName ?? null}
        seatLabel={photoSeat ?? ""}
        onUploaded={() => setBoardKey((k) => k + 1)}
        toast={toast}
      />

      <FocusMode
        open={focusOpen}
        phaseLabel={phaseNow?.phase.label ?? ""}
        remainSec={phaseNow ? phaseNow.remainSec : null}
        todo={checkin?.todo_text ?? profile.todoText}
        onClose={(leaves, minutes) => {
          setFocusOpen(false);
          toast(
            leaves === 0 ? `${minutes}분 동안 폰을 한 번도 안 봤어요 👏` : `${minutes}분 동안 폰 확인 ${leaves}번 · 다음엔 더 줄여 봐요`,
            leaves === 0 ? "ok" : "info"
          );
        }}
      />

      <Modal open={guideOpen} onClose={() => setGuideOpen(false)} title="처음 왔어요? 사용법">
        <ol className="list-decimal space-y-2 pl-5 text-[13px] font-semibold leading-relaxed">
          <li>출석 카드에 <b>닉네임</b>, <b>비밀번호 4자리</b>, <b>오늘 할 일 1줄</b>을 적고 <b>출석 체크</b>해요. 출석 시간에 작업실 <b>책상에 앉기만 해도 자동 출석</b>돼요. 10:30:59까지 출석이면 지각비 0원!</li>
          <li>위의 <b>Google Meet 캠방 입장</b>으로 캠을 켜요. 무료 Meet는 60분 제한이라 11:25 휴식 때 같은 링크로 다시 들어와요.</li>
          <li>작업실에서 <b>빈자리 앉기</b>를 누르면 책상 스탠드가 켜지고 집중 시간이 쌓여요. 폰은 <b>폰 내려놓기</b>로 엎어 둬요.</li>
          <li><b>나의 하루</b>에 컨디션·오늘 목표를 적고, 끝나면 ○△×로 체크해요. 내일 첫 50분 할 일을 적어 두면 내일 아침 다시 보여 줘요.</li>
          <li>내 자리 사진은 <b>착석 인증</b>에, 기쁜 일은 <b>좋은 소식</b>에, 작업할 때 듣는 노래는 <b>노동요</b>에 올려요.</li>
          <li>다른 쥐를 누르면 👋 인사하거나 ✉️ 쪽지를 보낼 수 있어요. 아래 탭바에서 계획·꾸미기·분위기를 바꿔요.</li>
          <li>12:25 이후 <b>완주 체크</b>하고 인증샷을 저장해요. 금요일엔 <b>이번 주 결산 카드</b>로 지각비·환급액을 확인해요.</li>
        </ol>
      </Modal>

      <Modal open={boardOpen} onClose={() => setBoardOpen(false)} title="📋 규칙 · 랭킹 보드">
        <h3 className="text-[13px] font-extrabold">오늘 일찍 온 순서</h3>
        {ranking.length === 0 ? (
          <p className="mt-1 text-[12px] text-sub">아직 출석한 사람이 없어요.</p>
        ) : (
          <ol className="mt-1.5 space-y-1">
            {ranking.slice(0, 10).map((b, i) => (
              <li key={b.id} className="flex items-center gap-2 text-[12.5px]">
                <span className="w-6 font-extrabold text-carrot">{i < 3 ? ["🥇", "🥈", "🥉"][i] : `${i + 1}`}</span>
                <span className="flex-1 font-bold">{b.user_name}</span>
                <span className="tabular-nums text-sub">{hhmm(b.checked_at)}</span>
              </li>
            ))}
          </ol>
        )}
        <h3 className="mt-4 text-[13px] font-extrabold">이번 기수 개근 현황</h3>
        <p className="mt-1 text-[12px] text-sub">
          {settle && settle.rows.length
            ? `개근 ${settle.perfectCount}명 · 지각비 풀 ${won(settle.pool)} · 개근 1인당 예상 보너스 ${won(settle.bonusEach)}`
            : "아직 기록이 없어요."}
        </p>
        {settle && settle.rows.filter((r) => r.perfect).length > 0 && (
          <p className="mt-1 text-[12px] font-bold text-mint-deep">
            🏅 {settle.rows.filter((r) => r.perfect).map((r) => r.name).join(" · ")}
          </p>
        )}
        <h3 className="mt-4 text-[13px] font-extrabold">시간표 (KST)</h3>
        <ul className="mt-1.5 divide-y divide-dashed divide-line text-[12.5px]">
          {PHASES.map((p) => (
            <li key={p.key} className="flex gap-3 py-1.5">
              <span className="w-[96px] font-bold tabular-nums text-sub">
                {phaseClock(p.from, startTime)}–{phaseClock(p.to, startTime)}
              </span>
              <span className="font-semibold">{p.label}</span>
            </li>
          ))}
        </ul>
        <h3 className="mt-4 text-[13px] font-extrabold">지각비 (보증금 {won(DEPOSIT)})</h3>
        <ul className="mt-1.5 grid grid-cols-2 gap-1.5 text-[12px] sm:grid-cols-3">
          {(["present", "late1", "late2", "late3", "absent"] as CheckinStatus[]).map((s) => (
            <li key={s} className={cn("rounded-xl px-2.5 py-1.5 font-bold", statusTone[s])}>
              {CHECKIN_LABEL[s]} · {CHECKIN_PENALTY[s] ? won(CHECKIN_PENALTY[s]) : "0원"}
            </li>
          ))}
        </ul>
        <p className="mt-3 text-[11.5px] leading-relaxed text-sub">
          ~10:30:59 출석 · 10:31~40 지각1 · 10:41~11:00 지각2 · 11:01~30 지각3 · 11:31~ 또는 미출석은 불참. 금요일에 (보증금 −
          지각비)를 돌려받고, 모인 지각비는 5일 개근자끼리 N빵해요.
        </p>
      </Modal>

      {/* 호스트 단상 */}
      <Modal open={hostOpen} onClose={() => setHostOpen(false)} title="🎤 호스트 단상">
        <p className="text-[14px] font-extrabold">{room?.title}</p>
        <p className="mt-1 text-[12.5px] leading-relaxed text-sub">
          매일 {phaseClock(-5, startTime)} 입장 · {startTime} 출석 마감 · 50분 × 2교시. 캠은 Google Meet에서 켜 주세요.
          무료 Meet는 60분 제한이 있어서 휴식 시간({phaseClock(55, startTime)})에 다시 들어와야 해요.
        </p>
        <a href={meetUrl} target="_blank" rel="noopener noreferrer" className="btn btn-primary mt-3 h-12 w-full text-[14px]">
          📹 Google Meet 캠방 입장
        </a>
        <Link href="/admin/" className="btn btn-soft mt-2 h-10 w-full text-[12.5px]">
          호스트 페이지 (PIN 필요)
        </Link>
      </Modal>
    </div>
  );
}

/** 짧은 차임 (교시 바뀔 때) */
function chime() {
  try {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctx();
    [880, 1175, 1568].forEach((f, i) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = "sine";
      o.frequency.value = f;
      const t = ctx.currentTime + i * 0.18;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.18, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
      o.connect(g).connect(ctx.destination);
      o.start(t);
      o.stop(t + 0.55);
    });
    window.setTimeout(() => void ctx.close(), 1500);
  } catch {
    /* ignore */
  }
}

/** 깨우기 알림 소리 (목탁처럼 짧게 두 번) */
function ding() {
  try {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctx();
    [0, 0.22].forEach((d) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = "triangle";
      o.frequency.value = 520;
      const t = ctx.currentTime + d;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.3, t + 0.005);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
      o.connect(g).connect(ctx.destination);
      o.start(t);
      o.stop(t + 0.2);
    });
    window.setTimeout(() => void ctx.close(), 800);
  } catch {
    /* ignore */
  }
}

/** 닉네임 지어 주기: "느긋한 시골쥐" 같은 형용사 + 이름 */
const NICK_A = ["게으른", "느긋한", "졸린", "부지런한", "말랑한", "바삭한", "포근한", "씩씩한", "조용한", "반짝이는", "꾸준한", "엉뚱한"];
const NICK_B = ["시골쥐", "햄찌", "다람쥐", "감자", "고구마", "붕어빵", "찹쌀떡", "연필", "공책", "머그컵", "호빵", "양말"];
function randomNickname() {
  const pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)];
  return `${pick(NICK_A)} ${pick(NICK_B)}`;
}
