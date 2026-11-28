"use client";

/* 폰 내려놓기 모드: 화면을 켠 채 까맣게, 교시 남은 시간만 크게. 다른 앱으로 나가면 "폰 확인" 횟수를 세요. */

import { useEffect, useRef, useState } from "react";

interface Props {
  open: boolean;
  onClose: (leaves: number, minutes: number) => void;
  phaseLabel: string;
  remainSec: number | null;
  todo: string;
}

type WakeLock = { release: () => Promise<void> };

export function FocusMode({ open, onClose, phaseLabel, remainSec, todo }: Props) {
  const [leaves, setLeaves] = useState(0);
  const [back, setBack] = useState(false);
  const [lockOk, setLockOk] = useState<boolean | null>(null);
  const started = useRef(0);
  const lock = useRef<WakeLock | null>(null);

  useEffect(() => {
    if (!open) return;
    started.current = Date.now();
    setLeaves(0);
    setBack(false);
    const nav = navigator as Navigator & { wakeLock?: { request: (t: "screen") => Promise<WakeLock> } };
    const grab = async () => {
      try {
        lock.current = (await nav.wakeLock?.request("screen")) ?? null;
        setLockOk(!!lock.current);
      } catch {
        setLockOk(false);
      }
    };
    void grab();
    const vis = () => {
      if (document.visibilityState === "hidden") setLeaves((n) => n + 1);
      else {
        setBack(true);
        void grab(); // 다시 보이면 화면 켜짐 다시 요청
        window.setTimeout(() => setBack(false), 4000);
      }
    };
    document.addEventListener("visibilitychange", vis);
    const esc = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("visibilitychange", vis);
      window.removeEventListener("keydown", esc);
      void lock.current?.release().catch(() => undefined);
      lock.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  function close() {
    onClose(leaves, Math.round((Date.now() - started.current) / 60000));
  }

  if (!open) return null;
  const mm = remainSec !== null ? String(Math.floor(remainSec / 60)).padStart(2, "0") : "--";
  const ss = remainSec !== null ? String(remainSec % 60).padStart(2, "0") : "--";
  return (
    <div className="fixed inset-0 z-[80] flex flex-col items-center justify-center bg-[#0B0B0A] px-6 text-[#CFC8B8]" role="dialog" aria-label="폰 내려놓기 모드">
      <p className="font-mono text-[12px] tracking-[0.2em] text-[#7A7366]">폰 내려놓기</p>
      <p className="mt-6 font-serif text-[18px] text-[#E8E1D0]">{phaseLabel}</p>
      <p className="mt-2 font-mono text-[84px] font-semibold leading-none tracking-[-0.04em] text-[#F3EFE6] sm:text-[120px]">
        {mm}:{ss}
      </p>
      {todo && <p className="mt-6 max-w-[420px] text-center text-[15px] font-semibold text-[#A9A193]">오늘 할 일 — {todo}</p>}
      <p className="mt-10 font-mono text-[12px] text-[#7A7366]">
        폰 확인 {leaves}번{lockOk === false ? " · 이 브라우저는 화면 켜 두기를 못 해요" : lockOk ? " · 화면이 꺼지지 않아요" : ""}
      </p>
      {back && leaves > 0 && (
        <p className="mt-3 rounded-[6px] border border-[#3A3630] px-3 py-1.5 text-[13px] font-bold text-[#EBD35C]">다시 왔네요. 폰은 엎어 두고 계속해요</p>
      )}
      <button
        type="button"
        onClick={close}
        className="absolute bottom-8 rounded-[8px] border border-[#3A3630] px-5 py-2.5 text-[13px] font-bold text-[#A9A193] hover:border-[#7A7366] hover:text-[#E8E1D0]"
      >
        다시 작업실로
      </button>
    </div>
  );
}
