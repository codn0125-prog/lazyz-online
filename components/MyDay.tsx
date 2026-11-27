"use client";

/* 나의 하루: 컨디션 · 주로 하는 일 · 내일 와요? · 오늘 목표 ○△× · 내일 첫 50분 할 일 + 이번 주 결산 카드 */

import { useEffect, useState } from "react";
import { addBoard, CATEGORIES, CONDITIONS, fetchBoard, latestBy, RSVP, type DailyData } from "@/lib/board";
import type { SettleCell, SettleRow } from "@/lib/time";
import { cn } from "@/lib/utils";

interface Props {
  me: string;
  roomId: string | null;
  today: string;
  dates: string[];
  checkinTodo: string | null;
  myRow: SettleRow | null;
  toast: (m: string, kind?: "ok" | "info" | "warn") => void;
  onSaved: () => void;
}

const WD = "일월화수목금토";

function nextWeekday(today: string) {
  const d = new Date(`${today}T12:00:00+09:00`);
  do d.setTime(d.getTime() + 86400000);
  while (d.getDay() === 0 || d.getDay() === 6);
  const key = new Date(d.getTime() + 9 * 3600000).toISOString().slice(0, 10);
  return { key, label: `${d.getMonth() + 1}/${d.getDate()}(${WD[d.getDay()]})` };
}

export function MyDay(p: Props) {
  const [d, setD] = useState<DailyData>({});
  const [goal, setGoal] = useState("");
  const [carry, setCarry] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const tomorrow = nextWeekday(p.today);

  useEffect(() => {
    if (!p.today || !p.me) return;
    let alive = true;
    fetchBoard(p.roomId, ["daily"]).then((rows) => {
      if (!alive) return;
      const mine = rows.filter((r) => r.user_name === p.me);
      const todayRow = latestBy(mine.filter((r) => r.date === p.today)).get(p.me);
      if (todayRow) {
        setD(todayRow.data as DailyData);
        setGoal(todayRow.text);
      } else {
        setD({});
        setGoal(p.checkinTodo ?? "");
      }
      const prev = mine
        .filter((r) => r.date < p.today && (r.data as DailyData).next)
        .sort((a, b) => b.created_at.localeCompare(a.created_at))[0];
      setCarry(prev ? String((prev.data as DailyData).next) : null);
      setDirty(false);
    });
    return () => {
      alive = false;
    };
  }, [p.me, p.roomId, p.today, p.checkinTodo]);

  const set = (patch: Partial<DailyData>) => {
    setD((x) => ({ ...x, ...patch }));
    setDirty(true);
  };

  async function save() {
    const res = await addBoard(p.roomId, { kind: "daily", user_name: p.me, text: goal.trim().slice(0, 80), data: { ...d, next: d.next?.slice(0, 60) } });
    if (!res.ok) return p.toast(res.message ?? "", "warn");
    setDirty(false);
    p.toast("오늘의 하루를 저장했어요 · 목표 보드에 떴어요 🎯");
    p.onSaved();
  }

  return (
    <section className="card p-4">
      <div className="mb-2 flex items-center justify-between">
        <h2 className="text-[14px] font-extrabold">📒 나의 하루</h2>
        <button type="button" className="text-[11.5px] font-extrabold text-carrot" onClick={() => p.myRow && saveWeekSettleCard(p.me, p.dates, p.myRow).then((ok) => p.toast(ok ? "이번 주 결산 카드를 저장했어요 📸" : "저장에 실패했어요", ok ? "ok" : "warn"))}>
          🧾 이번 주 결산 카드
        </button>
      </div>

      {carry && (
        <p className="mb-2 rounded-xl border border-dashed border-[#3E7D3A]/60 bg-[#F0F8EC] px-3 py-2 text-[12px] font-bold">
          📌 어제의 내가 남긴 오늘 첫 50분 할 일: <span className="text-[#2E6B2A]">{carry}</span>
        </p>
      )}

      <Row label="오늘 컨디션">
        {CONDITIONS.map((c) => (
          <button key={c} type="button" onClick={() => set({ condition: c })} className={cn("h-9 w-9 rounded-xl border text-[18px]", d.condition === c ? "border-carrot bg-[#FFF1E8]" : "border-line bg-white")}>
            {c}
          </button>
        ))}
      </Row>
      <Row label="오늘 주로 하는 일">
        {CATEGORIES.map((c) => (
          <Pill key={c} on={d.category === c} onClick={() => set({ category: c })}>
            {c}
          </Pill>
        ))}
      </Row>
      <label className="mt-2 block">
        <span className="text-[11.5px] font-bold text-sub">🎯 오늘 목표 (하나만, 끝나면 ○△×)</span>
        <input
          value={goal}
          maxLength={80}
          onChange={(e) => {
            setGoal(e.target.value);
            setDirty(true);
          }}
          placeholder="예) 영상 컷편집 끝내기"
          className="field mt-0.5 h-9 w-full text-[13px]"
        />
      </label>
      <Row label="오늘 목표 결과">
        {(["○", "△", "×"] as const).map((r) => (
          <button
            key={r}
            type="button"
            onClick={() => set({ result: r })}
            className={cn(
              "h-9 w-11 rounded-xl border text-[17px] font-black",
              d.result === r ? "border-ink bg-ink text-white" : "border-line bg-white",
              r === "○" ? "text-[#2E9E5B]" : r === "△" ? "text-[#E0A21B]" : "text-[#D94C3D]",
              d.result === r && "text-white"
            )}
          >
            {r}
          </button>
        ))}
      </Row>
      <label className="mt-2 block">
        <span className="text-[11.5px] font-bold text-sub">📌 내일 첫 50분에 할 일 (내일 아침 나에게 보여요)</span>
        <input value={d.next ?? ""} maxLength={60} onChange={(e) => set({ next: e.target.value })} placeholder="예) 어제 하던 썸네일 마무리" className="field mt-0.5 h-9 w-full text-[13px]" />
      </label>
      <Row label={`📅 내일 ${tomorrow.label} 올 거예요?`}>
        {RSVP.map((r) => (
          <Pill key={r} on={d.rsvp === r} onClick={() => set({ rsvp: r })}>
            {r}
          </Pill>
        ))}
      </Row>
      <button type="button" onClick={save} className={cn("btn mt-3 h-10 w-full text-[13px]", dirty ? "btn-primary" : "btn-soft")}>
        {dirty ? "💾 저장하기" : "저장됨 ✓"}
      </button>
    </section>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="mt-2">
      <p className="mb-1 text-[11.5px] font-bold text-sub">{label}</p>
      <div className="flex flex-wrap gap-1">{children}</div>
    </div>
  );
}

