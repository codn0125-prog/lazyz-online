"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useToast } from "@/components/Toast";
import {
  adminSaveRoom,
  adminVerify,
  cohortDates,
  fetchCheckins,
  fetchRooms,
  isSupabaseConfigured,
  seedDemo,
} from "@/lib/data";
import {
  downloadText,
  kst,
  settleDates,
  settlementCsv,
  weekDates,
  WEEKDAY_LABEL,
  type SettleCell,
} from "@/lib/time";
import { CHECKIN_LABEL, DEPOSIT, type LazyCheckin, type LazyRoom } from "@/lib/types";
import { cn, won } from "@/lib/utils";
import { adminRemove, fetchFeedback, type BoardRow } from "@/lib/board";
import { adminResetMember } from "@/lib/data";

const cellView: Record<SettleCell, { label: string; cls: string }> = {
  present: { label: "✓", cls: "bg-mint-soft text-mint-deep" },
  late1: { label: "3", cls: "bg-[#FFF6DD] text-[#9A6C00]" },
  late2: { label: "4", cls: "bg-[#FFEFC7] text-[#8A6100]" },
  late3: { label: "5", cls: "bg-[#FFE2B8] text-[#8A5300]" },
  absent: { label: "✕", cls: "bg-[#FFD3BD] text-[#A63A22]" },
  pending: { label: "–", cls: "bg-[#F6F0E6] text-[#C4B49C]" },
};

const PIN_KEY = "lazyz-online-host-pin";

function hhmm(iso: string) {
  const c = kst(new Date(iso));
  return `${String(c.hours).padStart(2, "0")}:${String(c.minutes).padStart(2, "0")}`;
}

