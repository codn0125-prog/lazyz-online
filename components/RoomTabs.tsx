"use client";

/* 맵 아래 탭바: 공부 · 꾸미기 · 스탠드 · 방 · 나 (패널은 아래에서 올라오는 시트) */

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { AVATAR_COLORS } from "@/lib/draw";
import type { Prefs } from "@/lib/data";
import type { SocialEvent, StatusBadge } from "@/lib/types";
import {
  ACTIVITIES,
  fmtMin,
  GOALS,
  HATS,
  last7,
  leaveRoomNote,
  MAX_PROPS,
  NOTE_PRESETS,
  planFor,
  PROPS,
  saveWeekCard,
  totalMinutes,
  WISH_PRESETS,
  type Life,
  type RoomNote,
} from "@/lib/social";
import { cn } from "@/lib/utils";

export interface PersonRow {
  id: string;
  name: string;
  activity: string;
  minutes: number | null;
  badge: StatusBadge;
  isMe: boolean;
}

type Tab = "checkin" | "study" | "deco" | "room" | "me";

interface Props {
  me: { userName: string; color: number } | null;
  roomTitle: string;
  roomId: string | null;
  today: string;
  life: Life;
  setLife: (l: Life) => void;
  onColor: (c: number) => void;
  atDesk: boolean;
  lamp: boolean;
  onLamp: (on: boolean) => void;
  people: PersonRow[];
  roomMinutes: number;
  onPick: (id: string) => void;
  onSocialAll: (kind: "wave" | "bow" | "stretch") => void;
  inbox: SocialEvent[];
  onReadInbox: () => void;
  unread: number;
  roomNote: RoomNote | null;
  prefs: Prefs;
  onPrefs: (p: Prefs) => void;
  phaseEndLabel: string;
  phaseEndSec: number | null;
  toast: (m: string, kind?: "ok" | "info" | "warn") => void;
  onNeedName: () => void;
  onFocusMode?: () => void;
  /** 출석 탭에 보여 줄 내용 (출석 카드 · 나의 하루) */
  checkinPanel?: ReactNode;
  checkedIn?: boolean;
  /** 바뀌면 출석 탭을 열어요 */
  checkinReq?: number;
  /** 3D 맵 안 아래쪽에 겹쳐 띄우기 */
  inMap?: boolean;
}