function Pill({ on, children, onClick }: { on?: boolean; children: React.ReactNode; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className={cn("rounded-lg border px-2 py-1 text-[12px] font-bold", on ? "border-ink bg-ink text-white" : "border-line bg-white")}>
      {children}
    </button>
  );
}

/* --- 이번 주 결산 카드 (1080×1350) ---------------------------------------------------- */

const CELL: Record<SettleCell, [string, string]> = {
  present: ["출석", "#2E9E5B"],
  late1: ["지각", "#E0A21B"],
  late2: ["지각", "#E0A21B"],
  late3: ["지각", "#E07A1B"],
  absent: ["불참", "#D94C3D"],
  pending: ["-", "#B9AE9C"],
};

async function saveWeekSettleCard(name: string, dates: string[], row: SettleRow) {
  const W = 1080;
  const H = 1350;
  const cv = document.createElement("canvas");
  cv.width = W;
  cv.height = H;
  const c = cv.getContext("2d");
  if (!c) return false;
  c.fillStyle = "#FFF8EC";
  c.fillRect(0, 0, W, H);
  c.fillStyle = "#142A22";
  c.fillRect(0, 0, W, 260);
  c.fillStyle = "#FFD75E";
  c.textAlign = "center";
  c.font = "800 70px 'Pretendard Variable', Pretendard, sans-serif";
  c.fillText("이번 주 결산", W / 2, 140);
  c.fillStyle = "#FFFFFF";
  c.font = "600 38px 'Pretendard Variable', Pretendard, sans-serif";
  c.fillText(`${name} · 게으른즈 온라인`, W / 2, 210);
  const cw = 168;
  const gap = (W - 120 - cw * dates.length) / Math.max(1, dates.length - 1);
  dates.forEach((d, i) => {
    const x = 60 + i * (cw + gap);
    const [label, color] = CELL[row.cells[i] ?? "pending"];
    c.fillStyle = "#FFFFFF";
    c.strokeStyle = "#E5DCCB";
    c.lineWidth = 4;
    c.beginPath();
    c.roundRect(x, 340, cw, 220, 28);
    c.fill();
    c.stroke();
    c.fillStyle = "#6B5642";
    c.font = "700 36px 'Pretendard Variable', Pretendard, sans-serif";
    c.fillText(WD[new Date(`${d}T12:00:00+09:00`).getDay()], x + cw / 2, 400);
    c.fillStyle = color;
    c.font = "800 44px 'Pretendard Variable', Pretendard, sans-serif";
    c.fillText(label, x + cw / 2, 500);
  });
  const lines: [string, string][] = [
    ["보증금", "10,000원"],
    ["지각비", `-${row.deducted.toLocaleString()}원`],
    ["돌려받을 돈", `${row.refund.toLocaleString()}원`],
    ["개근 보너스", row.perfect ? `+${row.bonus.toLocaleString()}원` : "-"],
  ];
  lines.forEach(([k, v], i) => {
    const y = 690 + i * 110;
    c.textAlign = "left";
    c.fillStyle = "#6B5642";
    c.font = "700 42px 'Pretendard Variable', Pretendard, sans-serif";
    c.fillText(k, 120, y);
    c.textAlign = "right";
    c.fillStyle = "#2A211A";
    c.font = "800 50px 'Pretendard Variable', Pretendard, sans-serif";
    c.fillText(v, W - 120, y);
  });
  c.textAlign = "center";
  c.fillStyle = row.perfect ? "#2E9E5B" : "#2A211A";
  c.font = "900 64px 'Pretendard Variable', Pretendard, sans-serif";
  c.fillText(row.perfect ? "🏆 개근! 수고했어요" : `받을 돈 ${row.payout.toLocaleString()}원`, W / 2, 1180);
  c.fillStyle = "#8A7458";
  c.font = "600 30px 'Pretendard Variable', Pretendard, sans-serif";
  c.fillText("#게으른즈 #이번주결산", W / 2, 1270);
  const blob = await new Promise<Blob | null>((r) => cv.toBlob(r, "image/png"));
  if (!blob) return false;
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "lazyz-week-settle.png";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  return true;
}
