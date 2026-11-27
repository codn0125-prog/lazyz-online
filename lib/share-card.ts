function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawMouse(ctx: CanvasRenderingContext2D, cx: number, cy: number, scale = 1) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);
  ctx.fillStyle = "#7DBDE8";
  ctx.beginPath();
  ctx.arc(-30, -26, 24, 0, Math.PI * 2);
  ctx.arc(30, -26, 24, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#F2C7C0";
  ctx.beginPath();
  ctx.arc(-30, -26, 13, 0, Math.PI * 2);
  ctx.arc(30, -26, 13, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#A6D8F5";
  ctx.beginPath();
  ctx.ellipse(0, 4, 40, 36, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#F7EEE2";
  ctx.beginPath();
  ctx.ellipse(0, 16, 24, 17, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#241C15";
  ctx.beginPath();
  ctx.arc(-15, -4, 5.2, 0, Math.PI * 2);
  ctx.arc(15, -4, 5.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#fff";
  ctx.beginPath();
  ctx.arc(-13, -6, 1.8, 0, Math.PI * 2);
  ctx.arc(17, -6, 1.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#E0736A";
  ctx.beginPath();
  ctx.ellipse(0, 10, 6, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#7DBDE8";
  ctx.lineWidth = 2.4;
  ctx.lineCap = "round";
  [-8, 0, 8].forEach((offset) => {
    ctx.beginPath();
    ctx.moveTo(-22, 14 + offset);
    ctx.lineTo(-44, 10 + offset);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(22, 14 + offset);
    ctx.lineTo(44, 10 + offset);
    ctx.stroke();
  });
  ctx.restore();
}

/* --- 온라인 게으른즈 완주 인증 카드 (9:16) ---------------------------------- */

interface LazyCardInput {
  date: string; // YYYY-MM-DD
  userName: string;
  todoText: string;
  statusLabel: string;
  checkedAt: string; // "10:29"
  fileName?: string;
}

function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, maxLines: number) {
  const lines: string[] = [];
  let line = "";
  for (const ch of Array.from(text)) {
    const test = line + ch;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = ch;
      if (lines.length === maxLines) break;
    } else {
      line = test;
    }
  }
  if (lines.length < maxLines && line) lines.push(line);
  if (lines.length === maxLines && lines.join("").length < Array.from(text).length) {
    lines[maxLines - 1] = `${lines[maxLines - 1].slice(0, -1)}…`;
  }
  return lines;
}

async function downloadCanvas(canvas: HTMLCanvasElement, fileName: string) {
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
  if (!blob) return false;
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 2000);
  return true;
}

export async function saveLazyCard(input: LazyCardInput): Promise<boolean> {
  try {
    if (typeof document !== "undefined" && document.fonts?.ready) {
      await document.fonts.ready;
    }
    const canvas = document.createElement("canvas");
    canvas.width = 1080;
    canvas.height = 1920;
    const ctx = canvas.getContext("2d");
    if (!ctx) return false;
    const W = 1080;

    // 배경: 밤하늘 작업실
    const bg = ctx.createLinearGradient(0, 0, 0, 1920);
    bg.addColorStop(0, "#1C2A4A");
    bg.addColorStop(1, "#0E2F25");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, 1920);
    ctx.fillStyle = "rgba(255,215,94,0.9)";
    [
      [140, 120, 4],
      [930, 90, 5],
      [820, 210, 3],
      [260, 260, 3],
      [990, 330, 4],
      [80, 380, 3],
    ].forEach(([x, y, r]) => {
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    });

    // 상단 문구
    ctx.textAlign = "center";
    ctx.fillStyle = "#FFD75E";
    ctx.font = "700 40px 'Gaegu', 'Pretendard Variable', sans-serif";
    ctx.fillText("게으른즈 온라인", W / 2, 230);
    ctx.fillStyle = "#FFFFFF";
    ctx.font = "900 92px 'Pretendard Variable', sans-serif";
    ctx.fillText("오늘 2시간 완주!", W / 2, 345);

    // 카드
    ctx.fillStyle = "#FBF3E4";
    roundRect(ctx, 80, 430, 920, 1180, 60);
    ctx.fill();

    // 책상 + 쥐
    ctx.fillStyle = "#E7D2AE";
    roundRect(ctx, 250, 760, 580, 70, 20);
    ctx.fill();
    ctx.fillStyle = "#C9A97A";
    ctx.fillRect(290, 830, 34, 90);
    ctx.fillRect(756, 830, 34, 90);
    drawMouse(ctx, W / 2, 660, 1.5);
    ctx.fillStyle = "#6B5BD2";
    roundRect(ctx, 600, 700, 140, 60, 10); // 노트북
    ctx.fill();
    ctx.fillStyle = "#FFD75E";
    ctx.beginPath();
    ctx.arc(330, 735, 22, 0, Math.PI * 2); // 머그
    ctx.fill();

    // 완료 도장
    ctx.save();
    ctx.translate(830, 560);
    ctx.rotate(-0.2);
    ctx.strokeStyle = "#FF6A2C";
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.arc(0, 0, 82, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = "#FF6A2C";
    ctx.font = "900 46px 'Pretendard Variable', sans-serif";
    ctx.fillText("완주", 0, 16);
    ctx.restore();

    // 날짜·닉네임
    const [y, m, d] = input.date.split("-");
    const dow = ["일", "월", "화", "수", "목", "금", "토"][
      new Date(`${input.date}T00:00:00Z`).getUTCDay()
    ];
    ctx.fillStyle = "#7D6B57";
    ctx.font = "600 34px 'Pretendard Variable', sans-serif";
    ctx.fillText(`${y}. ${Number(m)}. ${Number(d)} (${dow}) · 10:30–12:30`, W / 2, 1010);
    ctx.fillStyle = "#2A211A";
    ctx.font = "900 74px 'Pretendard Variable', sans-serif";
    ctx.fillText(input.userName, W / 2, 1105);

    // 출석 상태 칩
    ctx.font = "800 34px 'Pretendard Variable', sans-serif";
    const chip = `${input.statusLabel} · ${input.checkedAt} 입실`;
    const chipW = ctx.measureText(chip).width + 80;
    ctx.fillStyle = input.statusLabel === "출석" ? "#E1F4EA" : "#FFEBDD";
    roundRect(ctx, (W - chipW) / 2, 1150, chipW, 76, 38);
    ctx.fill();
    ctx.fillStyle = input.statusLabel === "출석" ? "#0E6B4C" : "#C2410C";
    ctx.fillText(chip, W / 2, 1201);

    // 할 일
    ctx.strokeStyle = "#EADFCB";
    ctx.lineWidth = 3;
    ctx.setLineDash([10, 12]);
    ctx.beginPath();
    ctx.moveTo(160, 1290);
    ctx.lineTo(920, 1290);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = "#7D6B57";
    ctx.font = "700 32px 'Pretendard Variable', sans-serif";
    ctx.fillText("✅ 오늘 끝낸 일", W / 2, 1365);
    ctx.fillStyle = "#2A211A";
    ctx.font = "800 50px 'Pretendard Variable', sans-serif";
    wrapLines(ctx, input.todoText || "오늘 할 일", 760, 3).forEach((line, i) => {
      ctx.fillText(line, W / 2, 1450 + i * 66);
    });

    // 푸터
    ctx.fillStyle = "rgba(255,255,255,0.75)";
    ctx.font = "600 32px 'Pretendard Variable', sans-serif";
    ctx.fillText("내일 10:30, 작업실에서 만나요", W / 2, 1720);
    ctx.fillStyle = "rgba(255,255,255,0.45)";
    ctx.font = "500 28px 'Pretendard Variable', sans-serif";
    ctx.fillText("#게으른즈 #온라인작업실 #모닝루틴", W / 2, 1775);
    ctx.textAlign = "left";

    return await downloadCanvas(canvas, input.fileName ?? `lazyz-${input.date}.png`);
  } catch {
    return false;
  }
}