export default function AdminPage() {
  const toast = useToast();
  const [pin, setPin] = useState<string | null>(null);
  const [pinDraft, setPinDraft] = useState("");
  const [checking, setChecking] = useState(false);

  useEffect(() => {
    const saved = window.sessionStorage.getItem(PIN_KEY);
    if (saved) adminVerify(saved).then((ok) => ok && setPin(saved));
  }, []);

  async function login() {
    setChecking(true);
    const ok = await adminVerify(pinDraft.trim());
    setChecking(false);
    if (!ok) return toast("PIN이 올바르지 않아요", "warn");
    window.sessionStorage.setItem(PIN_KEY, pinDraft.trim());
    setPin(pinDraft.trim());
  }

  if (!pin) {
    return (
      <main className="flex min-h-screen items-center justify-center px-4">
        <div className="card w-full max-w-[360px] p-6 text-center">
          <p className="text-[34px]">🎤</p>
          <h1 className="mt-1 text-[19px] font-extrabold">호스트 페이지</h1>
          <p className="mt-1 text-[12.5px] text-sub">호스트 PIN을 입력해 주세요.</p>
          <input
            type="password"
            inputMode="numeric"
            autoFocus
            className="field mt-4 text-center tracking-[0.4em]"
            placeholder="••••"
            value={pinDraft}
            onChange={(e) => setPinDraft(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && void login()}
          />
          <button type="button" onClick={login} disabled={checking || !pinDraft} className="btn btn-primary mt-3 h-12 w-full">
            {checking ? "확인 중…" : "들어가기"}
          </button>
          {!isSupabaseConfigured && (
            <p className="mt-3 text-[11px] text-[#A08D76]">데모 모드 PIN: 0000 (NEXT_PUBLIC_DEMO_ADMIN_PIN 으로 변경)</p>
          )}
          <Link href="/" className="mt-4 inline-block text-[12px] font-bold text-sub underline underline-offset-2">
            ← 작업실로
          </Link>
        </div>
      </main>
    );
  }

  return <HostDashboard pin={pin} onLogout={() => { window.sessionStorage.removeItem(PIN_KEY); setPin(null); }} />;
}

function HostDashboard({ pin, onLogout }: { pin: string; onLogout: () => void }) {
  const toast = useToast();
  const [rooms, setRooms] = useState<LazyRoom[]>([]);
  const [roomId, setRoomId] = useState<string>("");
  const [records, setRecords] = useState<LazyCheckin[]>([]);
  const [dayIdx, setDayIdx] = useState(0);
  const [loading, setLoading] = useState(false);
  const [draft, setDraft] = useState<{ title: string; meet_url: string; start_date: string; start_time: string }>({
    title: "",
    meet_url: "",
    start_date: "",
    start_time: "10:30",
  });
  const today = kst().date;

  const room = rooms.find((r) => r.id === roomId) ?? null;
  const dates = useMemo(() => cohortDates(room, today), [room, today]);

  const loadRooms = useCallback(async () => {
    const list = await fetchRooms();
    setRooms(list);
    setRoomId((cur) => cur || list.find((r) => r.is_active)?.id || list[0]?.id || "");
  }, []);

  useEffect(() => {
    void loadRooms();
  }, [loadRooms]);

  useEffect(() => {
    if (!room) return;
    setDraft({
      title: room.title,
      meet_url: room.meet_url ?? "",
      start_date: room.start_date ?? weekDates(today)[0],
      start_time: room.start_time,
    });
    const i = cohortDates(room, today).indexOf(today);
    setDayIdx(i >= 0 ? i : 0);
  }, [room, today]);

  const load = useCallback(async () => {
    if (!room) return;
    setLoading(true);
    try {
      setRecords(await fetchCheckins(room.id, dates));
    } catch (e) {
      toast(e instanceof Error ? e.message : "불러오기 실패", "warn");
    } finally {
      setLoading(false);
    }
  }, [room, dates, toast]);

  useEffect(() => {
    void load();
  }, [load]);

  const settle = useMemo(() => settleDates(records, dates, new Date(), room?.start_time ?? "10:30"), [records, dates, room]);
  const dayRecords = records.filter((r) => r.date === dates[dayIdx]);

  async function save(asNew: boolean) {
    const res = await adminSaveRoom(
      pin,
      {
        id: asNew ? null : roomId,
        title: draft.title,
        meet_url: draft.meet_url.trim() || null,
        start_date: draft.start_date ? weekDates(draft.start_date)[0] : null,
        start_time: draft.start_time || "10:30",
      },
      asNew ? true : room?.is_active ?? false
    );
    if (!res.ok) return toast(res.message, "warn");
    toast(asNew ? "새 기수를 만들고 활성화했어요" : "저장했어요");
    await loadRooms();
    setRoomId(res.room.id);
  }

  async function activate() {
    if (!room) return;
    const res = await adminSaveRoom(pin, { ...room, id: room.id }, true);
    if (!res.ok) return toast(res.message, "warn");
    toast("이 기수를 작업실에 연결했어요");
    await loadRooms();
  }

  return (
    <main className="mx-auto max-w-[1100px] px-4 pb-12 pt-5">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <p className="text-[11px] font-extrabold text-carrot">🎤 호스트</p>
          <h1 className="text-[24px] font-extrabold tracking-[-0.02em]">게으른즈 운영</h1>
        </div>
        <div className="flex gap-2">
          <Link href="/" className="btn btn-line h-9 px-3 text-[12px]">
            작업실로
          </Link>
          <button type="button" onClick={onLogout} className="btn btn-soft h-9 px-3 text-[12px]">
            로그아웃
          </button>
        </div>
      </div>

      {/* 기수 & Meet 설정 */}
      <section className="card mt-4 p-4 sm:p-5">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-[15px] font-extrabold">기수 · Meet 링크</h2>
          <select
            className="ml-auto rounded-xl border border-line bg-paper px-3 py-2 text-[13px] font-bold"
            value={roomId}
            onChange={(e) => setRoomId(e.target.value)}
          >
            {rooms.map((r) => (
              <option key={r.id} value={r.id}>
                {r.is_active ? "● " : ""}
                {r.title}
              </option>
            ))}
          </select>
          {room && !room.is_active && (
            <button type="button" onClick={activate} className="btn btn-ink h-9 px-3 text-[12px]">
              작업실에 연결
            </button>
          )}
        </div>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <label className="block">
            <span className="label">기수 이름</span>
            <input className="field mt-1" value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} />
          </label>
          <label className="block">
            <span className="label">Google Meet 링크</span>
            <input
              className="field mt-1"
              placeholder="https://meet.google.com/abc-defg-hij"
              value={draft.meet_url}
              onChange={(e) => setDraft({ ...draft, meet_url: e.target.value })}
            />
          </label>
          <label className="block">
            <span className="label">기수 시작일 (그 주 월~금이 정산 기간)</span>
            <input
              type="date"
              className="field mt-1"
              value={draft.start_date}
              onChange={(e) => setDraft({ ...draft, start_date: e.target.value })}
            />
          </label>
          <label className="block">
            <span className="label">출석 기준 시각</span>
            <input
              type="time"
              className="field mt-1"
              value={draft.start_time}
              onChange={(e) => setDraft({ ...draft, start_time: e.target.value })}
            />
          </label>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" onClick={() => save(false)} disabled={!room} className="btn btn-primary h-10 px-4 text-[13px]">
            저장
          </button>
          <button type="button" onClick={() => save(true)} className="btn btn-line h-10 px-4 text-[13px]">
            + 새 기수로 저장
          </button>
        </div>
      </section>

      {/* 정산 */}
      <section className="card mt-4 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-[15px] font-extrabold">주간 정산 · {room?.title}</h2>
            <p className="text-[11.5px] font-semibold text-sub">
              {dates[0]} ~ {dates[4]} · 보증금 {won(DEPOSIT)} − 지각비 = 환급 · 깎인 금액은 개근자 N빵
            </p>
          </div>
          <div className="flex gap-2">
            <button type="button" onClick={() => void load()} className="btn btn-soft h-9 px-3 text-[12px]">
              새로고침
            </button>
            {!isSupabaseConfigured && room && (
              <button
                type="button"
                onClick={() => {
                  seedDemo(room.id, dates);
                  void load();
                  toast("데모 출석 기록을 채웠어요", "info");
                }}
                className="btn btn-line h-9 px-3 text-[12px]"
              >
                데모 기록 채우기
              </button>
            )}
            <button
              type="button"
              disabled={!settle.rows.length}
              onClick={() => {
                downloadText(settlementCsv(settle), `lazyz-settlement-${dates[0]}.csv`);
                toast("CSV를 내려받았어요");
              }}
              className="btn btn-ink h-9 px-3 text-[12px]"
            >
              ⬇ CSV 다운로드
            </button>
          </div>
        </div>

        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Stat label="참가자" value={`${settle.rows.length}명`} />
          <Stat label="지각비 풀 (차감 합계)" value={won(settle.pool)} tone="text-carrot" />
          <Stat label="개근자" value={`${settle.perfectCount}명`} tone="text-mint-deep" />
          <Stat label="개근 1인 보너스" value={won(settle.bonusEach)} sub={settle.remainder ? `단수 ${won(settle.remainder)} 이월` : undefined} />
        </div>

        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[680px] border-separate border-spacing-y-1 text-[12px]">
            <thead>
              <tr className="text-[10.5px] font-bold text-sub">
                <th className="px-2 text-left">닉네임</th>
                {dates.map((d, i) => (
                  <th key={d} className="w-9 text-center">
                    {WEEKDAY_LABEL[i]}
                  </th>
                ))}
                <th className="px-2 text-right">누적 지각비</th>
                <th className="px-2 text-right">환급액</th>
                <th className="px-2 text-right">N빵 보너스</th>
                <th className="px-2 text-right">최종 지급</th>
              </tr>
            </thead>
            <tbody>
              {settle.rows.map((r) => (
                <tr key={r.name} className="bg-[#FBF5EA]">
                  <td className="rounded-l-xl px-2.5 py-2 font-extrabold">
                    {r.name}
                    {r.perfect && <span className="ml-1 text-[10px] text-mint-deep">개근</span>}
                  </td>
                  {r.cells.map((c, i) => (
                    <td key={i} className="text-center">
                      <span className={cn("inline-flex h-6 w-6 items-center justify-center rounded-md text-[10.5px] font-extrabold", cellView[c].cls)}>
                        {cellView[c].label}
                      </span>
                    </td>
                  ))}
                  <td className="px-2 text-right font-bold text-[#A63A22]">{r.totalPenalty ? won(r.totalPenalty) : "-"}</td>
                  <td className="px-2 text-right font-bold">{won(r.refund)}</td>
                  <td className="px-2 text-right font-bold text-mint-deep">{r.bonus ? `+${won(r.bonus)}` : "-"}</td>
                  <td className="rounded-r-xl px-2.5 text-right font-extrabold">{won(r.payout)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {loading && <p className="py-3 text-center text-[12px] text-sub">불러오는 중…</p>}
          {!loading && settle.rows.length === 0 && <p className="py-4 text-center text-[12px] text-sub">이 기수에는 아직 출석 기록이 없어요.</p>}
        </div>
        <p className="mt-2 text-[10.5px] leading-relaxed text-[#A08D76]">
          ✓ 출석 · 3/4/5 = 지각 1~3단계(천 원) · ✕ 불참·미출석 1만 원 · – 아직 안 온 날. 지각비가 보증금보다 많으면 환급 0원
          (차감은 보증금 한도까지). 기수 기간에 한 번도 출석하지 않은 사람은 표에 나오지 않아요.
        </p>
      </section>

      {/* 날짜별 */}
      <section className="card mt-4 p-4 sm:p-5">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-[15px] font-extrabold">날짜별 출석</h2>
          <div className="ml-auto flex gap-1">
            {dates.map((d, i) => (
              <button
                key={d}
                type="button"
                onClick={() => setDayIdx(i)}
                className={cn(
                  "rounded-full px-3 py-1 text-[12px] font-bold",
                  dayIdx === i ? "bg-ink text-white" : "bg-[#F4EAD9] text-sub"
                )}
              >
                {WEEKDAY_LABEL[i]} {d.slice(5).replace("-", "/")}
              </button>
            ))}
          </div>
        </div>
        {dayRecords.length === 0 ? (
          <p className="mt-3 text-[12px] text-sub">이 날은 출석 기록이 없어요.</p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[560px] text-[12.5px]">
              <thead>
                <tr className="border-b border-line text-left text-[10.5px] text-sub">
                  <th className="py-1.5">출석 시각</th>
                  <th>닉네임</th>
                  <th>판정</th>
                  <th className="text-right">지각비</th>
                  <th>오늘 할 일</th>
                  <th className="text-center">완주</th>
                </tr>
              </thead>
              <tbody>
                {dayRecords.map((r) => (
                  <tr key={r.id} className="border-b border-dashed border-line">
                    <td className="py-2 tabular-nums">{hhmm(r.checked_at)}</td>
                    <td className="font-extrabold">{r.user_name}</td>
                    <td>{CHECKIN_LABEL[r.status]}</td>
                    <td className="text-right tabular-nums">{r.penalty_amount ? won(r.penalty_amount) : "-"}</td>
                    <td className="max-w-[260px] truncate pl-3 text-sub">{r.todo_text}</td>
                    <td className="text-center">{r.is_completed ? "✅" : ""}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      <MemberReset pin={pin} />
      <FeedbackList pin={pin} roomId={roomId || null} />
    </main>
  );
}

function Stat({ label, value, tone, sub }: { label: string; value: string; tone?: string; sub?: string }) {
  return (
    <div className="rounded-xl bg-[#FBF5EA] px-3 py-2">
      <p className="text-[10px] font-bold text-sub">{label}</p>
      <p className={cn("mt-0.5 text-[16px] font-extrabold", tone)}>{value}</p>
      {sub && <p className="text-[9.5px] font-semibold text-[#A08D76]">{sub}</p>}
    </div>
  );
}

/** 게으른즈에 바라는 점 (호스트만) */
function FeedbackList({ pin, roomId }: { pin: string; roomId: string | null }) {
  const toast = useToast();
  const [rows, setRows] = useState<BoardRow[] | null>(null);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let alive = true;
    fetchFeedback(pin, roomId)
      .then((r) => alive && setRows(r))
      .catch(() => alive && setRows([]));
    return () => {
      alive = false;
    };
  }, [pin, roomId, tick]);
  return (
    <section className="card mt-4 p-4 sm:p-5">
      <h2 className="section-title">바라는 점 · 신고</h2>
      {!rows ? (
        <p className="text-[13px] text-sub">불러오는 중…</p>
      ) : rows.length === 0 ? (
        <p className="text-[13px] text-sub">아직 받은 의견이 없어요.</p>
      ) : (
        <ul className="divide-y divide-line">
          {rows.map((r) => (
            <li key={r.id} className="py-2 text-[13px]">
              {r.kind === "report" && (
                <p className="mb-0.5 flex items-center gap-2 text-[11px] font-extrabold text-carrot">
                  신고 · {String(r.data.reason ?? "")}
                  {r.target && (
                    <button
                      type="button"
                      className="btn btn-line h-7 px-2 text-[11px]"
                      onClick={async () => {
                        if (!window.confirm("신고된 글을 내릴까요?")) return;
                        const ok = await adminRemove(pin, r.target!);
                        toast(ok ? "글을 내렸어요" : "이미 없거나 내리지 못했어요", ok ? "ok" : "warn");
                        setTick((t) => t + 1);
                      }}
                    >
                      글 내리기
                    </button>
                  )}
                </p>
              )}
              <p className="font-semibold">{r.text}</p>
              <p className="text-[11px] text-sub">
                {r.user_name} · {new Date(r.created_at).toLocaleString("ko-KR", { timeZone: "Asia/Seoul" })}
              </p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** 닉네임 비밀번호 초기화 */
function MemberReset({ pin }: { pin: string }) {
  const toast = useToast();
  const [name, setName] = useState("");
  return (
    <section className="card mt-4 p-4 sm:p-5">
      <h2 className="section-title">닉네임 비밀번호 초기화</h2>
      <p className="mt-1 text-[12.5px] font-semibold text-sub">
        멤버가 비밀번호를 잊었을 때 초기화하면, 다음 출석 때 새 번호를 정할 수 있어요. 출석 기록은 그대로예요.
      </p>
      <form
        className="mt-3 flex gap-2"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!name.trim()) return;
          if (!window.confirm(`${name.trim()}님의 닉네임 비밀번호를 초기화할까요?`)) return;
          const ok = await adminResetMember(pin, name);
          toast(ok ? `${name.trim()}님 비밀번호를 초기화했어요` : "그 닉네임은 비밀번호가 없어요", ok ? "ok" : "info");
          setName("");
        }}
      >
        <input value={name} onChange={(e) => setName(e.target.value)} maxLength={20} placeholder="닉네임" className="field h-10 flex-1 py-2 text-[14px]" />
        <button className="btn btn-primary h-10 px-4 text-[13px]">초기화</button>
      </form>
    </section>
  );
}
