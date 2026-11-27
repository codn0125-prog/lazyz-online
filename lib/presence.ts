"use client";

/*
 * 실시간 접속자 & 아바타 위치 동기화
 *  - Supabase: 채널 `lazy-room-online`
 *      · Presence  : 닉네임/자리/상태/할 일/색 + 마지막 위치 (상태가 바뀔 때만 track)
 *      · Broadcast : `move` 이벤트로 위치를 초당 ~10회 전송
 *  - 데모 모드: BroadcastChannel 로 같은 브라우저 탭끼리 + 가상의 NPC
 */

import type { RealtimeChannel } from "@supabase/supabase-js";
import { useCallback, useEffect, useRef, useState } from "react";
import { getSupabase } from "./data";
import type { AvatarState, Dir, RemoteAvatar } from "./types";
import { DESKS, findPath, LOUNGE_SEATS, randomLoungeTile, tileCenter, tileOf } from "./world";

export const PRESENCE_CHANNEL = "lazy-room-online";

type MovePayload = { id: string; x: number; y: number; dir: Dir; moving: boolean };

function getClientId() {
  try {
    let id = window.sessionStorage.getItem("lazyz-online-client");
    if (!id) {
      id = Math.random().toString(36).slice(2, 10);
      window.sessionStorage.setItem("lazyz-online-client", id);
    }
    return id;
  } catch {
    return Math.random().toString(36).slice(2, 10);
  }
}

/* --- 데모 NPC ----------------------------------------------------------------------- */

function makeNpcs(): RemoteAvatar[] {
  const seated: [string, number, string, number][] = [
    ["새벽고양이", 1, "자소서 2개 마무리", 1],
    ["차분한여우", 8, "토익 RC 파트5", 2],
    ["졸린판다", 14, "포트폴리오 정리", 3],
    ["부지런토끼", 19, "블로그 글 1편", 4],
  ];
  const list: RemoteAvatar[] = seated.map(([name, seat, todo, color]) => {
    const s = DESKS[seat];
    return {
      id: `npc-${name}`,
      npc: true,
      userName: name,
      seatIndex: seat,
      statusBadge: "focus",
      todoText: todo,
      color,
      x: s.x,
      y: s.y,
      tx: s.x,
      ty: s.y,
      dir: s.face,
      moving: false,
    };
  });
  const lounge = LOUNGE_SEATS[0];
  list.push({
    id: "npc-느림보곰",
    npc: true,
    userName: "느림보곰",
    seatIndex: lounge.index,
    statusBadge: "break",
    todoText: "강의 3개 듣기",
    color: 5,
    x: lounge.x,
    y: lounge.y,
    tx: lounge.x,
    ty: lounge.y,
    dir: "down",
    moving: false,
  });
  const walk = tileCenter(34, 19);
  list.push({
    id: "npc-늦잠펭귄",
    npc: true,
    userName: "늦잠펭귄",
    seatIndex: -1,
    statusBadge: "break",
    todoText: "이력서 업데이트",
    color: 0,
    x: walk.x,
    y: walk.y,
    tx: walk.x,
    ty: walk.y,
    dir: "down",
    moving: false,
  });
  return list;
}

/* --- 훅 ----------------------------------------------------------------------------- */

