"use client";

import { useEffect, useRef, useState, type MutableRefObject } from "react";
import { drawAmbient, drawAvatar, drawDesk, drawLabels, renderStatic, THEMES } from "@/lib/draw";
import type { Dir, RemoteAvatar, StatusBadge, ThemeKey } from "@/lib/types";
import {
  ALL_SEATS,
  BOARD,
  collides,
  DESKS,
  findPath,
  hitTest,
  nearestWalkable,
  PODIUM,
  seatByIndex,
  SPAWN,
  tileCenter,
  tileOf,
  TILE,
  WORLD_H,
  WORLD_W,
  type Seat,
} from "@/lib/world";

export interface MeAvatar {
  userName: string;
  color: number;
  badge: StatusBadge;
  todo: string;
}

interface Props {
  theme: ThemeKey;
  me: MeAvatar | null;
  seatIndex: number;
  onSeatChange: (index: number) => void;
  remotesRef: MutableRefObject<Map<string, RemoteAvatar>>;
  sendMove: (x: number, y: number, dir: Dir, moving: boolean) => void;
  onOpenBoard: () => void;
  onOpenHost: () => void;
  onNeedName: () => void;
  onInfo: (msg: string) => void;
}

const SPEED = 92; // px/s (월드)

export function WorldCanvas(props: Props) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const propsRef = useRef(props);
  propsRef.current = props;

  const pos = useRef({ x: SPAWN.x, y: SPAWN.y, dir: "up" as Dir, moving: false });
  const path = useRef<{ x: number; y: number }[]>([]);
  const pendingSeat = useRef<number | null>(null);
  const keys = useRef(new Set<string>());
  const view = useRef({ w: 0, h: 0, scale: 1, dpr: 1, camX: 0, camY: 0 });
  const hover = useRef<{ x: number; y: number } | null>(null);
  const [near, setNear] = useState<Seat | null>(null);
  const nearRef = useRef<Seat | null>(null);
  const [cursor, setCursor] = useState("default");

  // 자리 prop 이 바뀌면 위치 맞추기 (예: 다른 사람에게 자리 뺏김 → 일어남)
  useEffect(() => {
    const s = seatByIndex(props.seatIndex);
    if (s) {
      pos.current.x = s.x;
      pos.current.y = s.y;
      pos.current.dir = s.face;
    } else if (props.seatIndex < 0) {
      const p = pos.current;
      if (collides(p.x, p.y)) {
        const t = nearestWalkable(tileOf(p.x, p.y).tx, tileOf(p.x, p.y).ty);
        if (t) Object.assign(p, tileCenter(t.tx, t.ty));
      }
    }
  }, [props.seatIndex]);

  function occupiedBy(index: number) {
    for (const r of propsRef.current.remotesRef.current.values()) if (r.seatIndex === index) return r;
    return null;
  }

  function standUp() {
    const { seatIndex, onSeatChange } = propsRef.current;
    if (seatIndex < 0) return;
    const s = seatByIndex(seatIndex);
    if (s) {
      const c = tileCenter(s.approach.tx, s.approach.ty);
      pos.current.x = c.x;
      pos.current.y = c.y + (s.kind === "desk" ? 2 : 0);
    }
    propsRef.current = { ...propsRef.current, seatIndex: -1 };
    onSeatChange(-1);
  }

  function walkTo(tx: number, ty: number, seat: number | null) {
    const t = nearestWalkable(tx, ty);
    if (!t) return;
    standUp();
    const from = tileOf(pos.current.x, pos.current.y);
    const p = findPath(from, t);
    if (!p) return;
    path.current = p.map((q) => tileCenter(q.tx, q.ty));
    pendingSeat.current = seat;
    if (!p.length && seat !== null) sitAt(seat);
  }

  function sitAt(index: number) {
    const s = seatByIndex(index);
    if (!s) return;
    const other = occupiedBy(index);
    if (other) {
      propsRef.current.onInfo(`${other.userName}님 자리예요`);
      return;
    }
    pos.current.x = s.x;
    pos.current.y = s.y;
    pos.current.dir = s.face;
    path.current = [];
    pendingSeat.current = null;
    propsRef.current = { ...propsRef.current, seatIndex: index };
    propsRef.current.onSeatChange(index);
  }

  function trySit(seat: Seat) {
    if (!propsRef.current.me) {
      propsRef.current.onNeedName();
      return;
    }
    const other = occupiedBy(seat.index);
    if (other) {
      propsRef.current.onInfo(`${other.userName}님 자리예요`);
      return;
    }
    if (propsRef.current.seatIndex === seat.index) return;
    const d = Math.hypot(pos.current.x - seat.x, pos.current.y - seat.y);
    if (d < 30) sitAt(seat.index);
    else walkTo(seat.approach.tx, seat.approach.ty, seat.index);
  }

  // 외부(HUD 버튼)에서 쓰도록 노출
  const actions = useRef({ trySit, standUp });
  actions.current = { trySit, standUp };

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

  /* --- 키보드 -------------------------------------------------------------------- */
  useEffect(() => {
    const isTyping = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      return !!t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable);
    };
    const MOVE = new Set(["arrowup", "arrowdown", "arrowleft", "arrowright", "w", "a", "s", "d"]);
    const down = (e: KeyboardEvent) => {
      if (isTyping(e)) return;
      const k = e.key.toLowerCase();
      if (MOVE.has(k)) {
        if (!propsRef.current.me) return;
        e.preventDefault();
        keys.current.add(k);
      } else if (k === "e" || k === " ") {
        if (!propsRef.current.me) return;
        e.preventDefault();
        if (propsRef.current.seatIndex >= 0) actions.current.standUp();
        else if (nearRef.current) actions.current.trySit(nearRef.current);
      } else if (k === "escape") {
        actions.current.standUp();
      }
    };
    const up = (e: KeyboardEvent) => keys.current.delete(e.key.toLowerCase());
    const blur = () => keys.current.clear();
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", blur);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", blur);
    };
  }, []);

  /* --- 게임 루프 ------------------------------------------------------------------ */
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    let raf = 0;
    let last = performance.now();
    let wasMoving = false;

    const frame = (t: number) => {
      const dt = Math.min(0.05, (t - last) / 1000);
      last = t;
      const P = propsRef.current;
      const me = P.me;
      const p = pos.current;
      const v = view.current;
      const theme = THEMES[P.theme];

      /* 이동 */
      let moving = false;
      if (me) {
        const k = keys.current;
        let vx = 0;
        let vy = 0;
        if (k.has("arrowleft") || k.has("a")) vx -= 1;
        if (k.has("arrowright") || k.has("d")) vx += 1;
        if (k.has("arrowup") || k.has("w")) vy -= 1;
        if (k.has("arrowdown") || k.has("s")) vy += 1;
        if (vx || vy) {
          if (P.seatIndex >= 0) actions.current.standUp();
          path.current = [];
          pendingSeat.current = null;
          const len = Math.hypot(vx, vy);
          const nx = p.x + (vx / len) * SPEED * dt;
          const ny = p.y + (vy / len) * SPEED * dt;
          if (!collides(nx, p.y)) p.x = nx;
          if (!collides(p.x, ny)) p.y = ny;
          p.dir = Math.abs(vx) > Math.abs(vy) ? (vx < 0 ? "left" : "right") : vy < 0 ? "up" : "down";
          moving = true;
        } else if (path.current.length) {
          const target = path.current[0];
          const dx = target.x - p.x;
          const dy = target.y - p.y;
          const d = Math.hypot(dx, dy);
          const stepLen = SPEED * dt;
          if (d <= stepLen) {
            p.x = target.x;
            p.y = target.y;
            path.current.shift();
            if (!path.current.length && pendingSeat.current !== null) sitAt(pendingSeat.current);
          } else {
            p.x += (dx / d) * stepLen;
            p.y += (dy / d) * stepLen;
          }
          if (d > 0.5) p.dir = Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? "left" : "right") : dy < 0 ? "up" : "down";
          moving = true;
        }
        p.moving = moving;
        if (moving) P.sendMove(p.x, p.y, p.dir, true);
        else if (wasMoving) P.sendMove(p.x, p.y, p.dir, false);
        wasMoving = moving;

        /* 근처 빈 자리 */
        let best: Seat | null = null;
        if (P.seatIndex < 0) {
          let bestD = 30;
          for (const s of ALL_SEATS) {
            const d = Math.hypot(s.x - p.x, s.y - p.y);
            if (d < bestD && !occupiedBy(s.index)) {
              bestD = d;
              best = s;
            }
          }
        }
        if (best !== nearRef.current) {
          nearRef.current = best;
          setNear(best);
        }
      }

      /* 원격 아바타 보간 */
      for (const r of P.remotesRef.current.values()) {
        if (r.path && r.path.length) {
          const tg = r.path[0];
          const dx = tg.x - r.x;
          const dy = tg.y - r.y;
          const d = Math.hypot(dx, dy);
          const st = 60 * dt;
          if (d <= st) {
            r.x = tg.x;
            r.y = tg.y;
            r.path.shift();
            if (!r.path.length) r.moving = false;
          } else {
            r.x += (dx / d) * st;
            r.y += (dy / d) * st;
            r.dir = Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? "left" : "right") : dy < 0 ? "up" : "down";
          }
          continue;
        }
        const dx = r.tx - r.x;
        const dy = r.ty - r.y;
        const d = Math.hypot(dx, dy);
        if (d > 120) {
          r.x = r.tx;
          r.y = r.ty;
        } else if (d > 0.3) {
          const st = Math.max(SPEED * 1.1 * dt, d * 0.2);
          r.x += (dx / d) * Math.min(st, d);
          r.y += (dy / d) * Math.min(st, d);
        }
        const seat = seatByIndex(r.seatIndex);
        if (seat && !r.moving && d < 1) {
          r.x = seat.x;
          r.y = seat.y;
          r.dir = seat.face;
        }
      }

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
      type Lbl = { x: number; y: number; name: string; badge: StatusBadge; todo: string; isMe: boolean; atDesk: boolean };
      const labels: Lbl[] = [];
      for (const r of P.remotesRef.current.values()) {
        items.push({
          y: r.y,
          draw: () => drawAvatar(ctx, r.x, r.y, r.color, r.dir, r.moving || Math.hypot(r.tx - r.x, r.ty - r.y) > 1, r.seatIndex >= 0, t),
        });
        labels.push({ x: r.x, y: r.y, name: r.userName, badge: r.statusBadge, todo: r.todoText, isMe: false, atDesk: r.seatIndex >= 0 && r.seatIndex < 100 });
      }
      if (me) {
        items.push({ y: p.y + 0.1, draw: () => drawAvatar(ctx, p.x, p.y, me.color, p.dir, moving, P.seatIndex >= 0, t) });
        labels.push({ x: p.x, y: p.y, name: me.userName, badge: me.badge, todo: me.todo, isMe: true, atDesk: P.seatIndex >= 0 && P.seatIndex < 100 });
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
    const seat = ALL_SEATS.find((s) => hitTest(s.hit, w.x, w.y));
    if (seat) return trySit(seat);
    if (!P.me) return P.onNeedName();
    const t = tileOf(w.x, w.y + 4);
    walkTo(t.tx, t.ty, null);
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
  const seatLabel = (s: Seat) => (s.kind === "desk" ? `${s.index + 1}번 책상` : "라운지 소파");

  return (
    <div ref={wrapRef} className="relative w-full overflow-hidden rounded-[20px] border border-black/10 shadow-lift">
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
      {/* HUD */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-between gap-2 p-2.5">
        <span className="hidden rounded-full bg-black/45 px-2.5 py-1 text-[10.5px] font-bold text-white/90 sm:inline">
          ⌨️ 방향키/WASD 이동 · E 앉기/일어나기 · 클릭으로 이동
        </span>
        <span className="rounded-full bg-black/45 px-2.5 py-1 text-[10.5px] font-bold text-white/90 sm:hidden">
          👆 탭해서 이동 · 책상 탭하면 착석
        </span>
        {props.me && (seated || near) && (
          <button
            type="button"
            onClick={() => (seated ? standUp() : near && trySit(near))}
            className="pointer-events-auto btn btn-primary h-10 px-4 text-[13px]"
          >
            {seated ? "🚶 일어나기 (E)" : `🪑 ${near ? seatLabel(near) : ""}에 앉기 (E)`}
          </button>
        )}
      </div>
      {!props.me && (
        <button
          type="button"
          onClick={props.onNeedName}
          className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-2xl bg-ink/85 px-5 py-3 text-[14px] font-extrabold text-white shadow-lift"
        >
          ✏️ 닉네임을 적으면 작업실에 들어갈 수 있어요
        </button>
      )}
    </div>
  );
}
