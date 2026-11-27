"use client";

import Link from "next/link";
import { fmtClock, phaseClock, PHASES, type PhaseNow } from "@/lib/time";
import type { Prefs } from "@/lib/data";
import type { KstClock } from "@/lib/time";
import { cn } from "@/lib/utils";

const SOUNDS: { key: Prefs["sound"]; label: string; title: string }[] = [
  { key: "off", label: "🔇", title: "끄기" },
  { key: "rain", label: "🌧️", title: "빗소리" },
  { key: "fire", label: "🔥", title: "장작 타는 소리" },
  { key: "lofi", label: "🎧", title: "로파이" },
];

interface Props {
  roomTitle: string;
  meetUrl: string;
  startTime: string;
  clock: KstClock | null;
  phaseNow: PhaseNow | null;
  simulated: boolean;
  online: number;
  connected: boolean;
  prefs: Prefs;
  onPrefs: (p: Prefs) => void;
  demoControls: boolean;
  onSim: (hhmmss: string | null) => void;
}

export function ControlBar(props: Props) {
  const { clock, phaseNow, startTime, prefs } = props;
  const key = phaseNow?.phase.key;
  const rejoin = key === "break";
  const clockText = clock
    ? `${String(clock.hours).padStart(2, "0")}:${String(clock.minutes).padStart(2, "0")}:${String(clock.seconds).padStart(2, "0")}`
    : "--:--:--";

  return (
    <header className="sticky top-0 z-40 border-b border-black/10 bg-[#142A22]/95 text-white backdrop-blur-md">
      <div className="mx-auto flex max-w-[1320px] flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2 sm:px-4">
        {/* 브랜드 */}
        <Link href="/" className="flex items-center gap-1.5">
          <span className="text-[20px]">🐭</span>
          <span className="font-hand text-[22px] font-bold leading-none text-butter">게으른즈</span>
          <span className="hidden text-[11px] font-bold text-white/60 md:inline">온라인 작업실</span>
        </Link>
        <span className="hidden items-center gap-1.5 rounded-full bg-white/10 px-2 py-0.5 text-[10.5px] font-bold text-white/80 sm:inline-flex">
          <span className={cn("h-1.5 w-1.5 rounded-full", props.connected ? "dot-live" : "bg-white/40")} />
          {props.online}명 접속 · {props.roomTitle}
        </span>

        {/* 타이머 */}
        <div className="order-3 flex w-full min-w-0 items-center gap-3 rounded-2xl bg-white/[0.07] px-3 py-1.5 lg:order-none lg:w-auto lg:flex-1">
          <div className="min-w-0">
            <p className="truncate text-[13.5px] font-extrabold text-butter">{phaseNow?.phase.label ?? "불러오는 중"}</p>
            <p className="truncate text-[10px] font-semibold text-white/55">
              KST {clockText}
              {props.simulated && " · 시뮬레이션"}
            </p>
          </div>
          <span className="stat-num ml-auto text-[26px] leading-none sm:text-[28px]">
            {phaseNow ? (key === "after" ? "끝!" : fmtClock(phaseNow.remainSec)) : "--:--"}
          </span>
          <div className="hidden w-[220px] gap-0.5 xl:flex">
            {PHASES.map((p) => {
              const active = key === p.key;
              const passed = phaseNow ? phaseNow.offsetSec >= p.to * 60 : false;
              return (
                <div key={p.key} style={{ flex: p.to - p.from }} title={`${p.label} ${phaseClock(p.from, startTime)}~`}>
                  <div className="h-1.5 overflow-hidden rounded-full bg-white/15">
                    <div
                      className={cn("h-full", p.badge === "focus" ? "bg-carrot" : "bg-butter")}
                      style={{ width: passed ? "100%" : active ? `${(phaseNow?.progress ?? 0) * 100}%` : "0%" }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Meet */}
        <div className="group relative ml-auto lg:ml-0">
          <a
            href={props.meetUrl}
            target="_blank"
            rel="noopener noreferrer"
            className={cn(
              "btn btn-primary h-10 whitespace-nowrap px-3.5 text-[13px]",
              rejoin && "animate-pulse ring-2 ring-butter"
            )}
          >
            📹 <span className="hidden sm:inline">Google Meet</span> 캠방 {rejoin ? "재입장" : "입장"}
          </a>
          <span className={cn("tip", rejoin && "is-open")}>
            ⏱ 무료 Google Meet는 1회 60분 제한이 있어요. 1교시가 끝나는 <b>11:25 휴식 시간</b>에 같은 링크로 다시
            들어와 주세요.
          </span>
        </div>

        {/* 사운드 */}
        <div className="flex items-center gap-1 rounded-2xl bg-white/[0.07] p-1">
          {SOUNDS.map((s) => (
            <button
              key={s.key}
              type="button"
              title={s.title}
              aria-label={s.title}
              aria-pressed={prefs.sound === s.key}
              onClick={() => props.onPrefs({ ...prefs, sound: s.key })}
              className={cn(
                "h-8 w-8 rounded-xl text-[15px] transition",
                prefs.sound === s.key ? "bg-butter" : "hover:bg-white/10"
              )}
            >
              {s.label}
            </button>
          ))}
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={prefs.volume}
            aria-label="볼륨"
            onChange={(e) => props.onPrefs({ ...prefs, volume: Number(e.target.value) })}
            className="mx-1 hidden w-16 accent-[#FFD75E] sm:block"
          />
        </div>

        {/* 테마 */}
        <button
          type="button"
          onClick={() => props.onPrefs({ ...prefs, theme: prefs.theme === "forest" ? "night" : "forest" })}
          className="h-10 whitespace-nowrap rounded-2xl bg-white/[0.07] px-3 text-[12px] font-bold hover:bg-white/15"
          title="테마 전환"
        >
          {prefs.theme === "forest" ? "🌿 숲속 산사" : "📚 심야 독서실"}
        </button>

        <Link href="/admin/" className="hidden text-[11.5px] font-bold text-white/55 hover:text-white md:inline">
          호스트
        </Link>
      </div>

      {props.demoControls && (
        <div className="border-t border-white/10 bg-black/20">
          <div className="no-scrollbar mx-auto flex max-w-[1320px] items-center gap-1.5 overflow-x-auto px-3 py-1.5 text-[10.5px] sm:px-4">
            <span className="flex-none font-bold text-white/50">🧪 데모 교시 전환</span>
            {[
              { label: "오픈 전", t: "10:20:00" },
              { label: "입장", t: "10:26:00" },
              { label: "출석 마감", t: "10:30:30" },
              { label: "지각1", t: "10:33:00" },
              { label: "1교시", t: "10:45:00" },
              { label: "휴식", t: "11:26:00" },
              { label: "2교시", t: "11:40:00" },
              { label: "마무리", t: "12:26:00" },
              { label: "종료", t: "12:40:00" },
            ].map((b) => (
              <button
                key={b.t}
                type="button"
                onClick={() => props.onSim(b.t)}
                className="flex-none rounded-full border border-white/15 px-2 py-0.5 font-bold text-white/80 hover:bg-white/10"
              >
                {b.label}
              </button>
            ))}
            <button
              type="button"
              onClick={() => props.onSim(null)}
              className="flex-none rounded-full bg-white/15 px-2 py-0.5 font-bold text-white"
            >
              실제 시간
            </button>
          </div>
        </div>
      )}
    </header>
  );
}
