"use client";

/* 2D·3D 맵이 함께 쓰는 이동/착석 로직. 좌표는 모두 월드 px (1타일 = 16px). */

import { useEffect, useRef, useState, type MutableRefObject, type ReactNode } from "react";
import type { Dir, RemoteAvatar, StatusBadge, ThemeKey } from "./types";
import {
  ALL_SEATS,
  collides,
  findPath,
  nearestWalkable,
  seatByIndex,
  SPAWN,
  tileCenter,
  tileOf,
  type Seat,
} from "./world";

export interface MeAvatar {
  userName: string;
  color: number;
  badge: StatusBadge;
  todo: string;
  activity?: string;
  /** 스탠드 켜고 앉은 분 (null = 꺼짐) */
  minutes?: number | null;
  plan?: [number, number];
  wish?: string;
  hat?: string;
  props?: string[];
  cup?: string;
  /** 지금 머리 위에 뜬 이모트 */
  emote?: string;
}

export interface WorldProps {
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
  /** 다른 사람 아바타를 눌렀을 때 */
  onPickAvatar?: (id: string) => void;
  /** 접속 인원 (빈자리 앉기 버튼 문구) */
  online?: number;
  /** 지금 교시 안내 (맵 왼쪽 위 알약) */
  topInfo?: string;
  /** 3D 분위기 · 절전 */
  tod?: "real" | "morning" | "day" | "sunset" | "evening" | "night";
  weather?: "clear" | "rain" | "snow";
  powerSave?: boolean;
  /** 이 방 사람들이 띄운 풍등 (내 것 포함) */
  wishes?: string[];
  /** 내 스탠드 */
  lamp?: boolean;
  /** 폰 내려놓기 모드 열기 */
  onFocusMode?: () => void;
  /** 화면 그리기 멈춤 (폰 내려놓기 중 배터리 아끼기) */
  paused?: boolean;
  /** 스페이스바 점프를 다른 사람에게 알리기 */
  onJump?: () => void;
  /** 맵 아래쪽 안에 띄울 기능 바 */
  overlay?: ReactNode;
}

export const SPEED = 92; // px/s

export function seatLabel(s: Seat) {
  return s.kind === "desk" ? `${s.index + 1}번 책상` : "라운지 소파";
}

export function useWorldController(props: WorldProps) {
  const propsRef = useRef(props);
  propsRef.current = props;

  const pos = useRef({ x: SPAWN.x, y: SPAWN.y, dir: "up" as Dir, moving: false });
  const path = useRef<{ x: number; y: number }[]>([]);
  const pendingSeat = useRef<number | null>(null);
  const keys = useRef(new Set<string>());
  const nearRef = useRef<Seat | null>(null);
  const [near, setNear] = useState<Seat | null>(null);
  const wasMoving = useRef(false);
  /** 마지막 점프 시각 (ms) */
  const jumpAt = useRef(0);
  /** 카메라가 돌아간 각도 (라디안). 방향키는 화면 기준으로 움직여요 (2D 는 0) */
  const viewYaw = useRef(0);

  // 자리 prop 이 바뀌면 위치 맞추기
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
      pos.current.y = c.y + (s.kind === "desk" ? (s.face === "down" ? -4 : 2) : 0);
    }
    propsRef.current = { ...propsRef.current, seatIndex: -1 };
    onSeatChange(-1);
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

  /** 월드 px 지점으로 걸어가기 (seat 가 있으면 도착 후 착석) */
  function walkTo(tx: number, ty: number, seat: number | null) {
    if (!propsRef.current.me) return propsRef.current.onNeedName();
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

  function trySit(seat: Seat) {
    if (!propsRef.current.me) return propsRef.current.onNeedName();
    const other = occupiedBy(seat.index);
    if (other) return propsRef.current.onInfo(`${other.userName}님 자리예요`);
    if (propsRef.current.seatIndex === seat.index) return;
    const d = Math.hypot(pos.current.x - seat.x, pos.current.y - seat.y);
    if (d < 30) sitAt(seat.index);
    else walkTo(seat.approach.tx, seat.approach.ty, seat.index);
  }

  /** 가장 가까운 빈 책상으로 걸어가 앉기 */
  function autoSit() {
    if (!propsRef.current.me) return propsRef.current.onNeedName();
    const p = pos.current;
    let best: Seat | null = null;
    let bd = Infinity;
    for (const s of ALL_SEATS) {
      if (s.kind !== "desk" || occupiedBy(s.index)) continue;
      const d = Math.hypot(s.x - p.x, s.y - p.y);
      if (d < bd) {
        bd = d;
        best = s;
      }
    }
    if (!best) return propsRef.current.onInfo("빈 책상이 없어요. 라운지에서 잠깐 쉬어 가요 ☕");
    trySit(best);
  }

  const actions = useRef({ trySit, standUp, walkTo, occupiedBy, autoSit });
  actions.current = { trySit, standUp, walkTo, occupiedBy, autoSit };

  /* --- 키보드 --- */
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
      } else if (k === " ") {
        if (!propsRef.current.me) return;
        e.preventDefault();
        if (propsRef.current.seatIndex >= 0 || Date.now() - jumpAt.current < 600) return;
        jumpAt.current = Date.now();
        propsRef.current.onJump?.();
      } else if (k === "e") {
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

  /** 한 프레임 진행: 내 이동, 근처 자리, 원격 아바타 보간. 이번 프레임에 걸었는지 반환 */
  function step(dt: number) {
    const P = propsRef.current;
    const p = pos.current;
    let moving = false;
    if (P.me) {
      const k = keys.current;
      let vx = 0;
      let vy = 0;
      if (k.has("arrowleft") || k.has("a")) vx -= 1;
      if (k.has("arrowright") || k.has("d")) vx += 1;
      if (k.has("arrowup") || k.has("w")) vy -= 1;
      if (k.has("arrowdown") || k.has("s")) vy += 1;
      if (vx || vy) {
        if (P.seatIndex >= 0) standUp();
        path.current = [];
        pendingSeat.current = null;
        // 화면 기준 → 월드 방향 (↑ = 카메라가 보는 쪽)
        const yaw = viewYaw.current;
        const f = -vy;
        const wx = vx * Math.cos(yaw) - f * Math.sin(yaw);
        const wy = -vx * Math.sin(yaw) - f * Math.cos(yaw);
        const len = Math.hypot(wx, wy);
        const nx = p.x + (wx / len) * SPEED * dt;
        const ny = p.y + (wy / len) * SPEED * dt;
        if (!collides(nx, p.y)) p.x = nx;
        if (!collides(p.x, ny)) p.y = ny;
        p.dir = Math.abs(wx) > Math.abs(wy) ? (wx < 0 ? "left" : "right") : wy < 0 ? "up" : "down";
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
      else if (wasMoving.current) P.sendMove(p.x, p.y, p.dir, false);
      wasMoving.current = moving;

      let best: Seat | null = null;
      if (propsRef.current.seatIndex < 0) {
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
    return moving;
  }
  const stepRef = useRef(step);
  stepRef.current = step;

  return { propsRef, pos, path, near, nearRef, actions, stepRef, jumpAt, viewYaw };
}