export function RoomTabs(props: Props) {
  const [tab, setTab] = useState<Tab | null>(null);
  const [timer, setTimer] = useState<{ end: number; label: string } | null>(null);
  const [left, setLeft] = useState(0);

  useEffect(() => {
    if (props.checkinReq) setTab("checkin");
  }, [props.checkinReq]);

  // 개인 타이머
  useEffect(() => {
    if (!timer) return;
    const tick = () => {
      const l = Math.max(0, Math.round((timer.end - Date.now()) / 1000));
      setLeft(l);
      if (l <= 0) {
        setTimer(null);
        props.toast(`⏱ ${timer.label} 끝! 잘 버텼어요 🎉`);
      }
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [timer]);

  function open(t: Tab) {
    if (t !== "checkin" && !props.me) return props.onNeedName();
    setTab(tab === t ? null : t);
    if (t === "me") props.onReadInbox();
  }

  const items: { key: Tab | "lamp"; no: string; label: string; dot?: boolean }[] = [
    ...(props.checkinPanel ? [{ key: "checkin" as const, no: "00", label: props.checkedIn ? "출석 ✓" : "출석", dot: !props.checkedIn }] : []),
    { key: "study", no: "01", label: "공부" },
    { key: "deco", no: "02", label: "꾸미기" },
    { key: "lamp", no: "03", label: "스탠드" },
    { key: "room", no: "04", label: "방" },
    { key: "me", no: "05", label: "나", dot: props.unread > 0 },
  ];

  return (
    <>
      <nav
        className={cn(
          "flex items-stretch overflow-hidden rounded-[10px] border-[1.5px] border-ink bg-paper",
          props.inMap ? "absolute inset-x-2 bottom-2 z-20 h-[52px] bg-paper/95 backdrop-blur" : "mt-3 shadow-card"
        )}
      >
        {items.map((it) => {
          const active = it.key === "lamp" ? props.lamp : tab === it.key;
          return (
            <button
              key={it.key}
              type="button"
              aria-pressed={active}
              onClick={() => {
                if (it.key !== "lamp") return open(it.key);
                if (!props.me) return props.onNeedName();
                if (!props.atDesk) return props.toast("책상에 앉으면 스탠드를 켤 수 있어요 🪑", "info");
                props.onLamp(!props.lamp);
              }}
              className={cn(
                "relative flex min-w-0 flex-1 items-center justify-center gap-1.5 border-r-[1.5px] border-ink px-1 py-2.5 text-[12.5px] font-bold transition last:border-r-0 sm:text-[13px]",
                active ? (it.key === "lamp" ? "bg-butter text-ink" : "bg-ink text-paper") : "hover:bg-[#ECE6D8]"
              )}
            >
              <span className="hidden font-mono text-[10px] opacity-60 sm:inline">{it.no}</span>
              <span className="whitespace-nowrap">{it.label}</span>
              {it.dot && <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-carrot" />}
            </button>
          );
        })}
        {timer && (
          <button
            type="button"
            onClick={() => open("study")}
            className="whitespace-nowrap border-l-[1.5px] border-ink bg-carrot px-3 py-2 font-mono text-[12px] font-semibold text-white"
            title="내 타이머"
          >
            ⏱ {String(Math.floor(left / 60)).padStart(2, "0")}:{String(left % 60).padStart(2, "0")}
          </button>
        )}
      </nav>

      {tab && (props.me || tab === "checkin") && (
        <div className="fixed inset-0 z-[55] flex items-end justify-center bg-black/30 sm:items-center" onClick={() => setTab(null)}>
          <div
            role="dialog"
            aria-label="작업실 메뉴"
            onClick={(e) => e.stopPropagation()}
            className="max-h-[82vh] w-full max-w-[520px] animate-rise overflow-y-auto rounded-t-[12px] bg-paper p-4 shadow-lift sm:rounded-[10px]"
          >
            <div className="mb-3 flex items-center justify-between">
              <div className="flex gap-1">
                {((props.checkinPanel ? ["checkin"] : []).concat(["study", "deco", "room", "me"]) as Tab[]).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => open(t)}
                    className={cn(
                      "rounded-full px-3 py-1 text-[12.5px] font-extrabold",
                      tab === t ? "bg-ink text-white" : "text-sub hover:bg-black/5"
                    )}
                  >
                    {{ checkin: "출석", study: "공부", deco: "꾸미기", room: "방", me: "나" }[t]}
                  </button>
                ))}
              </div>
              <button type="button" onClick={() => setTab(null)} aria-label="닫기" className="h-8 w-8 rounded-full bg-[#F4EAD9] font-bold">
                ✕
              </button>
            </div>
            {tab === "checkin" && <div className="space-y-4">{props.checkinPanel}</div>}
            {tab === "study" && <StudyPanel {...props} timer={timer} left={left} setTimer={setTimer} />}
            {tab === "deco" && <DecoPanel {...props} />}
            {tab === "room" && <RoomPanel {...props} close={() => setTab(null)} />}
            {tab === "me" && <MePanel {...props} close={() => setTab(null)} />}
          </div>
        </div>
      )}
    </>
  );
}

/* --- 공통 ------------------------------------------------------------------------- */

function Section({ title, sub, children }: { title: string; sub?: string; children: ReactNode }) {
  return (
    <section className="mb-4 border-t-[1.5px] border-ink pt-3">
      <h3 className="text-[15px] font-bold">{title.replace(/^[\p{Extended_Pictographic}\uFE0F\u200D]+\s*/u, "")}</h3>
      {sub && <p className="mb-2 text-[11px] font-semibold text-sub">{sub}</p>}
      {!sub && <div className="mb-2" />}
      {children}
    </section>
  );
}

function Chip({ on, children, onClick, disabled }: { on?: boolean; children: ReactNode; onClick?: () => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "rounded-full border px-2.5 py-1 text-[12px] font-bold transition",
        on ? "border-ink bg-ink text-white" : "border-line bg-white hover:bg-black/5",
        disabled && "cursor-not-allowed opacity-45"
      )}
    >
      {children}
    </button>
  );
}

/* --- 공부 ------------------------------------------------------------------------- */

