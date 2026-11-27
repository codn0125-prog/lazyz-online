"use client";

/* 게으른즈 커뮤니티: 목표 보드 · 착석 인증 · 기수 정원 · 점심 · 멤버 · 좋은 소식 · 롤링페이퍼 · 바라는 점 */

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  addBoard,
  editBoard,
  fetchBoard,
  hiddenNames,
  ownerHash,
  removeBoard,
  setHiddenNames,
  latestBy,
  LUNCH_MENUS,
  shrinkImage,
  type BoardRow,
  type DailyData,
  type ProfileData,
} from "@/lib/board";
import type { LazyCheckin } from "@/lib/types";
import { Modal } from "./Modal";
import { cn } from "@/lib/utils";

interface Props {
  roomId: string | null;
  today: string;
  dates: string[];
  me: string | null;
  checkins: LazyCheckin[];
  gardenGoal?: number;
  refreshKey: number;
  toast: (m: string, kind?: "ok" | "info" | "warn") => void;
  onNeedName: () => void;
}

const LIKED_KEY = "lazyz-online-liked-v1";

/** 글마다 붙는 작은 메뉴: 내 글이면 고치기·거두기, 남의 글이면 신고·안 보기 */
function PostActions({
  row,
  ctx,
  editable = true,
}: {
  row: BoardRow;
  ctx: Ctx;
  editable?: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(row.text);
  const mine = !!ctx.myHash && row.owner_hash === ctx.myHash;
  if (editing)
    return (
      <form
        className="mt-1 flex w-full gap-1"
        onSubmit={async (e) => {
          e.preventDefault();
          const ok = await editBoard(ctx.roomId, row.id, text);
          ctx.toast(ok ? "고쳤어요" : "고치지 못했어요", ok ? "ok" : "warn");
          setEditing(false);
          ctx.reload();
        }}
      >
        <input value={text} onChange={(e) => setText(e.target.value)} maxLength={200} className="field h-8 flex-1 py-1 text-[12.5px]" autoFocus />
        <button className="btn btn-primary h-8 px-2 text-[11.5px]">저장</button>
        <button type="button" className="btn btn-line h-8 px-2 text-[11.5px]" onClick={() => setEditing(false)}>
          취소
        </button>
      </form>
    );
  return (
    <span className="inline-flex gap-2 text-[10.5px] font-bold text-sub">
      {mine ? (
        <>
          {editable && (
            <button type="button" className="hover:text-ink hover:underline" onClick={() => setEditing(true)}>
              고치기
            </button>
          )}
          <button
            type="button"
            className="hover:text-ink hover:underline"
            onClick={async () => {
              if (!window.confirm("이 글을 거둘까요? 다시 되돌릴 수 없어요.")) return;
              const ok = await removeBoard(ctx.roomId, row.id);
              ctx.toast(ok ? "거뒀어요" : "거두지 못했어요", ok ? "ok" : "warn");
              ctx.reload();
            }}
          >
            거두기
          </button>
        </>
      ) : (
        <>
          <button
            type="button"
            className="hover:text-ink hover:underline"
            onClick={async () => {
              if (!ctx.me) return ctx.onNeedName();
              const why = window.prompt("어떤 점이 불편했나요? (호스트에게만 전해져요)", "부적절한 내용");
              if (why === null) return;
              await addBoard(ctx.roomId, { kind: "report", user_name: ctx.me, target: row.id, text: `[${row.kind}] ${row.user_name}: ${row.text}`.slice(0, 200), data: { reason: why.slice(0, 100) } });
              ctx.toast("호스트에게 신고했어요. 고마워요", "info");
            }}
          >
            신고
          </button>
          {row.user_name !== "익명" && (
            <button
              type="button"
              className="hover:text-ink hover:underline"
              onClick={() => {
                ctx.hide(row.user_name);
                ctx.toast(`${row.user_name}님 글을 내 화면에서 숨겼어요`, "info");
              }}
            >
              안 보기
            </button>
          )}
        </>
      )}
    </span>
  );
}

interface Ctx {
  roomId: string | null;
  me: string | null;
  myHash: string | null;
  reload: () => void;
  toast: Props["toast"];
  onNeedName: () => void;
  hide: (name: string) => void;
}

export function Community(p: Props) {
  const [rows, setRows] = useState<BoardRow[]>([]);
  const [myHash, setMyHash] = useState<string | null>(null);
  const [hidden, setHidden] = useState<string[]>([]);
  useEffect(() => {
    void ownerHash().then(setMyHash);
    setHidden(hiddenNames());
  }, []);
  const [tick, setTick] = useState(0);
  const reload = useCallback(() => setTick((t) => t + 1), []);

  useEffect(() => {
    if (!p.today) return;
    let alive = true;
    fetchBoard(p.roomId, ["daily", "photo", "tree", "lunch", "join", "profile", "rolling", "news", "like", "song"], {}).then((r) => alive && setRows(r));
    return () => {
      alive = false;
    };
  }, [p.roomId, p.today, tick, p.refreshKey]);

  useEffect(() => {
    const id = window.setInterval(reload, 20000);
    return () => window.clearInterval(id);
  }, [reload]);

  const by = useMemo(() => {
    const m: Record<string, BoardRow[]> = {};
    for (const r of rows) if (!hidden.includes(r.user_name)) (m[r.kind] ??= []).push(r);
    return m;
  }, [rows, hidden]);

  const ctx: Ctx = {
    roomId: p.roomId,
    me: p.me,
    myHash,
    reload,
    toast: p.toast,
    onNeedName: p.onNeedName,
    hide: (name) => {
      const next = [...hidden, name];
      setHidden(next);
      setHiddenNames(next);
    },
  };

  const need = () => {
    if (!p.me) {
      p.onNeedName();
      return true;
    }
    return false;
  };

  return (
    <div className="mt-6 space-y-4">
      <GoalBoard {...p} rows={by.daily ?? []} />
      <Photos {...p} rows={(by.photo ?? []).filter((r) => r.date === p.today)} reload={reload} need={need} ctx={ctx} />
      <Garden {...p} rows={(by.tree ?? []).filter((r) => !p.dates.length || r.date >= p.dates[0])} />
      <Lunch {...p} lunches={(by.lunch ?? []).filter((r) => r.date === p.today)} joins={by.join ?? []} reload={reload} need={need} ctx={ctx} />
      <Members {...p} profiles={by.profile ?? []} rolling={by.rolling ?? []} reload={reload} need={need} ctx={ctx} />
      <News {...p} news={by.news ?? []} likes={by.like ?? []} reload={reload} need={need} ctx={ctx} />
      <Songs {...p} songs={by.song ?? []} reload={reload} need={need} ctx={ctx} />
      <Feedback {...p} need={need} />
    </div>
  );
}

/* --- 창 ------------------------------------------------------------------------- */

function Win({
  no = 0,
  title,
  badge,
  tone = "#1E1C19",
  defaultOpen = true,
  children,
}: {
  no?: number;
  icon?: string;
  title: string;
  badge?: string;
  tone?: string;
  defaultOpen?: boolean;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <section className="card overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className={cn("flex w-full items-baseline gap-3 px-4 py-3 text-left", open && "border-b-[1.5px] border-ink")}
        aria-expanded={open}
      >
        <span className="font-mono text-[11px] font-semibold text-sub">{String(no).padStart(2, "0")}</span>
        <span className="h-2.5 w-2.5 flex-none translate-y-[1px] rounded-[2px]" style={{ background: tone }} />
        <h3 className="text-[16px] font-bold">{title}</h3>
        {badge && <span className="font-mono text-[11px] text-sub">{badge}</span>}
        <span className="ml-auto font-mono text-[11px] text-sub">{open ? "접기 −" : "펼치기 +"}</span>
      </button>
      {open && <div className="p-4">{children}</div>}
    </section>
  );
}

const timeOf = (iso: string) =>
  new Date(iso).toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Seoul" });

/* --- 오늘의 목표 보드 ---------------------------------------------------------------- */

function GoalBoard(p: Props & { rows: BoardRow[] }) {
  const daily = latestBy(p.rows.filter((r) => r.date === p.today));
  const names = new Set<string>([...p.checkins.map((c) => c.user_name), ...daily.keys()]);
  const list = [...names].map((n) => {
    const c = p.checkins.find((x) => x.user_name === n);
    const d = daily.get(n);
    const dd = (d?.data ?? {}) as DailyData;
    return { name: n, goal: d?.text || c?.todo_text || "", done: c?.is_completed, ...dd };
  });
  const withGoal = list.filter((l) => l.goal).length;
  return (
    <Win no={1} title="오늘의 목표 보드" badge={`목표 ${withGoal}/${list.length}명`} tone="#1E1C19" defaultOpen={false}>
      {list.length === 0 ? (
        <p className="text-[12.5px] font-semibold text-sub">아직 목표를 적은 사람이 없어요. 오른쪽 ‘나의 하루’에서 오늘 목표를 적어 보세요.</p>
      ) : (
        <ul className="divide-y divide-dashed divide-line">
          {list.map((l) => (
            <li key={l.name} className="flex items-center gap-2 py-1.5 text-[12.5px]">
              <span className="w-5 text-center">{l.condition ?? "·"}</span>
              <b className="w-[84px] flex-none truncate">{l.name}</b>
              {l.category && <span className="flex-none rounded bg-[#EEF4FF] px-1 text-[10.5px] font-bold text-[#3B5BA9]">{l.category}</span>}
              <span className="flex-1 truncate">{l.goal || <span className="text-sub">목표 없음</span>}</span>
              <span
                className={cn(
                  "w-6 flex-none text-center text-[15px] font-black",
                  l.result === "○" ? "text-[#2E9E5B]" : l.result === "△" ? "text-[#E0A21B]" : l.result === "×" ? "text-[#D94C3D]" : "text-line"
                )}
              >
                {l.result ?? (l.done ? "✅" : "—")}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Win>
  );
}

/* --- 착석 인증 ---------------------------------------------------------------------- */

function Photos(p: Props & { rows: BoardRow[]; reload: () => void; need: () => boolean; ctx: Ctx }) {
  const ref = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [view, setView] = useState<BoardRow | null>(null);
  const sorted = [...p.rows].sort((a, b) => a.created_at.localeCompare(b.created_at));
  async function upload(f: File) {
    if (!p.me) return;
    setBusy(true);
    try {
      const img = await shrinkImage(f);
      const res = await addBoard(p.roomId, { kind: "photo", user_name: p.me, data: { img } });
      if (!res.ok) p.toast(res.message ?? "올리지 못했어요", "warn");
      else p.toast(sorted.length === 0 ? "🥇 오늘 첫 착석 인증이에요!" : "착석 인증샷을 올렸어요 📸");
      p.reload();
    } catch {
      p.toast("사진을 읽지 못했어요", "warn");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Win no={2} title="오늘의 착석 인증" badge={`${sorted.length}장`} tone="#D9472B">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[12.5px] font-semibold">출석하고 내 자리(책상·노트북·커피…) 한 장 찍어 올려요</p>
        <button
          type="button"
          disabled={busy}
          onClick={() => !p.need() && ref.current?.click()}
          className="btn btn-primary h-9 flex-none px-3 text-[12.5px]"
        >
          {busy ? "올리는 중…" : "📷 인증샷 올리기"}
        </button>
        <input
          ref={ref}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (f) void upload(f);
          }}
        />
      </div>
      {sorted.length === 0 ? (
        <p className="mt-2 text-[12px] font-semibold text-sub">아직 인증샷이 없어요. 오늘 첫 번째 착석 인증의 주인공은? 🥇</p>
      ) : (
        <div className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-4">
          {sorted.map((r, i) => (
            <button key={r.id} type="button" onClick={() => setView(r)} className="group relative overflow-hidden rounded-xl border border-line bg-[#F4EAD9]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={String(r.data.img ?? "")} alt={`${r.user_name}님의 착석 인증`} className="aspect-square w-full object-cover" />
              <span className="absolute inset-x-0 bottom-0 bg-black/55 px-1.5 py-0.5 text-left text-[10.5px] font-bold text-white">
                {i === 0 && "🥇 "}
                {r.user_name} · {timeOf(r.created_at)}
              </span>
            </button>
          ))}
        </div>
      )}
      <Modal open={!!view} onClose={() => setView(null)} title={view ? `📸 ${view.user_name}님의 자리` : ""}>
        {view && (
          // eslint-disable-next-line @next/next/no-img-element
          <>
            <img src={String(view.data.img ?? "")} alt="착석 인증샷" className="w-full rounded-xl" />
            <div className="mt-2 text-right">
              <PostActions row={view} ctx={{ ...p.ctx, reload: () => { setView(null); p.ctx.reload(); } }} editable={false} />
            </div>
          </>
        )}
      </Modal>
    </Win>
  );
}

/* --- 기수 정원 ---------------------------------------------------------------------- */

const TREES = ["🌳", "🌲", "🌴", "🌳", "🌸", "🌲", "🍎", "🌳", "🌼", "🌲"];

function Garden(p: Props & { rows: BoardRow[] }) {
  const n = p.rows.length;
  const goal = p.gardenGoal ?? 30;
  const top = [...latestCount(p.rows)].sort((a, b) => b[1] - a[1]).slice(0, 3);
  return (
    <Win no={3} title="이번 기수 정원" badge={`${n}그루`} tone="#2F6B4F">
      <div className="relative h-[92px] overflow-hidden rounded-xl border border-line" style={{ background: "linear-gradient(#BFE6FA 0 58%, #8FCB7A 58% 100%)" }}>
        <div className="absolute inset-x-2 bottom-2 flex flex-wrap-reverse gap-0.5 text-[22px] leading-none">
          {Array.from({ length: Math.min(n, 40) }, (_, i) => (
            <span key={i}>{TREES[i % TREES.length]}</span>
          ))}
          {n === 0 && <span className="text-[12px] font-bold text-ink/60">🌱 아직 빈 땅이에요</span>}
        </div>
      </div>
      <div className="mt-2 flex items-center justify-between text-[12.5px] font-bold">
        <span>지금 {n}그루</span>
        <span className="text-sub">{n >= goal ? "🎉 목표 달성!" : `목표 ${goal}그루까지 ${goal - n}그루`}</span>
      </div>
      <div className="mt-1 h-2 overflow-hidden rounded-full bg-[#E5DCCB]">
        <div className="h-full rounded-full bg-[#3E7D3A]" style={{ width: `${Math.min(100, (n / goal) * 100)}%` }} />
      </div>
      <p className="mt-2 text-[11.5px] font-semibold text-sub">
        누구든 스탠드를 켜고 50분 집중할 때마다 나무가 한 그루씩 자라요 🌱 기수가 끝나면 많이 심은 사람이 명예의 전당에 올라요.
      </p>
      {top.length > 0 && (
        <p className="mt-1 text-[12px] font-bold">
          🏆 {top.map(([name, c], i) => `${["🥇", "🥈", "🥉"][i]} ${name} ${c}그루`).join("  ")}
        </p>
      )}
    </Win>
  );
}

function latestCount(rows: BoardRow[]) {
  const m = new Map<string, number>();
  rows.forEach((r) => m.set(r.user_name, (m.get(r.user_name) ?? 0) + 1));
  return m;
}

/* --- 점심 -------------------------------------------------------------------------- */

function Lunch(p: Props & { lunches: BoardRow[]; joins: BoardRow[]; reload: () => void; need: () => boolean; ctx: Ctx }) {
  const [spin, setSpin] = useState(0);
  const [pick, setPick] = useState<string | null>(null);
  const [menu, setMenu] = useState("");
  const [time, setTime] = useState("12:30");
  const [spinning, setSpinning] = useState(false);
  const menus = LUNCH_MENUS;
  const seg = 360 / menus.length;
  const colors = ["#FFD75E", "#FF9E6E", "#A6D8F5", "#A9DEC9", "#F3C9DA"];

  function roll() {
    if (spinning) return;
    const idx = Math.floor(Math.random() * menus.length);
    const turns = 5 * 360;
    // 포인터는 위쪽(0deg). idx 칸의 가운데가 위로 오도록
    const target = turns + (360 - (idx * seg + seg / 2));
    setSpinning(true);
    setPick(null);
    setSpin((s) => s - (s % 360) + target);
    window.setTimeout(() => {
      setSpinning(false);
      setPick(menus[idx]);
      setMenu(menus[idx]);
    }, 2600);
  }

  async function post() {
    if (p.need() || !p.me) return;
    if (!menu.trim()) return p.toast("메뉴를 적거나 돌림판을 돌려 주세요", "info");
    const res = await addBoard(p.roomId, { kind: "lunch", user_name: p.me, text: menu.trim().slice(0, 30), data: { time } });
    if (!res.ok) return p.toast(res.message ?? "", "warn");
    p.toast(`🍚 ${menu} 같이 갈 사람 모집 시작!`);
    setMenu("");
    p.reload();
  }

  async function join(l: BoardRow) {
    if (p.need() || !p.me) return;
    const res = await addBoard(p.roomId, { kind: "join", user_name: p.me, target: l.id });
    if (res.ok) p.toast(`🙋 ${l.text} 같이 가요!`);
    p.reload();
  }

  const gradient = `conic-gradient(${menus.map((_, i) => `${colors[i % colors.length]} ${i * seg}deg ${(i + 1) * seg}deg`).join(",")})`;

  return (
    <Win no={4} title="오늘 점심 같이 먹어요" badge={`${p.lunches.length}건`} tone="#EBD35C">
      <p className="mb-2 text-[12.5px] font-semibold">먹고 싶은 메뉴를 올리면 같이 갈 사람이 🙋 손을 들어요</p>
      <div className="flex flex-wrap items-center gap-4">
        <div className="relative h-[150px] w-[150px] flex-none">
          <div className="absolute left-1/2 top-[-6px] z-10 -translate-x-1/2 text-[18px]">🔻</div>
          <div
            className="relative h-full w-full rounded-full border-4 border-white shadow-lift"
            style={{ background: gradient, transform: `rotate(${spin}deg)`, transition: spinning ? "transform 2.5s cubic-bezier(.17,.67,.2,1)" : "none" }}
          >
            {menus.map((m, i) => (
              <span
                key={m}
                className="absolute left-1/2 top-1/2 origin-left text-[9.5px] font-extrabold text-ink"
                style={{ transform: `rotate(${i * seg + seg / 2 - 90}deg) translateX(22px)` }}
              >
                {m}
              </span>
            ))}
          </div>
        </div>
        <div className="min-w-[180px] flex-1 space-y-2">
          <button type="button" onClick={roll} disabled={spinning} className="btn btn-soft h-9 w-full text-[12.5px]">
            🎡 {spinning ? "돌아가는 중…" : "메뉴 돌림판 돌리기"}
          </button>
          {pick && <p className="text-[13px] font-extrabold">오늘은 <span className="text-carrot">{pick}</span> 어때요?</p>}
          <div className="flex gap-1.5">
            <input value={menu} onChange={(e) => setMenu(e.target.value)} maxLength={30} placeholder="메뉴 (예: 국밥)" className="field h-9 flex-1 text-[13px]" />
            <input type="time" value={time} onChange={(e) => setTime(e.target.value)} className="field h-9 w-[118px] text-[12.5px]" />
          </div>
          <button type="button" onClick={post} className="btn btn-primary h-9 w-full text-[12.5px]">
            ＋ 점심 모집하기
          </button>
        </div>
      </div>
      <ul className="mt-3 space-y-1.5">
        {p.lunches.length === 0 && <li className="text-[12px] font-semibold text-sub">아직 올라온 점심이 없어요. 오늘 뭐 먹을지 먼저 올려 보세요! 🍽</li>}
        {p.lunches.map((l) => {
          const who = [...new Set(p.joins.filter((j) => j.target === l.id).map((j) => j.user_name))];
          const joined = !!p.me && (who.includes(p.me) || l.user_name === p.me);
          return (
            <li key={l.id} className="flex flex-wrap items-center gap-2 rounded-xl bg-[#FFF6EA] px-3 py-2 text-[12.5px]">
              <b className="text-[13.5px]">🍽 {l.text}</b>
              <span className="text-sub">{String(l.data.time ?? "")} · 모집 {l.user_name}</span>
              <span className="text-sub">🙋 {[l.user_name, ...who].join(", ")} ({who.length + 1}명)</span>
              <PostActions row={l} ctx={p.ctx} />
              <button
                type="button"
                disabled={joined}
                onClick={() => join(l)}
                className="ml-auto rounded-full bg-carrot px-2.5 py-1 text-[11.5px] font-extrabold text-white disabled:bg-line disabled:text-sub"
              >
                {joined ? "같이 가요 ✓" : "🙋 손 들기"}
              </button>
            </li>
          );
        })}
      </ul>
    </Win>
  );
}

/* --- 멤버 · 롤링페이퍼 --------------------------------------------------------------- */

function Members(p: Props & { profiles: BoardRow[]; rolling: BoardRow[]; reload: () => void; need: () => boolean; ctx: Ctx }) {
  const [onlyCollab, setOnlyCollab] = useState(false);
  const [edit, setEdit] = useState(false);
  const [paperTo, setPaperTo] = useState<string | null>(null);
  const latest = latestBy(p.profiles);
  const mine = p.me ? ((latest.get(p.me)?.data ?? {}) as ProfileData) : {};
  const list = [...latest.values()]
    .map((r) => ({ name: r.user_name, ...(r.data as ProfileData) }))
    .filter((m) => !onlyCollab || m.collab)
    .sort((a, b) => Number(b.name === p.me) - Number(a.name === p.me) || a.name.localeCompare(b.name, "ko"));
  const collabCount = [...latest.values()].filter((r) => (r.data as ProfileData).collab).length;

  return (
    <Win no={5} title="게으른즈 멤버" badge={`프로필 ${latest.size}명 · 협업 찾는 중 ${collabCount}명`} tone="#8EC9EE">
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <button type="button" className="btn btn-primary h-9 px-3 text-[12.5px]" onClick={() => !p.need() && setEdit(true)}>
          ✏️ 내 프로필 {latest.has(p.me ?? "") ? "고치기" : "만들기"}
        </button>
        <label className="ml-auto flex items-center gap-1.5 text-[12.5px] font-bold">
          <input type="checkbox" checked={onlyCollab} onChange={(e) => setOnlyCollab(e.target.checked)} className="h-4 w-4 accent-[#FF6A2C]" />
          🤝 협업 찾는 사람만 보기
        </label>
      </div>
      {list.length === 0 ? (
        <p className="text-[12.5px] font-semibold text-sub">아직 프로필이 없어요. 첫 번째로 자기소개를 남겨 보세요!</p>
      ) : (
        <div className="grid gap-2 sm:grid-cols-2">
          {list.map((m) => {
            const papers = p.rolling.filter((r) => r.target === m.name);
            const sameTown = !!mine.hometown && m.name !== p.me && m.hometown?.trim() === mine.hometown.trim();
            return (
              <article key={m.name} className={cn("rounded-xl border-2 bg-white p-3 text-[12.5px]", m.name === p.me ? "border-butter bg-[#FFFBEA]" : "border-ink/80")}>
                <header className="mb-1 flex items-center gap-1.5">
                  <b className="text-[14.5px]">{m.name}</b>
                  {m.name === p.me && <span className="rounded bg-carrot px-1 text-[10px] font-extrabold text-white">나</span>}
                  {sameTown && <span className="rounded bg-[#3E7D3A] px-1 text-[10px] font-extrabold text-white">🏡 같은 고향</span>}
                </header>
                {m.hometown && <p>📍 {m.hometown} 출신</p>}
                {m.job && <p>💼 {m.job}</p>}
                {m.recent && <p>🔨 요즘: {m.recent}</p>}
                {m.line && <p className="mt-0.5 italic text-sub">“{m.line}”</p>}
                {m.collab && (
                  <p className="mt-1.5 rounded-lg border border-dashed border-[#3B5BA9]/50 bg-[#EEF4FF] px-2 py-1 font-bold">🤝 협업 찾아요: {m.collab}</p>
                )}
                {m.insta && (
                  <a
                    className="mt-1 inline-block font-bold text-[#3B5BA9] underline"
                    href={`https://instagram.com/${m.insta.replace(/^@/, "")}`}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    📷 @{m.insta.replace(/^@/, "")}
                  </a>
                )}
                <button type="button" onClick={() => setPaperTo(m.name)} className="mt-2 block text-[11.5px] font-extrabold text-carrot">
                  📜 롤링페이퍼 {papers.length ? `${papers.length}장 보기 · 쓰기` : "쓰기"}
                </button>
              </article>
            );
          })}
        </div>
      )}
      {edit && p.me && <ProfileEditor {...p} me={p.me} initial={mine} close={() => setEdit(false)} />}
      {paperTo && <RollingPaper {...p} to={paperTo} papers={p.rolling.filter((r) => r.target === paperTo)} close={() => setPaperTo(null)} />}
    </Win>
  );
}

function ProfileEditor(p: Props & { me: string; initial: ProfileData; close: () => void; reload: () => void }) {
  const [f, setF] = useState<ProfileData>(p.initial);
  const fields: [keyof ProfileData, string, string][] = [
    ["hometown", "📍 출신", "예) 대구"],
    ["job", "💼 하는 일", "예) 영상 크리에이터"],
    ["recent", "🔨 요즘 하는 것", "예) 포트폴리오 정리"],
    ["line", "💬 한마디", "예) 매일 한 걸음"],
    ["insta", "📷 인스타 (선택)", "예) my_id"],
    ["collab", "🤝 협업 찾아요 (선택)", "예) 썸네일 같이 고민할 사람"],
  ];
  return (
    <Modal open onClose={p.close} title="✏️ 내 프로필">
      <form
        className="space-y-2"
        onSubmit={async (e) => {
          e.preventDefault();
          const clean = Object.fromEntries(Object.entries(f).map(([k, v]) => [k, String(v ?? "").trim().slice(0, 60)]));
          const res = await addBoard(p.roomId, { kind: "profile", user_name: p.me, data: clean, date: p.today });
          if (!res.ok) return p.toast(res.message ?? "", "warn");
          p.toast("프로필을 저장했어요 🐭");
          p.reload();
          p.close();
        }}
      >
        {fields.map(([k, label, ph]) => (
          <label key={k} className="block">
            <span className="text-[12px] font-bold text-sub">{label}</span>
            <input value={f[k] ?? ""} maxLength={60} placeholder={ph} onChange={(e) => setF({ ...f, [k]: e.target.value })} className="field mt-0.5 h-9 w-full text-[13px]" />
          </label>
        ))}
        <p className="text-[11px] font-semibold text-sub">프로필은 이 작업실에 들어온 사람 누구나 볼 수 있어요. 알리고 싶은 만큼만 적어 주세요.</p>
        <button className="btn btn-primary h-10 w-full text-[13px]">저장</button>
      </form>
    </Modal>
  );
}

function RollingPaper(p: Props & { to: string; papers: BoardRow[]; close: () => void; reload: () => void; need: () => boolean; ctx: Ctx }) {
  const [text, setText] = useState("");
  const [anon, setAnon] = useState(false);
  return (
    <Modal open onClose={p.close} title={`📜 ${p.to}님에게 롤링페이퍼`}>
      <div className="mb-3 max-h-[240px] space-y-1.5 overflow-y-auto">
        {p.papers.length === 0 && <p className="text-[12.5px] font-semibold text-sub">아직 아무도 안 썼어요. 첫 장을 채워 주세요 ✍️</p>}
        {p.papers.map((r) => (
          <p key={r.id} className="rounded-xl bg-[#FFF6EA] px-3 py-2 text-[13px] font-semibold">
            {r.text} <span className="text-[11px] text-sub">— {r.user_name}</span>{" "}
            <PostActions row={r} ctx={p.ctx} />
          </p>
        ))}
      </div>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (p.need() || !p.me || !text.trim()) return;
          const res = await addBoard(p.roomId, { kind: "rolling", user_name: anon ? "익명" : p.me, target: p.to, text: text.trim().slice(0, 200) });
          if (!res.ok) return p.toast(res.message ?? "", "warn");
          p.toast("롤링페이퍼를 남겼어요 📜");
          setText("");
          p.reload();
        }}
      >
        <textarea value={text} onChange={(e) => setText(e.target.value)} maxLength={200} rows={3} placeholder="고마웠던 점, 응원 한마디 (200자)" className="field w-full resize-none py-2 text-[13px]" />
        <div className="mt-2 flex items-center gap-2">
          <label className="flex items-center gap-1.5 text-[12.5px] font-bold">
            <input type="checkbox" checked={anon} onChange={(e) => setAnon(e.target.checked)} className="h-4 w-4 accent-[#FF6A2C]" />
            익명
          </label>
          <button className="btn btn-primary ml-auto h-9 px-4 text-[12.5px]">남기기</button>
        </div>
      </form>
    </Modal>
  );
}

/* --- 오늘의 좋은 소식 ----------------------------------------------------------------- */

function News(p: Props & { news: BoardRow[]; likes: BoardRow[]; reload: () => void; need: () => boolean; ctx: Ctx }) {
  const [text, setText] = useState("");
  const [anon, setAnon] = useState(false);
  const [liked, setLiked] = useState<string[]>([]);
  useEffect(() => {
    try {
      setLiked(JSON.parse(window.localStorage.getItem(LIKED_KEY) ?? "[]"));
    } catch {
      /* ignore */
    }
  }, []);
  const count = (id: string) => p.likes.filter((l) => l.target === id).length;
  async function like(r: BoardRow) {
    if (p.need() || !p.me || liked.includes(r.id)) return;
    const res = await addBoard(p.roomId, { kind: "like", user_name: p.me, target: r.id });
    if (!res.ok) return;
    const next = [...liked, r.id];
    setLiked(next);
    window.localStorage.setItem(LIKED_KEY, JSON.stringify(next.slice(-500)));
    p.reload();
  }
  return (
    <Win no={6} title="오늘의 좋은 소식" badge={`${p.news.length}개`} tone="#EBD35C">
      <p className="mb-2 text-[12.5px] font-semibold">작은 거라도 좋아요. 오늘 좋았던 일, 감사한 일, 자랑하고 싶은 일을 한 줄로!</p>
      <form
        className="flex flex-wrap gap-1.5"
        onSubmit={async (e) => {
          e.preventDefault();
          if (p.need() || !p.me || !text.trim()) return;
          const res = await addBoard(p.roomId, { kind: "news", user_name: anon ? "익명" : p.me, text: text.trim().slice(0, 120) });
          if (!res.ok) return p.toast(res.message ?? "", "warn");
          setText("");
          p.toast("좋은 소식을 나눴어요 ☀️");
          p.reload();
        }}
      >
        <input value={text} onChange={(e) => setText(e.target.value)} maxLength={120} placeholder="예: 면접 붙었어요! / 아침에 산책했어요" className="field h-9 min-w-[200px] flex-1 text-[13px]" />
        <label className="flex items-center gap-1 text-[12.5px] font-bold">
          <input type="checkbox" checked={anon} onChange={(e) => setAnon(e.target.checked)} className="h-4 w-4 accent-[#FF6A2C]" />
          익명
        </label>
        <button className="btn btn-primary h-9 px-3 text-[12.5px]">☀️ 나누기</button>
      </form>
      <ul className="mt-2 max-h-[340px] divide-y divide-dashed divide-line overflow-y-auto">
        {p.news.map((r) => (
          <li key={r.id} className="flex items-start gap-2 py-2 text-[13px]">
            <div className="flex-1">
              <p className="font-semibold">{r.text}</p>
              <p className="flex flex-wrap items-center gap-2 text-[10.5px] text-sub">
                <span>
                  {r.user_name} · {r.date} {timeOf(r.created_at)}
                </span>
                <PostActions row={r} ctx={p.ctx} />
              </p>
            </div>
            <button
              type="button"
              onClick={() => like(r)}
              className={cn("flex-none rounded-lg border px-2 py-0.5 text-[12px] font-extrabold", liked.includes(r.id) ? "border-[#E2453C] bg-[#FFE9E7] text-[#E2453C]" : "border-line bg-white")}
              aria-label="좋아요"
            >
              ❤️ {count(r.id) || ""}
            </button>
          </li>
        ))}
      </ul>
    </Win>
  );
}

/* --- 오늘의 노동요 ----------------------------------------------------------------- */

const SONG_COLORS = ["#8EC9EE", "#F2DD6B", "#E8553D", "#9CCB8A", "#C9A6E8"];

function Songs(p: Props & { songs: BoardRow[]; reload: () => void; need: () => boolean; ctx: Ctx }) {
  const [title, setTitle] = useState("");
  const [artist, setArtist] = useState("");
  const [line, setLine] = useState("");
  const [color, setColor] = useState(SONG_COLORS[0]);
  return (
    <Win no={7} title="오늘의 노동요" badge={`${p.songs.length}곡`} tone="#8EC9EE">
      <p className="mb-2 text-[12.5px] font-semibold">작업할 때 듣는 노래를 한 곡 남겨요. 누르면 유튜브에서 바로 찾아 줘요.</p>
      <form
        className="grid gap-1.5 sm:grid-cols-[1fr_1fr]"
        onSubmit={async (e) => {
          e.preventDefault();
          if (p.need() || !p.me) return;
          if (!title.trim()) return p.toast("곡 이름을 적어 주세요", "info");
          const res = await addBoard(p.roomId, {
            kind: "song",
            user_name: p.me,
            text: line.trim().slice(0, 80),
            data: { title: title.trim().slice(0, 60), artist: artist.trim().slice(0, 40), color },
          });
          if (!res.ok) return p.toast(res.message ?? "", "warn");
          setTitle("");
          setArtist("");
          setLine("");
          p.toast("노동요를 걸어 뒀어요 🎵");
          p.reload();
        }}
      >
        <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={60} placeholder="곡 이름" className="field h-9 text-[13px]" />
        <input value={artist} onChange={(e) => setArtist(e.target.value)} maxLength={40} placeholder="가수 (선택)" className="field h-9 text-[13px]" />
        <input value={line} onChange={(e) => setLine(e.target.value)} maxLength={80} placeholder="한 줄 (예: 마감 전에 꼭 이거)" className="field h-9 text-[13px] sm:col-span-2" />
        <div className="flex items-center gap-1.5 sm:col-span-2">
          {SONG_COLORS.map((c) => (
            <button
              key={c}
              type="button"
              aria-label={`색 ${c}`}
              onClick={() => setColor(c)}
              className={cn("h-6 w-6 rounded-full border-2", color === c ? "border-ink" : "border-transparent")}
              style={{ background: c }}
            />
          ))}
          <button className="btn btn-primary ml-auto h-9 px-3 text-[12.5px]">걸어 두기</button>
        </div>
      </form>
      <ul className="mt-3 space-y-1.5">
        {p.songs.length === 0 && <li className="text-[12px] font-semibold text-sub">아직 걸린 노래가 없어요.</li>}
        {p.songs.map((r) => {
          const t = String(r.data.title ?? "");
          const a = String(r.data.artist ?? "");
          return (
            <li key={r.id} className="flex items-start gap-2 border-l-4 bg-white/70 py-1.5 pl-2.5 pr-2 text-[12.5px]" style={{ borderColor: String(r.data.color ?? "#8EC9EE") }}>
              <div className="flex-1">
                <a
                  href={`https://www.youtube.com/results?search_query=${encodeURIComponent(`${t} ${a}`)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-extrabold underline decoration-dotted underline-offset-2"
                >
                  {t}
                </a>
                {a && <span className="text-sub"> · {a}</span>}
                {r.text && <p className="font-semibold">{r.text}</p>}
                <p className="flex flex-wrap items-center gap-2 text-[10.5px] text-sub">
                  <span>{r.user_name} · {timeOf(r.created_at)}</span>
                  <PostActions row={r} ctx={p.ctx} />
                </p>
              </div>
            </li>
          );
        })}
      </ul>
    </Win>
  );
}

/* --- 바라는 점 -------------------------------------------------------------------- */

function Feedback(p: Props & { need: () => boolean }) {
  const [text, setText] = useState("");
  return (
    <Win no={8} title="게으른즈에 바라는 점" badge="호스트만 읽어요" tone="#6F685D" defaultOpen={false}>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (p.need() || !p.me || !text.trim()) return;
          const res = await addBoard(p.roomId, { kind: "feedback", user_name: p.me, text: text.trim().slice(0, 300) });
          if (!res.ok) return p.toast(res.message ?? "", "warn");
          setText("");
          p.toast("호스트에게 전했어요. 고마워요 💌");
        }}
      >
        <textarea value={text} onChange={(e) => setText(e.target.value)} maxLength={300} rows={3} placeholder="이런 게 있으면 좋겠어요, 이건 불편해요… (300자)" className="field w-full resize-none py-2 text-[13px]" />
        <button className="btn btn-primary mt-2 h-9 px-4 text-[12.5px]">보내기</button>
      </form>
    </Win>
  );
}
