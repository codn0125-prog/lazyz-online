"use client";

import { useEffect, type ReactNode } from "react";

export function Modal({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-black/40 p-0 sm:items-center sm:p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="max-h-[88vh] w-full max-w-[560px] animate-rise overflow-y-auto rounded-t-[26px] bg-paper p-5 shadow-lift sm:rounded-[26px]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-[17px] font-extrabold">{title}</h2>
          <button type="button" onClick={onClose} aria-label="닫기" className="h-8 w-8 rounded-full bg-[#F4EAD9] text-[15px] font-bold">
            ✕
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