function StudyPanel(
  p: Props & {
    timer: { end: number; label: string } | null;
    left: number;
    setTimer: (t: { end: number; label: string } | null) => void;
  }
) {
  const { life, setLife, today } = p;
  const plan = planFor(life, today);
  const rows = [0, 1, 2].map((i) => plan[i] ?? { text: "", done: false });
  const [custom, setCustom] = useState("");
  const [wish, setWish] = useState(life.wishDate === today ? life.wish : "");
  const [stretching, setStretching] = useState(0);

  useEffect(() => {
    if (!stretching) return;
    const id = window.setTimeout(() => setStretching((s) => (s >= 3 ? 0 : s + 1)), 6000);
    return () => window.clearTimeout(id);
  }, [stretching]);

  function setPlan(i: number, patch: Partial<{ text: string; done: boolean }>) {
    const next = rows.map((r, k) => (k === i ? { ...r, ...patch } : r));
    setLife({ ...life, planDate: today, plan: next });
  }
  const dday = life.dday ? Math.ceil((new Date(`${life.dday}T00:00:00+09:00`).getTime() - new Date(`${today}T00:00:00+09:00`).getTime()) / 86400000) : null;

  return (
    <div>
      <Section title="📝 오늘의 계획" sub="할 일 3개까지 · 머리 위에 📝완료/전체로 보여요">
        {rows.map((r, i) => (
          <label key={i} className="mb-1.5 flex items-center gap-2">
            <input type="checkbox" checked={r.done} disabled={!r.text.trim()} onChange={(e) => setPlan(i, { done: e.target.checked })} className="h-4 w-4 accent-[#FF6A2C]" />
            <input
              value={r.text}
              maxLength={30}
              placeholder={["예) 자소서 1개", "예) 토익 RC 30문제", "예) 강의 2개"][i]}
              onChange={(e) => setPlan(i, { text: e.target.value, done: e.target.value.trim() ? r.done : false })}
              className={cn("field h-9 flex-1 text-[13px]", r.done && "text-sub line-through")}
            />
          </label>
        ))}
      </Section>

      <Section title="✏️ 지금 하는 일" sub="머리 위 이름 옆에 떠요">
        <div className="flex flex-wrap gap-1.5">
          {ACTIVITIES.map((a) => (
            <Chip key={a} on={life.activity === a} onClick={() => setLife({ ...life, activity: a })}>
              {a}
            </Chip>
          ))}
        </div>
        <form
          className="mt-2 flex gap-1.5"
          onSubmit={(e) => {
            e.preventDefault();
            if (!custom.trim()) return;
            setLife({ ...life, activity: `✏️ ${custom.trim().slice(0, 12)}` });
            setCustom("");
          }}
        >
          <input value={custom} onChange={(e) => setCustom(e.target.value)} maxLength={12} placeholder="직접 적기 (예: 미적분)" className="field h-9 flex-1 text-[13px]" />
          <button className="btn btn-primary h-9 px-3 text-[12.5px]">적기</button>
        </form>
      </Section>

      <Section title="⏱ 내 타이머" sub={`모두의 시간표와 따로 돌아가는 개인 타이머 · 지금 교시: ${p.phaseEndLabel}`}>
        {p.timer ? (
          <div className="flex items-center justify-between">
            <span className="stat-num text-[30px]">
              {String(Math.floor(p.left / 60)).padStart(2, "0")}:{String(p.left % 60).padStart(2, "0")}
            </span>
            <button type="button" className="btn h-9 border border-line px-3 text-[12.5px]" onClick={() => p.setTimer(null)}>
              그만하기
            </button>
          </div>
        ) : (
          <div className="flex flex-wrap gap-1.5">
            {[
              { l: "25분 · 짧게", s: 25 * 60 },
              { l: "50분 · 한 판", s: 50 * 60 },
              ...(p.phaseEndSec && p.phaseEndSec > 60 ? [{ l: "이번 교시 끝까지", s: p.phaseEndSec }] : []),
            ].map((o) => (
              <Chip key={o.l} onClick={() => p.setTimer({ end: Date.now() + o.s * 1000, label: o.l.split(" ·")[0] })}>
                ▶ {o.l}
              </Chip>
            ))}
          </div>
        )}
        {p.onFocusMode && (
          <button type="button" className="btn btn-ink mt-3 h-9 w-full text-[12.5px]" onClick={p.onFocusMode}>
            폰 내려놓기 모드 · 화면은 켜 두고 남은 시간만 보여요
          </button>
        )}
        <p className="mb-1 mt-3 text-[11.5px] font-bold text-sub">나는 지금</p>
        <div className="flex flex-wrap gap-1.5">
          {GOALS.map((g) => (
            <Chip key={g} on={life.goal === g} onClick={() => setLife({ ...life, goal: g })}>
              {g}
            </Chip>
          ))}
        </div>
        <label className="mt-2 flex items-center gap-2 text-[12px] font-bold text-sub">
          D-day
          <input type="date" value={life.dday} onChange={(e) => setLife({ ...life, dday: e.target.value })} className="field h-9 w-auto text-[13px]" />
          {dday !== null && <span className="font-extrabold text-carrot">{dday > 0 ? `D-${dday}` : dday === 0 ? "D-day!" : `D+${-dday}`}</span>}
        </label>
      </Section>

      <Section title="🎧 소리" sub="틀어 둘 소리 (위 상단 바와 같아요)">
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              ["off", "🔇 끄기"],
              ["rain", "🌧️ 빗소리"],
              ["fire", "🔥 장작"],
              ["lofi", "🎧 로파이"],
            ] as const
          ).map(([k, l]) => (
            <Chip key={k} on={p.prefs.sound === k} onClick={() => p.onPrefs({ ...p.prefs, sound: k })}>
              {l}
            </Chip>
          ))}
        </div>
      </Section>

      <Section title="🏮 오늘의 바람" sub="적으면 창밖에 내 풍등이 떠올라요 · 다른 사람에게도 보여요">
        <div className="flex flex-wrap gap-1.5">
          {WISH_PRESETS.map((w) => (
            <Chip key={w} on={wish === w} onClick={() => setWish(w)}>
              {w}
            </Chip>
          ))}
        </div>
        <form
          className="mt-2 flex gap-1.5"
          onSubmit={(e) => {
            e.preventDefault();
            setLife({ ...life, wish: wish.trim().slice(0, 20), wishDate: today });
            p.toast(wish.trim() ? "🏮 창밖에 풍등이 떠올랐어요" : "풍등을 내렸어요", "info");
          }}
        >
          <input value={wish} onChange={(e) => setWish(e.target.value)} maxLength={20} placeholder="오늘 목표·속마음 (20자)" className="field h-9 flex-1 text-[13px]" />
          <button className="btn btn-primary h-9 px-3 text-[12.5px]">🏮 띄우기</button>
        </form>
      </Section>

      <Section title="🙆 기지개" sub="잠깐 몸 풀기 · 내 쥐도 같이 기지개를 켜요">
        {stretching ? (
          <p className="rounded-xl bg-butter/60 px-3 py-2 text-[13px] font-bold">
            {["", "① 어깨를 크게 5번 돌려요", "② 목을 천천히 좌우로 기울여요", "③ 손깍지 끼고 위로 쭉~"][stretching]}
          </p>
        ) : (
          <button
            type="button"
            className="btn btn-primary h-9 px-3 text-[12.5px]"
            onClick={() => {
              p.onSocialAll("stretch");
              setStretching(1);
            }}
          >
            🙆 같이 기지개 켜기 (18초)
          </button>
        )}
      </Section>
    </div>
  );
}

