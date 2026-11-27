"use client";

import type { Seat } from "@/lib/world";
import { seatLabel, type MeAvatar } from "@/lib/useWorldController";

interface Props {
  me: MeAvatar | null;
  seated: boolean;
  near: Seat | null;
  onSit: () => void;
  onStand: () => void;
  onNeedName: () => void;
  onAutoSit?: () => void;
  online?: number;
  topInfo?: string;
  mobileHint?: string;
  desktopHint?: string;
}

/** 맵 위에 겹치는 하단 안내 + 앉기/일어나기 버튼 (2D·3D 공용) */
export function WorldHud(props: Props) {
  const { me, seated, near } = props;
  return (
    <>
      {props.topInfo && (
        <div className="pointer-events-none absolute left-2.5 top-2.5 flex items-center gap-1.5 rounded-full bg-black/50 px-2.5 py-1 text-[11px] font-bold text-white">
          <span className="h-1.5 w-1.5 rounded-full bg-[#5BD48A]" />
          {props.topInfo}
        </div>
      )}
      {me && !seated && !near && props.onAutoSit && (
        <div className="pointer-events-none absolute inset-x-0 bottom-12 flex justify-center px-3">
          <button
            type="button"
            onClick={props.onAutoSit}
            className="pointer-events-auto flex items-center gap-2 rounded-full bg-[#FFF1C9] px-5 py-2.5 text-[13.5px] font-extrabold text-ink shadow-lift ring-1 ring-black/10 hover:bg-butter"
          >
            <span className="h-3 w-3 rounded-full bg-white shadow-inner" />
            지금 {props.online ?? 1}명 접속 · 빈자리 앉기
          </button>
        </div>
      )}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-between gap-2 p-2.5">
        <span className="hidden rounded-full bg-black/45 px-2.5 py-1 text-[10.5px] font-bold text-white/90 sm:inline">
          {props.desktopHint ?? "⌨️ 방향키/WASD 이동 · E 앉기/일어나기 · 클릭으로 이동"}
        </span>
        <span className="rounded-full bg-black/45 px-2.5 py-1 text-[10.5px] font-bold text-white/90 sm:hidden">
          {props.mobileHint ?? "👆 탭해서 이동 · 책상 탭하면 착석"}
        </span>
        {me && (seated || near) && (
          <button
            type="button"
            onClick={() => (seated ? props.onStand() : props.onSit())}
            className="pointer-events-auto btn btn-primary h-10 px-4 text-[13px]"
          >
            {seated ? "🚶 일어나기 (E)" : `🪑 ${near ? seatLabel(near) : ""}에 앉기 (E)`}
          </button>
        )}
      </div>
      {!me && (
        <button
          type="button"
          onClick={props.onNeedName}
          className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-2xl bg-ink/85 px-5 py-3 text-[14px] font-extrabold text-white shadow-lift"
        >
          ✏️ 닉네임을 적으면 작업실에 들어갈 수 있어요
        </button>
      )}
    </>
  );
}
