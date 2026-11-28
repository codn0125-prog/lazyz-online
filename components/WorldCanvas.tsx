"use client";

import { useEffect, useRef, useState } from "react";
import { drawAmbient, drawAvatar, drawDesk, drawLabels, renderStatic, THEMES } from "@/lib/draw";
import type { StatusBadge, ThemeKey } from "@/lib/types";
import { ALL_SEATS, BOARD, DESKS, hitTest, PODIUM, TILE, WORLD_H, WORLD_W, tileOf } from "@/lib/world";
import { useWorldController, type WorldProps } from "@/lib/useWorldController";
import { WorldHud } from "./WorldHud";

export type { MeAvatar } from "@/lib/useWorldController";

export function WorldCanvas(props: WorldProps) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const ctl = useWorldController(props);
  const { propsRef, pos, path, near, nearRef, actions } = ctl;
  const view = useRef({ w: 0, h: 0, scale: 1, dpr: 1, camX: 0, camY: 0 });
  const hover = useRef<{ x: number; y: number } | null>(null);
  const [cursor, setCursor] = useState("default");

  /* --- 크기 ---------------------------------------------------------------------- */
  useEffect(() => {
    const wrap = wrapRef.current;
    const canvas = canvasRef.current;
    if (!wrap || !canvas) return;
    const resize = () => {
      const w = wrap.clientWidth;
      const fit = w / WORLD_W;
      const scale = w >= 640 ? fit : Math.max(fit, 1.45);
      const h = Math.min(WORLD_H * scale, Math.max(360, window.innerHeight * 0.74));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      canvas.style.height = `${h}px`;
      view.current = { ...view.current, w, h, scale, dpr };
      staticCache.current = null;
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(wrap);
    window.addEventListener("resize", resize);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", resize);
    };
  }, []);

  const staticCache = useRef<{ canvas: HTMLCanvasElement; theme: ThemeKey; k: number } | null>(null);

  /* --- 게임 루프 ------------------------------------------------------------------ */
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    let raf = 0;
    let last = performance.now();

    const frame = (t: number) => {
      const dt = Math.min(0.05, (t - last) / 1000);
      last = t;
      const P = propsRef.current;
      const me = P.me;
      const p = pos.current;
      const v = view.current;
      const theme = THEMES[P.theme];

      const moving = me ? ctl.stepRef.current(dt) : false;

      /* 카메라 */
      const S = v.scale;
      const viewWW = v.w / S;
      const viewWH = v.h / S;
      const focusX = me ? p.x : WORLD_W / 2;
      const focusY = me ? p.y : WORLD_H / 2;
      const targetX = Math.max(0, Math.min(WORLD_W - viewWW, focusX - viewWW / 2));
      const targetY = Math.max(0, Math.min(WORLD_H - viewWH, focusY - viewWH / 2));
      v.camX += (targetX - v.camX) * Math.min(1, dt * 6);
      v.camY += (targetY - v.camY) * Math.min(1, dt * 6);
      if (viewWW >= WORLD_W) v.camX = (WORLD_W - viewWW) / 2;
      if (viewWH >= WORLD_H) v.camY = 0;

      /* 배경 캐시 */
      const kk = S * v.dpr;
      let cache = staticCache.current;
      if (!cache || cache.theme !== P.theme || cache.k !== kk) {
        const off = document.createElement("canvas");
        off.width = Math.ceil(WORLD_W * kk);
        off.height = Math.ceil(WORLD_H * kk);
        const octx = off.getContext("2d")!;
        octx.imageSmoothingEnabled = false;
        octx.setTransform(kk, 0, 0, kk, 0, 0);
        renderStatic(theme, octx);
        cache = { canvas: off, theme: P.theme, k: kk };
        staticCache.current = cache;
      }

      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.imageSmoothingEnabled = false;
      ctx.fillStyle = theme.wallTop;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(cache.canvas, -v.camX * kk, -v.camY * kk);

      /* 동적 오브젝트 (y 정렬) */
      ctx.setTransform(kk, 0, 0, kk, -v.camX * kk, -v.camY * kk);
      const occupied = new Map<number, boolean>();
      for (const r of P.remotesRef.current.values()) occupied.set(r.seatIndex, true);
      if (me && P.seatIndex >= 0) occupied.set(P.seatIndex, true);

      type Item = { y: number; draw: () => void };
      const items: Item[] = DESKS.map((d, i) => ({
        y: d.desk.y * TILE + 14,
        draw: () => drawDesk(ctx, theme, i, !!occupied.get(i), me ? P.seatIndex === i : false, t),
      }));
      type Lbl = { x: number; y: number; name: string; badge: StatusBadge; todo: string; isMe: boolean; atDesk: boolean; emote?: string };
      const labels: Lbl[] = [];
      for (const r of P.remotesRef.current.values()) {
        items.push({
          y: r.y,
          draw: () => drawAvatar(ctx, r.x, r.y - hop(r.jumpAt ?? 0), r.color, r.dir, r.moving || Math.hypot(r.tx - r.x, r.ty - r.y) > 1, r.seatIndex >= 0, t),
        });
        labels.push({ x: r.x, y: r.y, name: r.userName, badge: r.statusBadge, todo: r.todoText, isMe: false, atDesk: r.seatIndex >= 0 && r.seatIndex < 100, emote: r.emoteUntil && r.emoteUntil > Date.now() ? r.emote : undefined });
      }
      if (me) {
        items.push({ y: p.y + 0.1, draw: () => drawAvatar(ctx, p.x, p.y - hop(ctl.jumpAt.current), me.color, p.dir, moving, P.seatIndex >= 0, t) });
        labels.push({ x: p.x, y: p.y, name: me.userName, badge: me.badge, todo: me.todo, isMe: true, atDesk: P.seatIndex >= 0 && P.seatIndex < 100, emote: me.emote });
      }
      items.sort((a, b) => a.y - b.y);
      items.forEach((it) => it.draw());

      // 이동 목표 표시
      if (path.current.length) {
        const g = path.current[path.current.length - 1];
        ctx.strokeStyle = "rgba(255,106,44,0.8)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.ellipse(g.x, g.y - 2, 5 + Math.sin(t / 150), 2.5, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      // 근처 빈 자리 하이라이트
      if (nearRef.current && me && P.seatIndex < 0) {
        const s = nearRef.current;
        ctx.strokeStyle = "rgba(255,106,44,0.9)";
        ctx.setLineDash([2, 2]);
        ctx.strokeRect(s.hit.x + 2, s.hit.y + 2, s.hit.w - 4, s.hit.h - 4);
        ctx.setLineDash([]);
      }
      drawAmbient(ctx, theme);

      /* 라벨 (화면 좌표) */
      ctx.setTransform(v.dpr, 0, 0, v.dpr, 0, 0);
      const deskGap = 4 * TILE * S - 6;
      labels
        .sort((a, b) => a.y - b.y)
        .forEach((l) => {
          const sx = (l.x - v.camX) * S;
          const headY = (l.y - 26 - (l.atDesk ? 0 : 0)) * S;
          const hovered =
            hover.current && Math.abs(hover.current.x - l.x) < 16 && hover.current.y < l.y + 4 && hover.current.y > l.y - 40;
          const compact = l.atDesk && !hovered && deskGap < 150;
          drawLabels(ctx, theme, sx, headY - v.camY * S, l.name, l.badge, l.todo, l.isMe, true, compact, deskGap);
          if (l.emote) {
            ctx.font = "22px sans-serif";
            ctx.textAlign = "center";
            ctx.fillText(l.emote, sx + 18, headY - v.camY * S + 6 - Math.abs(Math.sin(performance.now() / 160)) * 5);
            ctx.textAlign = "left";
          }
        });

      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* --- 포인터 -------------------------------------------------------------------- */
  function toWorld(clientX: number, clientY: number) {
    const rect = canvasRef.current!.getBoundingClientRect();
    const v = view.current;
    return { x: (clientX - rect.left) / v.scale + v.camX, y: (clientY - rect.top) / v.scale + v.camY };
  }

  function onClick(e: React.MouseEvent) {
    const w = toWorld(e.clientX, e.clientY);
    const P = propsRef.current;
    const board = { x: BOARD.x * TILE - 4, y: BOARD.y * TILE - 16, w: BOARD.w * TILE + 8, h: BOARD.h * TILE + 20 };
    if (hitTest(board, w.x, w.y)) return P.onOpenBoard();
    const podium = { x: PODIUM.x * TILE - 6, y: PODIUM.y * TILE - 14, w: PODIUM.w * TILE + 12, h: PODIUM.h * TILE + 16 };
    if (hitTest(podium, w.x, w.y)) return P.onOpenHost();
    // 다른 사람 아바타
    if (P.onPickAvatar) {
      for (const r of P.remotesRef.current.values()) {
        if (Math.abs(w.x - r.x) < 9 && w.y < r.y + 3 && w.y > r.y - 28) return P.onPickAvatar(r.id);
      }
    }
    const seat = ALL_SEATS.find((s) => hitTest(s.hit, w.x, w.y));
    if (seat) return actions.current.trySit(seat);
    if (!P.me) return P.onNeedName();
    const t = tileOf(w.x, w.y + 4);
    actions.current.walkTo(t.tx, t.ty, null);
  }

  function onMove(e: React.MouseEvent) {
    const w = toWorld(e.clientX, e.clientY);
    hover.current = w;
    const board = { x: BOARD.x * TILE - 4, y: BOARD.y * TILE - 16, w: BOARD.w * TILE + 8, h: BOARD.h * TILE + 20 };
    const podium = { x: PODIUM.x * TILE - 6, y: PODIUM.y * TILE - 14, w: PODIUM.w * TILE + 12, h: PODIUM.h * TILE + 16 };
    const interactive =
      hitTest(board, w.x, w.y) || hitTest(podium, w.x, w.y) || ALL_SEATS.some((s) => hitTest(s.hit, w.x, w.y));
    const c = interactive ? "pointer" : "default";
    if (c !== cursor) setCursor(c);
  }

  const seated = props.seatIndex >= 0;

  return (
    <div
      ref={wrapRef}
      className="relative w-full overflow-hidden rounded-[10px] border-[1.5px] border-ink shadow-lift"
      style={{ "--hud-b": props.overlay ? "64px" : "0px", paddingBottom: props.overlay ? 64 : 0 } as React.CSSProperties}
    >
      <canvas
        ref={canvasRef}
        onClick={onClick}
        onMouseMove={onMove}
        onMouseLeave={() => (hover.current = null)}
        className="block w-full select-none"
        style={{ cursor, touchAction: "manipulation", imageRendering: "pixelated" }}
        aria-label="게으른즈 2D 작업실. 방향키나 WASD로 걷고, 빈 책상을 눌러 앉아요."
        role="application"
      />
      <WorldHud
        me={props.me}
        seated={seated}
        near={near}
        onSit={() => near && actions.current.trySit(near)}
        onStand={() => actions.current.standUp()}
        onNeedName={props.onNeedName}
        onAutoSit={() => actions.current.autoSit()}
        online={props.online}
        topInfo={props.topInfo}
        onFocusMode={props.onFocusMode}
      />
      {props.overlay}
    </div>
  );
}

/** 점프 높이 (월드 px, 0.55초 포물선) */
function hop(at: number) {
  const k = (Date.now() - at) / 550;
  return k >= 0 && k < 1 ? Math.sin(Math.PI * k) * 12 : 0;
}