/* --- 꾸미기 ----------------------------------------------------------------------- */

function DecoPanel(p: Props) {
  const { life, setLife } = p;
  const total = totalMinutes(life);
  return (
    <div>
      <p className="mb-3 rounded-xl bg-[#DFF1FB] px-3 py-2 text-[12.5px] font-bold">
        🕰 모은 시간 <b>{fmtMin(total)}</b> · 스탠드를 켜고 앉아 있으면 쌓이고, 시간이 쌓이면 새 꾸미기가 열려요
      </p>
      <Section title="🐭 쥐 색" sub="시골쥐 하늘색이 기본이에요">
        <div className="flex flex-wrap gap-2">
          {AVATAR_COLORS.map((c, i) => (
            <button
              key={i}
              type="button"
              aria-label={c.name}
              title={c.name}
              onClick={() => p.onColor(i)}
              className={cn("h-9 w-9 rounded-full border-2", p.me?.color === i ? "border-carrot" : "border-white")}
              style={{ background: c.body }}
            />
          ))}
        </div>
      </Section>
      <Section title="🎀 모자" sub="하나 골라 써요">
        <div className="flex flex-wrap gap-1.5">
          {HATS.map((h) => (
            <Chip key={h.key} on={life.hat === h.key} disabled={total < h.unlock} onClick={() => setLife({ ...life, hat: h.key })}>
              {total < h.unlock ? `🔒 ${h.label} · ${fmtMin(h.unlock)}` : h.label}
            </Chip>
          ))}
        </div>
      </Section>
      <Section title="🪴 내 책상 소품" sub={`앉은 자리 책상에 놓여요 · 최대 ${MAX_PROPS}개`}>
        <div className="flex flex-wrap gap-1.5">
          {PROPS.map((it) => {
            const on = life.props.includes(it.key);
            return (
              <Chip
                key={it.key}
                on={on}
                disabled={total < it.unlock}
                onClick={() => {
                  if (on) return setLife({ ...life, props: life.props.filter((k) => k !== it.key) });
                  if (life.props.length >= MAX_PROPS) return p.toast(`소품은 ${MAX_PROPS}개까지 놓을 수 있어요`, "info");
                  setLife({ ...life, props: [...life.props, it.key] });
                }}
              >
                {total < it.unlock ? `🔒 ${it.label} · ${fmtMin(it.unlock)}` : it.label}
              </Chip>
            );
          })}
        </div>
        <button type="button" className="mt-2 text-[11.5px] font-bold text-sub underline" onClick={() => setLife({ ...life, props: [] })}>
          내 책상 치우기
        </button>
      </Section>
    </div>
  );
}