export function usePresence(mine: AvatarState | null, demoNpcs: boolean) {
  const [clientId, setClientId] = useState("");
  const remotesRef = useRef(new Map<string, RemoteAvatar>());
  const [version, setVersion] = useState(0);
  const [connected, setConnected] = useState(false);
  const channelRef = useRef<RealtimeChannel | null>(null);
  const bcRef = useRef<BroadcastChannel | null>(null);
  const posRef = useRef<{ x: number; y: number; dir: Dir } | null>(null);
  const mineRef = useRef(mine);
  mineRef.current = mine && posRef.current ? { ...mine, ...posRef.current } : mine;
  const lastSent = useRef(0);

  const bump = useCallback(() => setVersion((v) => v + 1), []);

  useEffect(() => {
    setClientId(getClientId());
  }, []);

  useEffect(() => {
    if (!clientId) return;
    const sb = getSupabase();
    const remotes = remotesRef.current;

    if (sb) {
      const channel = sb.channel(PRESENCE_CHANNEL, {
        config: { presence: { key: clientId }, broadcast: { self: false } },
      });
      channel.on("presence", { event: "sync" }, () => {
        const state = channel.presenceState<AvatarState>();
        const seen = new Set<string>();
        Object.entries(state).forEach(([key, metas]) => {
          if (key === clientId) return;
          const meta = metas[metas.length - 1];
          if (!meta) return;
          seen.add(key);
          const prev = remotes.get(key);
          remotes.set(key, {
            ...meta,
            id: key,
            x: prev?.x ?? meta.x,
            y: prev?.y ?? meta.y,
            tx: prev?.moving ? prev.tx : meta.x,
            ty: prev?.moving ? prev.ty : meta.y,
            moving: prev?.moving ?? false,
          });
        });
        for (const k of [...remotes.keys()]) if (!seen.has(k)) remotes.delete(k);
        bump();
      });
      channel.on("broadcast", { event: "move" }, ({ payload }) => {
        const m = payload as MovePayload;
        const r = remotes.get(m.id);
        if (!r) return;
        r.tx = m.x;
        r.ty = m.y;
        r.dir = m.dir;
        r.moving = m.moving;
      });
      channel.subscribe((status) => {
        if (status === "SUBSCRIBED") {
          setConnected(true);
          if (mineRef.current) void channel.track(mineRef.current);
        } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
          setConnected(false);
        }
      });
      channelRef.current = channel;
      return () => {
        channelRef.current = null;
        remotes.clear();
        void sb.removeChannel(channel);
      };
    }

    // ---- 데모 모드 ----
    setConnected(true);
    const npcs = demoNpcs ? makeNpcs() : [];
    npcs.forEach((n) => remotes.set(n.id, n));
    const seenAt = new Map<string, number>();
    const prune = () => {
      const cutoff = Date.now() - 12000;
      let changed = false;
      for (const [k, t] of seenAt) {
        if (t < cutoff) {
          seenAt.delete(k);
          remotes.delete(k);
          changed = true;
        }
      }
      if (changed) bump();
    };
    // NPC 한 명은 라운지를 어슬렁
    const wander = window.setInterval(() => {
      const w = remotes.get("npc-늦잠펭귄");
      if (!w) return;
      const goal = randomLoungeTile();
      const path = findPath(tileOf(w.x, w.y), goal);
      if (!path || !path.length) return;
      w.path = path.map((p) => tileCenter(p.tx, p.ty));
      w.moving = true;
    }, 5000);
    bump();

    if (typeof BroadcastChannel === "undefined") {
      return () => {
        window.clearInterval(wander);
        remotes.clear();
      };
    }
    const bc = new BroadcastChannel(PRESENCE_CHANNEL);
    bcRef.current = bc;
    bc.onmessage = (ev: MessageEvent) => {
      const msg = ev.data as
        | { type: "state"; id: string; state: AvatarState }
        | { type: "move"; move: MovePayload }
        | { type: "leave"; id: string }
        | { type: "hello" };
      if (msg.type === "state") {
        const prev = remotes.get(msg.id);
        remotes.set(msg.id, {
          ...msg.state,
          id: msg.id,
          x: prev?.x ?? msg.state.x,
          y: prev?.y ?? msg.state.y,
          tx: prev?.tx ?? msg.state.x,
          ty: prev?.ty ?? msg.state.y,
          moving: prev?.moving ?? false,
        });
        // 탭끼리 겹치는 NPC 자리는 NPC 를 치운다
        for (const [k, r] of remotes) {
          if (r.npc && r.seatIndex >= 0 && r.seatIndex === msg.state.seatIndex) remotes.delete(k);
        }
        seenAt.set(msg.id, Date.now());
        bump();
      } else if (msg.type === "move") {
        const r = remotes.get(msg.move.id);
        if (r) {
          r.tx = msg.move.x;
          r.ty = msg.move.y;
          r.dir = msg.move.dir;
          r.moving = msg.move.moving;
          seenAt.set(msg.move.id, Date.now());
        }
      } else if (msg.type === "leave") {
        remotes.delete(msg.id);
        seenAt.delete(msg.id);
        bump();
      } else if (msg.type === "hello" && mineRef.current) {
        bc.postMessage({ type: "state", id: clientId, state: mineRef.current });
      }
    };
    const beat = window.setInterval(() => {
      if (mineRef.current) bc.postMessage({ type: "state", id: clientId, state: mineRef.current });
      prune();
    }, 4000);
    const leave = () => bc.postMessage({ type: "leave", id: clientId });
    window.addEventListener("pagehide", leave);
    bc.postMessage({ type: "hello" });
    return () => {
      leave();
      window.clearInterval(beat);
      window.clearInterval(wander);
      window.removeEventListener("pagehide", leave);
      bc.close();
      bcRef.current = null;
      remotes.clear();
    };
  }, [clientId, demoNpcs, bump]);

  // 상태(자리·뱃지·할 일) 변경 시 Presence 갱신
  const stateKey = mine
    ? JSON.stringify([mine.userName, mine.seatIndex, mine.statusBadge, mine.todoText, mine.color])
    : "";
  useEffect(() => {
    if (!clientId) return;
    const channel = channelRef.current;
    if (channel) {
      if (mineRef.current) void channel.track(mineRef.current);
      else void channel.untrack();
      return;
    }
    const bc = bcRef.current;
    if (bc) {
      if (mineRef.current) bc.postMessage({ type: "state", id: clientId, state: mineRef.current });
      else bc.postMessage({ type: "leave", id: clientId });
    }
  }, [stateKey, clientId]);

  /** 위치 전송 (스로틀 ~10Hz, 멈출 때는 즉시 + Presence 위치 갱신) */
  const sendMove = useCallback(
    (x: number, y: number, dir: Dir, moving: boolean) => {
      if (!clientId || !mineRef.current) return;
      const nowMs = performance.now();
      if (moving && nowMs - lastSent.current < 100) return;
      lastSent.current = nowMs;
      const move: MovePayload = { id: clientId, x: Math.round(x), y: Math.round(y), dir, moving };
      posRef.current = { x: move.x, y: move.y, dir };
      mineRef.current = { ...mineRef.current, ...posRef.current };
      const channel = channelRef.current;
      if (channel) {
        void channel.send({ type: "broadcast", event: "move", payload: move });
        if (!moving) void channel.track(mineRef.current);
        return;
      }
      bcRef.current?.postMessage({ type: "move", move });
      if (!moving) bcRef.current?.postMessage({ type: "state", id: clientId, state: mineRef.current });
    },
    [clientId]
  );

  return { clientId, remotesRef, version, connected, sendMove };
}
