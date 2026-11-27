/** 3D 작업실 로딩 화면 (three.js 없이 먼저 보여 줌) */
export function Loading3D() {
  return (
    <div className="absolute inset-0 z-10 grid place-items-center bg-[#142A22]">
      <div className="w-[220px] text-center text-white">
        <p className="font-hand text-[24px] font-bold text-butter">자리에 앉는 중…</p>
        <div className="mt-3 h-2 overflow-hidden rounded-full bg-white/15">
          <div className="h-full w-1/2 animate-[loadbar_1.1s_ease-in-out_infinite] rounded-full bg-butter" />
        </div>
        <p className="mt-2 text-[11px] font-semibold text-white/55">3D 작업실을 불러오고 있어요</p>
      </div>
    </div>
  );
}