/* --- 방 --------------------------------------------------------------------------- */

function RoomPanel(p: Props & { close: () => void }) {
  const [note, setNote] = useState("");
  const noted = p.life.noteDate === p.today;
  const inviteUrl = useMemo(() => {
    if (typeof window === "undefined") return "";
    const u = new URL(window.location.href);
    u.search = "";
    u.hash = "";
    if (p.me) u.searchParams.set("by", p.me.userName);
    return u.toString();
  }, [p.me]);

  async function invite() {
    const text = `${p.me?.userName}님이 게으른즈 온라인 작업실 옆자리로 불렀어요 🐭 10:30에 같이 앉아요`;
    try {
      if (navigator.share) {
        await navigator.share({ title: "게으른즈 온라인 작업실", text, url: inviteUrl });
        return;
      }
    } catch {
      return;
    }
    await navigator.clipboard?.writeText(`${text}\n${inviteUrl}`);
    p.toast("초대 링크를 복사했어요 · 친구에게 붙여 넣어 보내 주세요");
  }

  const hh = String(Math.floor(p.roomMinutes / 60)).padStart(2, "0");
  const mm = String(p.roomMinutes % 60).padStart(2, "0");

  return (
    <div>
      <div className="mb-3 rounded-2xl bg-[#1E1C19] px-4 py-3 text-white">
        <p className="text-[12px] font-bold text-white/60">{p.roomTitle}</p>
        <p className="text-[16px] font-extrabold">
          지금 {p.people.length}명 · 오늘 다 같이 <span className="text-butter">{hh}:{mm}</span>
        </p>
        <p className="text-[11px] font-semibold text-white/55">스탠드 켜고 앉은 시간을 모두 합쳤어요</p>
      </div>

      <Section title="👋 인사" sub="방 전체에 보내요 · 내 쥐 머리 위에도 떠요">
        <div className="flex flex-wrap gap-1.5">
          <Chip onClick={() => p.onSocialAll("wave")}>👋 모두에게 손 흔들기</Chip>
          <Chip onClick={() => p.onSocialAll("bow")}>🙇 꾸벅 인사</Chip>
        </div>
      </Section>

      <Section title="🐭 이 방 사람들" sub="누르면 인사하거나 쪽지를 보낼 수 있어요">
        <ul className="max-h-[220px] space-y-1 overflow-y-auto">
          {p.people.map((r) => (
            <li key={r.id}>
              <button
                type="button"
                disabled={r.isMe}
                onClick={() => {
                  p.close();
                  p.onPick(r.id);
                }}
                className="flex w-full items-center gap-2 rounded-xl px-2 py-1.5 text-left text-[12.5px] hover:bg-black/5 disabled:hover:bg-transparent"
              >
                <span className={cn("h-2 w-2 flex-none rounded-full", r.badge === "focus" ? "bg-[#3FAE6B]" : r.badge === "done" ? "bg-carrot" : "bg-butter")} />
                <b className="truncate">{r.name}</b>
                {r.isMe && <span className="rounded-full bg-carrot px-1.5 text-[10px] font-extrabold text-white">나</span>}
                <span className="truncate text-sub">{r.activity}</span>
                <span className="ml-auto flex-none text-sub tabular-nums">{r.minutes !== null ? `${r.minutes}분` : ""}</span>
              </button>
            </li>
          ))}
        </ul>
      </Section>

      <Section title="💌 옆자리로 초대" sub="링크로 들어온 친구는 '○○님이 같이 앉자고 불렀어요' 안내를 봐요">
        <button type="button" className="btn btn-primary h-9 px-3 text-[12.5px]" onClick={invite}>
          초대 링크 보내기
        </button>
      </Section>

      <Section title="✍️ 다음 사람에게 한마디" sub="다음에 들어올 누군가에게 보여요 · 하루 1개">
        {p.roomNote && (
          <p className="mb-2 rounded-xl bg-butter/50 px-3 py-2 text-[12.5px] font-semibold">
            💌 “{p.roomNote.text}” <span className="text-sub">— {p.roomNote.from}</span>
          </p>
        )}
        {noted ? (
          <p className="text-[12px] font-bold text-sub">오늘 한마디는 남겼어요. 내일 또 남겨 주세요 🙂</p>
        ) : (
          <>
            <div className="flex flex-wrap gap-1.5">
              {NOTE_PRESETS.map((n) => (
                <Chip key={n} on={note === n} onClick={() => setNote(n)}>
                  {n}
                </Chip>
              ))}
            </div>
            <form
              className="mt-2 flex gap-1.5"
              onSubmit={async (e) => {
                e.preventDefault();
                if (!p.me) return;
                const res = await leaveRoomNote(p.roomId, p.me.userName, note);
                if (!res.ok) return p.toast(res.message, "warn");
                p.setLife({ ...p.life, noteDate: p.today });
                p.toast("한마디를 남겼어요 💌");
              }}
            >
              <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={60} placeholder="직접 적기 (60자)" className="field h-9 flex-1 text-[13px]" />
              <button className="btn btn-primary h-9 px-3 text-[12.5px]">남기기</button>
            </form>
          </>
        )}
      </Section>

      <Section title="🌤 분위기" sub="같은 방 사람들 그대로, 내 화면만 바뀌어요">
        <p className="mb-1 text-[11.5px] font-bold text-sub">방</p>
        <div className="mb-2 flex flex-wrap gap-1.5">
          <Chip on={p.prefs.theme === "forest"} onClick={() => p.onPrefs({ ...p.prefs, theme: "forest" })}>
            🌿 숲속 산사
          </Chip>
          <Chip on={p.prefs.theme === "night"} onClick={() => p.onPrefs({ ...p.prefs, theme: "night" })}>
            📚 심야 독서실
          </Chip>
        </div>
        <p className="mb-1 text-[11.5px] font-bold text-sub">창밖 시간대 (3D)</p>
        <div className="mb-2 flex flex-wrap gap-1.5">
          {(
            [
              ["real", "실제 시간"],
              ["morning", "아침"],
              ["day", "낮"],
              ["sunset", "노을"],
              ["evening", "저녁"],
              ["night", "밤"],
            ] as const
          ).map(([k, l]) => (
            <Chip key={k} on={p.prefs.tod === k} onClick={() => p.onPrefs({ ...p.prefs, tod: k })}>
              {l}
            </Chip>
          ))}
        </div>
        <p className="mb-1 text-[11.5px] font-bold text-sub">날씨 (3D)</p>
        <div className="mb-2 flex flex-wrap gap-1.5">
          {(
            [
              ["clear", "☀️ 맑음"],
              ["rain", "🌧️ 비"],
              ["snow", "❄️ 눈"],
            ] as const
          ).map(([k, l]) => (
            <Chip key={k} on={p.prefs.weather === k} onClick={() => p.onPrefs({ ...p.prefs, weather: k })}>
              {l}
            </Chip>
          ))}
        </div>
        <p className="mb-1 text-[11.5px] font-bold text-sub">맵</p>
        <div className="flex flex-wrap gap-1.5">
          <Chip on={p.prefs.view === "3d"} onClick={() => p.onPrefs({ ...p.prefs, view: "3d" })}>
            🧊 3D
          </Chip>
          <Chip on={p.prefs.view === "2d"} onClick={() => p.onPrefs({ ...p.prefs, view: "2d" })}>
            🟫 2D (가벼움)
          </Chip>
        </div>
      </Section>
    </div>
  );
}

