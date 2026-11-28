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
  onFocusMode?: () => void;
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
        <div className="pointer-events-none absolute left-2.5 top-2.5 flex items-center gap-1.5 rounded-[6px] border border-white/20 bg-ink/80 px-2.5 py-1 font-mono text-[11px] text-paper">
          <span className="h-1.5 w-1.5 rounded-full bg-[#5BD48A]" />
          {props.topInfo}
        </div>
      )}
      {me && !seated && !near && props.onAutoSit && (
        <div className="pointer-events-none absolute inset-x-0 bottom-[calc(var(--hud-b,0px)+52px)] flex justify-center px-3">
          <button
            type="button"
            onClick={props.onAutoSit}
            className="pointer-events-auto btn bg-paper px-5 py-2.5 text-[14px] text-ink shadow-lift hover:bg-butter"
          >
            빈자리 앉기 →<span className="font-mono text-[11px] font-semibold text-sub">지금 {props.online ?? 1}명</span>
          </button>
        </div>
      )}
      <div className="pointer-events-none absolute inset-x-0 bottom-[var(--hud-b,0px)] flex items-end justify-between gap-2 p-2.5">
        <span className="hidden rounded-[6px] bg-ink/75 px-2.5 py-1 font-mono text-[10.5px] text-paper/90 sm:inline">
          {props.desktopHint ?? "방향키·WASD 이동 / Space 점프 / E 앉기·일어나기 / 클릭해서 이동"}
        </span>
        <span className="rounded-[6px] bg-ink/75 px-2.5 py-1 font-mono text-[10.5px] text-paper/90 sm:hidden">
          {props.mobileHint ?? "탭해서 이동 / 책상 탭하면 착석"}
        </span>
        {me && seated && props.onFocusMode && (
          <button type="button" onClick={props.onFocusMode} className="pointer-events-auto btn btn-ink ml-auto h-10 px-3 text-[12.5px]">
            폰 내려놓기
          </button>
        )}
        {me && (seated || near) && (
          <button
            type="button"
            onClick={() => (seated ? props.onStand() : props.onSit())}
            className="pointer-events-auto btn btn-primary h-10 px-4 text-[13px]"
          >
            {seated ? "일어나기 (E)" : `${near ? seatLabel(near) : ""}에 앉기 (E)`}
          </button>
        )}
      </div>
      {!me && (
        <button
          type="button"
          onClick={props.onNeedName}
          className="btn absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 bg-paper px-5 py-3 text-[14px] text-ink shadow-lift"
        >
          닉네임을 적으면 작업실에 들어갈 수 있어요 →
        </button>
      )}
    </>
  );
}
