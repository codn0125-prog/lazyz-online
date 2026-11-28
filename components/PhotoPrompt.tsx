"use client";

/* 책상에 앉으면 뜨는 "착석 인증샷 올리기" 팝업 (하루 한 번) */

import { useRef, useState } from "react";
import { Modal } from "./Modal";
import { markPhotoPrompted, uploadDeskPhoto } from "@/lib/board";

interface Props {
  open: boolean;
  onClose: () => void;
  roomId: string | null;
  me: string | null;
  seatLabel: string;
  onUploaded: () => void;
  toast: (m: string, kind?: "ok" | "info" | "warn") => void;
}

export function PhotoPrompt({ open, onClose, roomId, me, seatLabel, onUploaded, toast }: Props) {
  const ref = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<string | null>(null);

  function close() {
    markPhotoPrompted();
    setPreview(null);
    onClose();
  }

  async function upload(f: File) {
    if (!me) return;
    setPreview(URL.createObjectURL(f));
    setBusy(true);
    try {
      const res = await uploadDeskPhoto(roomId, me, f);
      if (!res.ok) return toast(res.message ?? "올리지 못했어요", "warn");
      toast("착석 인증샷을 올렸어요 📸 오늘의 착석 인증에 떴어요");
      onUploaded();
      close();
    } catch {
      toast("사진을 읽지 못했어요", "warn");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open={open} onClose={close} title="착석 인증 한 장 찍어요">
      <p className="text-[13.5px] font-semibold leading-relaxed">
        {seatLabel}에 앉았어요. 지금 내 자리(책상·노트북·커피…)를 한 장 찍어 올리면 다들 볼 수 있어요.
      </p>
      {preview && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={preview} alt="올릴 사진 미리보기" className="mt-3 max-h-[260px] w-full rounded-[8px] border-[1.5px] border-ink object-cover" />
      )}
      <div className="mt-4 flex gap-2">
        <button type="button" disabled={busy} onClick={() => ref.current?.click()} className="btn btn-primary h-12 flex-[2] text-[14px]">
          {busy ? "올리는 중…" : "📷 지금 찍어 올리기"}
        </button>
        <button type="button" onClick={close} className="btn btn-line h-12 flex-1 text-[13px]">
          나중에
        </button>
      </div>
      <p className="mt-2 font-mono text-[10.5px] text-sub">하루에 한 번만 물어봐요. 나중에 ‘오늘의 착석 인증’에서도 올릴 수 있어요.</p>
      <input
        ref={ref}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) void upload(f);
        }}
      />
    </Modal>
  );
}