/* --- 나 --------------------------------------------------------------------------- */

function MePanel(p: Props & { close: () => void }) {
  const days = last7(p.life, p.today);
  const max = Math.max(60, ...days.map(([, m]) => m));
  const todayMin = p.life.log[p.today] ?? 0;
  let streak = 0;
  for (let i = days.length - 1; i >= 0; i--) {
    if (days[i][1] > 0) streak++;
    else if (i !== days.length - 1) break;
  }
  return (
    <div>
      <Section title="✉️ 쪽지함" sub="받은 쪽지는 이 탭을 닫아도 남아 있어요 (새로고침하면 사라져요)">
        {p.inbox.length === 0 ? (
          <p className="text-[12.5px] font-semibold text-sub">아직 받은 쪽지가 없어요. 이 방 사람을 눌러 먼저 인사해 보세요 👋</p>
        ) : (
          <ul className="max-h-[200px] space-y-1.5 overflow-y-auto">
            {p.inbox.map((n) => (
              <li key={n.id} className="rounded-xl bg-white px-3 py-2 text-[12.5px]">
                <div className="flex items-center gap-2">
                  <b>{n.fromName}</b>
                  <span className="text-[10.5px] text-sub">
                    {new Date(n.at).toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit" })}
                  </span>
                  <button
                    type="button"
                    className="ml-auto text-[11.5px] font-extrabold text-carrot"
                    onClick={() => {
                      p.close();
                      p.onPick(n.from);
                    }}
                  >
                    답장
                  </button>
                </div>
                <p className="mt-0.5 font-semibold">{n.text}</p>
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section title="📒 공부 수첩" sub="스탠드를 켜고 앉은 시간이 쌓여요 (이 브라우저에 저장)">
        <div className="mb-3 grid grid-cols-3 gap-2 text-center">
          {[
            ["오늘", fmtMin(todayMin)],
            ["누적", fmtMin(totalMinutes(p.life))],
            ["연속", `${streak}일`],
          ].map(([k, v]) => (
            <div key={k} className="rounded-xl bg-white px-2 py-2">
              <p className="text-[10.5px] font-bold text-sub">{k}</p>
              <p className="text-[14px] font-extrabold">{v}</p>
            </div>
          ))}
        </div>
        <div className="flex h-[90px] items-end gap-1.5">
          {days.map(([d, m]) => (
            <div key={d} className="flex flex-1 flex-col items-center gap-1">
              <div className="w-full rounded-md bg-[#7FB8E6]" style={{ height: `${Math.max(4, (m / max) * 70)}px`, opacity: m ? 1 : 0.3 }} title={`${d} ${m}분`} />
              <span className="text-[10px] font-bold text-sub">{"일월화수목금토"[new Date(`${d}T12:00:00+09:00`).getDay()]}</span>
            </div>
          ))}
        </div>
        <button
          type="button"
          className="btn btn-primary mt-3 h-9 px-3 text-[12.5px]"
          onClick={async () => {
            const ok = await saveWeekCard(p.me?.userName ?? "나", days);
            p.toast(ok ? "이번 주 공부 카드를 저장했어요 📸" : "저장에 실패했어요", ok ? "ok" : "warn");
          }}
        >
          📸 이번 주 카드 저장·공유
        </button>
      </Section>

      <Section title="⚙️ 설정">
        <label className="flex items-center justify-between text-[12.5px] font-bold">
          <span>
            🔋 절전 모드 <span className="font-semibold text-sub">· 3D 해상도·그림자·조명을 줄여요</span>
          </span>
          <input
            type="checkbox"
            checked={p.prefs.powerSave}
            onChange={(e) => p.onPrefs({ ...p.prefs, powerSave: e.target.checked })}
            className="h-5 w-5 accent-[#FF6A2C]"
          />
        </label>
        <p className="mt-2 text-[11.5px] font-semibold text-sub">닉네임은 출석 카드에서 바꿀 수 있어요.</p>
      </Section>
    </div>
  );
}
