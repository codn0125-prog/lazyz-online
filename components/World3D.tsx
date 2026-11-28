"use client";

/* 3D 작업실 (react-three-fiber). 이동·착석 로직은 useWorldController 를 2D 맵과 함께 써요. */

import { Canvas, useFrame, useThree, type ThreeElements, type ThreeEvent } from "@react-three/fiber";
import { memo, useEffect, useMemo, useRef, useState, type MutableRefObject } from "react";
import * as THREE from "three";
import { AVATAR_COLORS } from "@/lib/draw";
import { BADGE_LABEL, type Dir, type RemoteAvatar, type StatusBadge } from "@/lib/types";
import {
  ARMCHAIR,
  BOARD,
  BOOKSHELF,
  COLS,
  DESKS,
  DOOR,
  LOUNGE_SEATS,
  PARTITION_GAP,
  PARTITION_X,
  PLANTS,
  PODIUM,
  ROWS,
  RUG,
  SOFA_A,
  SOFA_B,
  SEATS_PER_SIDE,
  STAGE,
  TABLE,
  TEA_BAR,
  TEA_TABLE,
  tileOf,
  type Rect,
  type Seat,
} from "@/lib/world";
import { useWorldController, type WorldProps } from "@/lib/useWorldController";
import {
  floorTexture,
  rectCenter,
  signTexture,
  skyTexture,
  THEMES_3D,
  toPx,
  toPy,
  toX,
  toZ,
  type Theme3D,
} from "@/lib/scene3d";
import { WorldHud } from "./WorldHud";
import { resolveTod, TOD_LIGHT, type Tod } from "@/lib/scene3d";
import { Loading3D } from "./World3DLoading";
import { cn } from "@/lib/utils";

const WALL_H = 3.4;
const DESK_H = 0.74;

const DIR_YAW: Record<Dir, number> = { down: 0, up: Math.PI, left: -Math.PI / 2, right: Math.PI / 2 };

function lerpAngle(a: number, b: number, t: number) {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
}

type Ctl = ReturnType<typeof useWorldController>;

export default function World3D(props: WorldProps) {
  const ctl = useWorldController(props);
  const { near, actions } = ctl;
  const [ready, setReady] = useState(false);
  const [mobile, setMobile] = useState(false);
  const zoom = useRef(1);
  const wrapRef = useRef<HTMLDivElement>(null);
  const [h, setH] = useState(560);
  /* 전체 화면 (몰입 모드) */
  const [immersive, setImmersive] = useState(false);
  useEffect(() => {
    if (!immersive) return;
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setImmersive(false);
    window.addEventListener("keydown", esc);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", esc);
      document.body.style.overflow = "";
    };
  }, [immersive]);
  const labelEls = useRef(new Map<string, HTMLDivElement>());
  const [labels, setLabels] = useState<LabelData[]>([]);
  const [hovered, setHovered] = useState<string | null>(null);

  useEffect(() => {
    const fit = () => {
      const w = wrapRef.current?.clientWidth ?? window.innerWidth;
      const m = w < 640;
      setMobile(m);
      // 맵 위쪽부터 화면 아래까지 꽉 채워 "들어간" 느낌으로 (기능 바까지 한 화면에)
      const top = (wrapRef.current?.getBoundingClientRect().top ?? 0) + window.scrollY;
      const room = window.innerHeight - Math.min(top, window.innerHeight * 0.45) - 10;
      setH(Math.round(m ? Math.max(420, room) : Math.min(940, Math.max(520, room))));
    };
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, []);

  const seated = props.seatIndex >= 0;

  return (
    <div
      ref={wrapRef}
      className={cn(
        "w-full overflow-hidden",
        immersive ? "fixed inset-0 z-[70]" : "relative rounded-[10px] border-[1.5px] border-ink shadow-lift"
      )}
      style={
        {
          height: immersive ? "100dvh" : h,
          background: THEMES_3D[props.theme].bg,
          "--hud-b": props.overlay ? "64px" : "0px",
        } as React.CSSProperties
      }
    >
      <Canvas
        shadows={!mobile && !props.powerSave}
        dpr={props.powerSave ? [0.75, 1] : [1, mobile ? 1.5 : 1.75]}
        camera={{ fov: 50, near: 0.1, far: 120, position: [0, 18, 22] }}
        gl={{ antialias: !mobile && !props.powerSave, powerPreference: props.powerSave ? "low-power" : "high-performance" }}
        frameloop={props.paused ? "never" : "always"}
        onCreated={() => setTimeout(() => setReady(true), 250)}
        aria-label="게으른즈 3D 작업실. 방향키나 WASD로 걷고, 빈 책상을 눌러 앉아요."
        role="application"
      >
        <Scene ctl={ctl} mobile={mobile || !!props.powerSave} zoom={zoom} labelEls={labelEls} onLabels={setLabels} onHover={setHovered} />
      </Canvas>

      {/* 머리 위 라벨 (HTML 오버레이: 글씨가 선명하게) */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        {labels.map((l) => (
          <div
            key={l.id}
            ref={(el) => {
              if (el) labelEls.current.set(l.id, el);
              else labelEls.current.delete(l.id);
            }}
            className="absolute left-0 top-0 will-change-transform"
            style={{ transform: "translate(-9999px,0)", zIndex: l.isMe ? 30 : hovered === l.id ? 25 : 10 }}
          >
            <Label {...l} compact={l.compact && hovered !== l.id} />
          </div>
        ))}
      </div>

      {/* 확대/축소 */}
      <div className="absolute right-2.5 top-2.5 flex flex-col gap-1">
        <button
          type="button"
          aria-label={immersive ? "전체 화면 끄기" : "전체 화면으로 보기"}
          title={immersive ? "전체 화면 끄기 (Esc)" : "전체 화면"}
          onClick={() => setImmersive((v) => !v)}
          className="h-8 w-8 rounded-[6px] border border-white/25 bg-ink/80 font-mono text-[13px] text-paper hover:bg-ink"
        >
          {immersive ? "✕" : "⛶"}
        </button>
        {[
          { l: "＋", d: -0.15, a: "가까이" },
          { l: "－", d: 0.15, a: "멀리" },
        ].map((b) => (
          <button
            key={b.l}
            type="button"
            aria-label={`카메라 ${b.a}`}
            onClick={() => (zoom.current = Math.min(1.9, Math.max(0.55, zoom.current + b.d)))}
            className="h-8 w-8 rounded-[6px] border border-white/25 bg-ink/80 font-mono text-[15px] text-paper hover:bg-ink"
          >
            {b.l}
          </button>
        ))}
      </div>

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

      {!ready && <Loading3D />}
    </div>
  );
}

/* ================================================================================== */

interface LabelData {
  id: string;
  name: string;
  badge: StatusBadge;
  todo: string;
  isMe: boolean;
  compact: boolean;
  activity?: string;
  minutes?: number | null;
  plan?: [number, number];
  wish?: boolean;
  emote?: string;
}

function Scene({
  ctl,
  mobile,
  zoom,
  labelEls,
  onLabels,
  onHover,
}: {
  ctl: Ctl;
  mobile: boolean;
  zoom: MutableRefObject<number>;
  labelEls: MutableRefObject<Map<string, HTMLDivElement>>;
  onLabels: (l: LabelData[]) => void;
  onHover: (id: string | null) => void;
}) {
  const P = ctl.propsRef.current;
  const th = THEMES_3D[P.theme];
  const { camera, gl } = useThree();
  const camTarget = useRef(new THREE.Vector3(0, 0, 0));
  const camYaw = useRef(0.3);
  const [remoteKey, setRemoteKey] = useState("");
  const goalRef = useRef<THREE.Mesh>(null);
  const groups = useRef(new Map<string, THREE.Group>());
  const tmp = useMemo(() => new THREE.Vector3(), []);
  const registerGroup = (id: string) => (g: THREE.Group | null) => {
    if (g) groups.current.set(id, g);
    else groups.current.delete(id);
  };

  // 원격 아바타 목록이 바뀌면 다시 그리기
  useFrame((state, delta) => {
    const dt = Math.min(0.05, delta);
    const props = ctl.propsRef.current;
    ctl.stepRef.current(dt);

    let key = "";
    const minute = Math.floor(Date.now() / 60000);
    for (const [id, r] of props.remotesRef.current) {
      const emo = r.emoteUntil && r.emoteUntil > Date.now() ? r.emote : "";
      key += `${id}|${r.userName}|${r.color}|${r.statusBadge}|${r.todoText}|${r.seatIndex}|${r.activity ?? ""}|${r.lamp ? 1 : 0}|${r.sitSince ? minute : ""}|${r.plan?.join("/") ?? ""}|${r.wish ?? ""}|${r.hat ?? ""}|${(r.props ?? []).join(",")}|${r.cup ?? ""}|${emo};`;
    }
    if (key !== remoteKey) setRemoteKey(key);

    // 카메라: 내 쥐 뒤쪽 비스듬히 위에서 가까이 (책상 건너편 자리면 뒤로 돌아가요)
    const p = ctl.pos.current;
    const hasMe = !!props.me;
    const fx = hasMe ? toX(p.x) : 0;
    const fz = hasMe ? toZ(p.y) : 2;
    camTarget.current.lerp(new THREE.Vector3(fx, 0, fz), Math.min(1, dt * 4));
    const sIdx = props.seatIndex;
    const facesDown = hasMe && sIdx >= 0 && sIdx < 100 && DESKS[sIdx]?.face === "down";
    const targetYaw = (facesDown ? Math.PI : 0) + (hasMe ? 0.42 : 0.3);
    camYaw.current = lerpAngle(camYaw.current, targetYaw, Math.min(1, dt * 2.5));
    ctl.viewYaw.current = camYaw.current;
    const aspect = state.size.width / state.size.height;
    const base = hasMe ? (aspect < 1 ? 8.6 : 6.6) : aspect < 1 ? 34 : 24;
    const d = base * zoom.current;
    const yaw = camYaw.current;
    const back = d * (hasMe ? 0.8 : 0.86);
    const up = d * (hasMe ? 0.62 : 0.62);
    const want = new THREE.Vector3(camTarget.current.x + Math.sin(yaw) * back, up, camTarget.current.z + Math.cos(yaw) * back);
    camera.position.lerp(want, Math.min(1, dt * 3.5));
    const ahead = hasMe ? 1.6 : 1;
    camera.lookAt(camTarget.current.x - Math.sin(yaw) * ahead, hasMe ? 0.85 : 0.7, camTarget.current.z - Math.cos(yaw) * ahead);

    // 이동 목표 표시
    const g = goalRef.current;
    if (g) {
      const path = ctl.path.current;
      if (path.length) {
        const last = path[path.length - 1];
        g.visible = true;
        g.position.set(toX(last.x), 0.03, toZ(last.y) - 0.2);
        const s = 1 + Math.sin(state.clock.elapsedTime * 6) * 0.12;
        g.scale.set(s, s, s);
      } else g.visible = false;
    }

    // 라벨 위치: 머리 위 지점을 화면 좌표로
    const W = state.size.width;
    const H = state.size.height;
    for (const [id, el] of labelEls.current) {
      const grp = groups.current.get(id);
      if (!grp) continue;
      tmp.set(0, 1.32, 0);
      grp.localToWorld(tmp);
      tmp.project(camera);
      if (tmp.z > 1 || tmp.x < -1.3 || tmp.x > 1.3 || tmp.y < -1.3 || tmp.y > 1.3) {
        el.style.transform = "translate(-9999px,0)";
        continue;
      }
      const sx = ((tmp.x + 1) / 2) * W;
      const sy = ((1 - tmp.y) / 2) * H;
      el.style.transform = `translate(${sx.toFixed(1)}px, ${sy.toFixed(1)}px) translate(-50%, -100%)`;
    }
  });

  const remoteIds = useMemo(
    () => remoteKey.split(";").filter(Boolean).map((s) => s.split("|")[0]),
    [remoteKey]
  );
  const { occupied, lit, seatProps } = useMemo(() => {
    const occupied = new Set<number>();
    const lit = new Set<number>();
    const seatProps = new Map<number, string[]>();
    for (const r of P.remotesRef.current.values()) {
      if (r.seatIndex < 0) continue;
      occupied.add(r.seatIndex);
      if (r.lamp) lit.add(r.seatIndex);
      const rp = [...(r.props ?? [])];
      if (r.cup) rp.unshift("takeout");
      if (rp.length) seatProps.set(r.seatIndex, rp);
    }
    if (P.me && P.seatIndex >= 0) {
      occupied.add(P.seatIndex);
      if (P.lamp) lit.add(P.seatIndex);
      const mp = [...(P.me.props ?? [])];
      if (P.me.cup) mp.unshift("takeout");
      if (mp.length) seatProps.set(P.seatIndex, mp);
    }
    return { occupied, lit, seatProps };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [remoteKey, P.seatIndex, P.me?.props?.join(","), P.me?.cup, P.lamp, !!P.me]);

  // 개발 모드에서만: 브라우저 테스트용으로 카메라 노출
  useEffect(() => {
    if (process.env.NODE_ENV !== "production") (window as unknown as { __lazy3d?: unknown }).__lazy3d = { camera, THREE };
  }, [camera]);

  const me = P.me;
  useEffect(() => {
    const list: LabelData[] = [];
    for (const id of remoteIds) {
      const r = P.remotesRef.current.get(id);
      if (!r) continue;
      const atDesk = r.seatIndex >= 0 && r.seatIndex < 100;
      list.push({
        id,
        name: r.userName,
        badge: r.statusBadge,
        todo: r.todoText,
        isMe: false,
        compact: atDesk || mobile,
        activity: r.activity,
        minutes: r.sitSince ? Math.floor((Date.now() - r.sitSince) / 60000) : null,
        plan: r.plan,
        wish: !!r.wish,
        emote: r.emoteUntil && r.emoteUntil > Date.now() ? r.emote : undefined,
      });
    }
    if (me)
      list.push({
        id: "me",
        name: me.userName,
        badge: me.badge,
        todo: me.todo,
        isMe: true,
        compact: false,
        activity: me.activity,
        minutes: me.minutes,
        plan: me.plan,
        wish: !!me.wish,
        emote: me.emote,
      });
    onLabels(list);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [remoteKey, me?.userName, me?.badge, me?.todo, me?.activity, me?.minutes, me?.plan?.join("/"), me?.wish, me?.emote, mobile]);

  const setCursor = (c: string) => (gl.domElement.style.cursor = c);
  const hoverOn = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    setCursor("pointer");
  };
  const hoverOff = () => setCursor("default");

  function onFloor(e: ThreeEvent<MouseEvent>) {
    e.stopPropagation();
    const t = tileOf(toPx(e.point.x), toPy(e.point.z) + 4);
    ctl.actions.current.walkTo(t.tx, t.ty, null);
  }
  function onSeat(seat: Seat) {
    return (e: ThreeEvent<MouseEvent>) => {
      e.stopPropagation();
      ctl.actions.current.trySit(seat);
    };
  }

  const nearSeat = P.me && P.seatIndex < 0 ? ctl.near : null;

  return (
    <>
      <color attach="background" args={[th.bg]} />
      <fog attach="fog" args={[th.fog, 30, 70]} />
      <hemisphereLight args={[th.hemiSky, th.hemiGround, th.hemi * TOD_LIGHT[resolveTod(P.tod)]]} />
      <ambientLight color={th.hemiSky} intensity={th.night ? 0.55 : 0.35} />
      <directionalLight
        position={[-10, 22, 14]}
        intensity={th.sunI * TOD_LIGHT[resolveTod(P.tod)]}
        color={th.sun}
        castShadow={!mobile}
        shadow-mapSize={[1024, 1024]}
        shadow-camera-left={-24}
        shadow-camera-right={24}
        shadow-camera-top={16}
        shadow-camera-bottom={-16}
        shadow-bias={-0.0008}
      />
      {/* 펜던트 조명 */}
      {[-14, -6, 2, 14].map((x, i) => (
        <PendantLamp key={x} x={x} z={i === 3 ? -1.5 : 0.5} th={th} light={!mobile || i % 2 === 0} />
      ))}

      <Room th={th} onFloor={onFloor} tod={resolveTod(P.tod)} />
      <Lanterns wishes={P.wishes ?? []} />
      {P.weather && P.weather !== "clear" && <Weather kind={P.weather} mobile={mobile} />}
      <Stage th={th} onPodium={ctl.propsRef.current.onOpenHost} hoverOn={hoverOn} hoverOff={hoverOff} />
      <Board th={th} onClick={() => ctl.propsRef.current.onOpenBoard()} hoverOn={hoverOn} hoverOff={hoverOff} />
      <TeaBar th={th} />
      <Lounge th={th} onSeat={onSeat} hoverOn={hoverOn} hoverOff={hoverOff} />
      <LongTable th={th} occupied={lit} mobile={mobile} />
      {DESKS.map((d) => (
        <SeatSet
          key={d.index}
          desk={d}
          th={th}
          occupied={occupied.has(d.index)}
          props={seatProps.get(d.index)}
          mine={!!P.me && P.seatIndex === d.index}
          onClick={onSeat(d)}
          hoverOn={hoverOn}
          hoverOff={hoverOff}
        />
      ))}
      {PLANTS.map((p, i) => (
        <Plant key={i} x={p.x + 0.5 - COLS / 2} z={p.y + 0.5 - ROWS / 2} th={th} />
      ))}

      {/* 근처 빈 자리 · 이동 목표 */}
      {nearSeat && (
        <mesh position={[toX(nearSeat.x), 0.025, toZ(nearSeat.y) - 0.2]} rotation-x={-Math.PI / 2}>
          <ringGeometry args={[0.42, 0.55, 28]} />
          <meshBasicMaterial color="#FF6A2C" transparent opacity={0.9} />
        </mesh>
      )}
      <mesh ref={goalRef} rotation-x={-Math.PI / 2} visible={false}>
        <ringGeometry args={[0.22, 0.32, 24]} />
        <meshBasicMaterial color="#FF6A2C" transparent opacity={0.85} />
      </mesh>

      {/* 아바타 */}
      {remoteIds.map((id) => (
        <RemoteMouse
          key={id}
          id={id}
          remotesRef={P.remotesRef}
          groupRef={registerGroup(id)}
          onHover={onHover}
          onPick={() => ctl.propsRef.current.onPickAvatar?.(id)}
          hoverOn={hoverOn}
          hoverOff={hoverOff}
        />
      ))}
      {P.me && <MyMouse ctl={ctl} groupRef={registerGroup("me")} />}
    </>
  );
}

/* --- 방 ------------------------------------------------------------------------- */

function Box({
  x,
  y,
  z,
  w,
  h,
  d,
  color,
  shadow = true,
  emissive,
  ...rest
}: {
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  d: number;
  color: string;
  shadow?: boolean;
  emissive?: string;
} & Partial<Pick<ThreeElements["mesh"], "onClick" | "onPointerOver" | "onPointerOut">>) {
  return (
    <mesh position={[x, y + h / 2, z]} castShadow={shadow} receiveShadow {...rest}>
      <boxGeometry args={[w, h, d]} />
      <meshStandardMaterial color={color} roughness={0.85} emissive={emissive ?? "#000000"} emissiveIntensity={emissive ? 1 : 0} />
    </mesh>
  );
}

function boxOf(r: Rect, y: number, h: number) {
  const c = rectCenter(r);
  return { x: c.x, z: c.z, w: r.w, d: r.h, y, h };
}

const Room = memo(function Room({
  th,
  onFloor,
  tod,
}: {
  th: Theme3D;
  onFloor: (e: ThreeEvent<MouseEvent>) => void;
  tod: Tod;
}) {
  const floorTex = useMemo(() => floorTexture(th), [th]);
  const sky = useMemo(() => skyTexture(tod), [tod]);
  useEffect(() => () => {
    floorTex.dispose();
    sky.dispose();
  }, [floorTex, sky]);
  const halfW = COLS / 2;
  const halfD = ROWS / 2;
  const wallZ = -halfD + 2; // 뒷벽 안쪽 면
  const windows = [-17, -9.5, 9.5, 17];
  const rug = rectCenter(RUG);
  // 칸막이 (라운지 경계, 가운데 통로)
  const px = PARTITION_X + 0.5 - halfW;
  const segA = { z1: 7 - halfD, z2: PARTITION_GAP.from - halfD };
  const segB = { z1: PARTITION_GAP.to + 1 - halfD, z2: ROWS - 1 - halfD };
  const doorL = DOOR.x - halfW;
  const doorR = DOOR.x + DOOR.w - halfW;
  return (
    <group>
      {/* 바닥 */}
      <mesh rotation-x={-Math.PI / 2} position={[0, 0, 0]} receiveShadow onClick={onFloor}>
        <planeGeometry args={[COLS, ROWS]} />
        <meshStandardMaterial map={floorTex} roughness={0.9} />
      </mesh>
      {/* 러그 */}
      <mesh rotation-x={-Math.PI / 2} position={[rug.x, 0.012, rug.z]} receiveShadow onClick={onFloor}>
        <planeGeometry args={[RUG.w, RUG.h]} />
        <meshStandardMaterial color={th.rug} roughness={1} />
      </mesh>
      {/* 뒷벽 + 창 */}
      <Box x={0} y={0} z={wallZ - 1} w={COLS} h={WALL_H} d={2} color={th.wall} shadow={false} />
      {windows.map((wx) => (
        <group key={wx} position={[wx, 0, wallZ + 0.02]}>
          <mesh position={[0, 2.05, 0]}>
            <planeGeometry args={[5.4, 2]} />
            <meshBasicMaterial map={sky} toneMapped={false} />
          </mesh>
          {/* 창틀 */}
          {[-2.7, 0, 2.7].map((fx) => (
            <Box key={fx} x={fx} y={1.0} z={0.04} w={0.12} h={2.1} d={0.1} color={th.trim} shadow={false} />
          ))}
          <Box x={0} y={0.98} z={0.04} w={5.5} h={0.12} d={0.16} color={th.trim} shadow={false} />
          <Box x={0} y={3.04} z={0.04} w={5.5} h={0.12} d={0.1} color={th.trim} shadow={false} />
        </group>
      ))}
      {/* 벽 몰딩 */}
      <Box x={0} y={0} z={wallZ + 0.03} w={COLS} h={0.18} d={0.06} color={th.trim} shadow={false} />
      {/* 옆벽 */}
      <Box x={-halfW + 0.5} y={0} z={0} w={1} h={WALL_H} d={ROWS} color={th.wall} shadow={false} />
      <Box x={halfW - 0.5} y={0} z={0} w={1} h={WALL_H} d={ROWS} color={th.wall} shadow={false} />
      {/* 앞벽은 낮게 (카메라 시야) + 출입구 */}
      <Box x={(-halfW + doorL) / 2} y={0} z={halfD - 0.5} w={doorL + halfW} h={0.4} d={1} color={th.trim} shadow={false} />
      <Box x={(doorR + halfW) / 2} y={0} z={halfD - 0.5} w={halfW - doorR} h={0.4} d={1} color={th.trim} shadow={false} />
      {/* 라운지 칸막이 */}
      {[segA, segB].map((s, i) => (
        <group key={i}>
          <Box x={px} y={0} z={(s.z1 + s.z2) / 2} w={0.3} h={1.05} d={s.z2 - s.z1} color={th.wood} />
          <Box x={px} y={1.05} z={(s.z1 + s.z2) / 2} w={0.5} h={0.22} d={s.z2 - s.z1} color={th.leaf} />
        </group>
      ))}
    </group>
  );
});

function PendantLamp({ x, z, th, light }: { x: number; z: number; th: Theme3D; light: boolean }) {
  return (
    <group position={[x, 0, z]}>
      <mesh position={[0, 4.4, 0]}>
        <cylinderGeometry args={[0.015, 0.015, 1.6]} />
        <meshBasicMaterial color="#2A211A" />
      </mesh>
      <mesh position={[0, 3.45, 0]}>
        <coneGeometry args={[0.55, 0.45, 18, 1, true]} />
        <meshStandardMaterial color={th.night ? "#C88A3A" : "#3E6B4E"} side={THREE.DoubleSide} />
      </mesh>
      <mesh position={[0, 3.28, 0]}>
        <sphereGeometry args={[0.16, 12, 10]} />
        <meshBasicMaterial color={th.lampColor} toneMapped={false} />
      </mesh>
      {light && <pointLight position={[0, 3.1, 0]} color={th.lampColor} intensity={th.lampI} distance={11} decay={1.6} />}
    </group>
  );
}

/* --- 가구 ----------------------------------------------------------------------- */

type Hover = { hoverOn: (e: ThreeEvent<PointerEvent>) => void; hoverOff: () => void };

/** 긴 공용 테이블 + 가운데 사각 스탠드 줄 */
const LongTable = memo(function LongTable({
  th,
  occupied,
  mobile,
}: {
  th: Theme3D;
  occupied: Set<number>;
  mobile: boolean;
}) {
  const c = rectCenter(TABLE);
  const lampCount = TABLE.w / 4;
  return (
    <group>
      <Box x={c.x} y={DESK_H - 0.06} z={c.z} w={TABLE.w} h={0.06} d={TABLE.h} color={th.deskTop} />
      {/* 가운데 전원 레일 */}
      <Box x={c.x} y={DESK_H} z={c.z} w={TABLE.w - 0.4} h={0.03} d={0.22} color="#2F2A26" shadow={false} />
      {/* 다리 */}
      {Array.from({ length: TABLE.w / 6 + 1 }, (_, i) => c.x - TABLE.w / 2 + 0.2 + i * ((TABLE.w - 0.4) / (TABLE.w / 6))).map((x) => (
        <Box key={x} x={x} y={0} z={c.z} w={0.1} h={DESK_H - 0.06} d={TABLE.h - 0.3} color="#D9D6CF" />
      ))}
      {/* 사각 스탠드: 두 자리마다 하나 */}
      {Array.from({ length: lampCount }, (_, j) => {
        const x = TABLE.x + 2 + j * 4 - COLS / 2;
        const k = j * 2;
        const lit = [k, k + 1, k + SEATS_PER_SIDE, k + 1 + SEATS_PER_SIDE].some((i) => occupied.has(i));
        return (
          <group key={j} position={[x, DESK_H + 0.03, c.z]}>
            <mesh position={[0, 0.25, 0]}>
              <cylinderGeometry args={[0.02, 0.02, 0.5, 6]} />
              <meshStandardMaterial color="#2F2A26" />
            </mesh>
            <mesh position={[0, 0.62, 0]}>
              <boxGeometry args={[0.46, 0.5, 0.46]} />
              <meshBasicMaterial color={lit ? "#FFF1C9" : th.night ? "#E8DDC4" : "#FFF8E6"} toneMapped={false} />
            </mesh>
            {lit && (
              <mesh position={[0, 0.005, 0]} rotation-x={-Math.PI / 2}>
                <circleGeometry args={[1.1, 24]} />
                <meshBasicMaterial color={th.lampColor} transparent opacity={th.night ? 0.3 : 0.14} toneMapped={false} />
              </mesh>
            )}
            {lit && !mobile && j % 2 === 0 && (
              <pointLight position={[0, 0.7, 0]} color={th.lampColor} intensity={th.night ? 3 : 1.2} distance={5} decay={1.6} />
            )}
          </group>
        );
      })}
    </group>
  );
});

/** 자리 하나: 흰 바퀴 의자 + 노트북 */
const SeatSet = memo(function SeatSet({
  desk,
  th,
  occupied,
  mine,
  props: deskProps,
  onClick,
  hoverOn,
  hoverOff,
}: {
  desk: (typeof DESKS)[number];
  th: Theme3D;
  occupied: boolean;
  mine: boolean;
  props?: string[];
  onClick: (e: ThreeEvent<MouseEvent>) => void;
} & Hover) {
  const sx = toX(desk.x);
  const sz = toZ(desk.y);
  const s = desk.face === "up" ? 1 : -1; // 앉은 사람이 테이블의 +z 쪽(1) / -z 쪽(-1)
  const handlers = { onClick, onPointerOver: hoverOn, onPointerOut: hoverOff };
  const edgeZ = desk.face === "up" ? TABLE.y + TABLE.h - ROWS / 2 : TABLE.y - ROWS / 2;
  const lapZ = edgeZ - s * 0.42;
  return (
    <group>
      {/* 클릭 영역: 테이블의 내 몫 */}
      <mesh position={[sx, DESK_H + 0.01, edgeZ - s * 0.5]} rotation-x={-Math.PI / 2} {...handlers}>
        <planeGeometry args={[1.9, 0.95]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>
      {/* 노트북 */}
      <group position={[sx - 0.1, DESK_H, lapZ]}>
        <Box x={0} y={0} z={0} w={0.5} h={0.025} d={0.34} color="#C9CCD2" />
        <mesh position={[0, 0.17, -s * 0.17]} rotation-x={s * -0.25}>
          <boxGeometry args={[0.5, 0.33, 0.02]} />
          <meshStandardMaterial
            color="#C9CCD2"
            emissive={occupied ? "#7FB2E8" : "#000000"}
            emissiveIntensity={occupied ? 0.5 : 0}
          />
        </mesh>
      </group>
      {occupied &&
        deskProps?.slice(0, 3).map((k, i) => (
          <group key={k} position={[sx + [-0.62, 0.45, 0.72][i], DESK_H, lapZ + s * [0.0, -0.12, 0.08][i]]} rotation-y={s > 0 ? 0 : Math.PI}>
            <DeskProp kind={k} />
          </group>
        ))}
      {occupied && !deskProps?.length && (
        <mesh position={[sx + 0.42, DESK_H + 0.08, lapZ + s * 0.05]} castShadow>
          <cylinderGeometry args={[0.06, 0.05, 0.16, 10]} />
          <meshStandardMaterial color={desk.index % 3 ? "#7FC8C0" : "#F2B26B"} />
        </mesh>
      )}
      {/* 의자 (등받이는 테이블 반대쪽) */}
      <group position={[sx, 0, sz]}>
        <Box x={0} y={0.4} z={0} w={0.55} h={0.07} d={0.5} color={th.chair} {...handlers} />
        <mesh position={[0, 0.72, s * 0.27]} rotation-x={s * 0.12} castShadow {...handlers}>
          <boxGeometry args={[0.55, 0.5, 0.06]} />
          <meshStandardMaterial color={th.chair} roughness={0.6} />
        </mesh>
        <Box x={0} y={0.08} z={0} w={0.05} h={0.32} d={0.05} color="#B8B8B4" shadow={false} />
        {[0, 1, 2, 3, 4].map((k) => {
          const a = (k / 5) * Math.PI * 2;
          return (
            <mesh key={k} position={[Math.cos(a) * 0.2, 0.04, Math.sin(a) * 0.2]}>
              <sphereGeometry args={[0.04, 6, 5]} />
              <meshStandardMaterial color="#9A9A96" />
            </mesh>
          );
        })}
      </group>
      {mine && (
        <mesh position={[sx, 0.02, sz]} rotation-x={-Math.PI / 2}>
          <ringGeometry args={[0.5, 0.6, 28]} />
          <meshBasicMaterial color="#FFD75E" />
        </mesh>
      )}
    </group>
  );
});

function Stage({
  th,
  onPodium,
  hoverOn,
  hoverOff,
}: { th: Theme3D; onPodium: () => void } & Hover) {
  const s = boxOf(STAGE, 0, 0.18);
  const p = boxOf(PODIUM, 0.18, 1.0);
  const sign = useMemo(() => signTexture(["🎤 호스트 단상", "눌러서 공지 보기"], "#2A211A", "#FFD75E"), []);
  const click = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    onPodium();
  };
  return (
    <group>
      <Box {...s} color={th.stage} />
      <Box {...p} color={th.woodDark} onClick={click} onPointerOver={hoverOn} onPointerOut={hoverOff} />
      <Box x={p.x} y={1.18} z={p.z} w={2.3} h={0.08} d={1.2} color={th.wood} onClick={click} />
      <mesh position={[p.x, 0.7, p.z + p.d / 2 + 0.01]} onClick={click} onPointerOver={hoverOn} onPointerOut={hoverOff}>
        <planeGeometry args={[1.8, 0.9]} />
        <meshBasicMaterial map={sign} toneMapped={false} />
      </mesh>
      {/* 마이크 */}
      <mesh position={[p.x + 0.5, 1.45, p.z]}>
        <cylinderGeometry args={[0.015, 0.015, 0.5]} />
        <meshStandardMaterial color="#2F2A26" />
      </mesh>
      <mesh position={[p.x + 0.5, 1.72, p.z]}>
        <sphereGeometry args={[0.06, 10, 8]} />
        <meshStandardMaterial color="#555" />
      </mesh>
    </group>
  );
}

function Board({ th, onClick, hoverOn, hoverOff }: { th: Theme3D; onClick: () => void } & Hover) {
  const c = rectCenter(BOARD);
  const tex = useMemo(() => signTexture(["📋 규칙 · 랭킹", "10:30 출석 · 2시간 집중", "눌러서 보기"], "#FFFDF7", "#2A211A"), []);
  const click = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    onClick();
  };
  return (
    <group position={[c.x, 0, c.z]}>
      <Box x={-2.6} y={0} z={0} w={0.1} h={1.0} d={0.1} color={th.woodDark} />
      <Box x={2.6} y={0} z={0} w={0.1} h={1.0} d={0.1} color={th.woodDark} />
      <Box x={0} y={0.9} z={0} w={5.6} h={1.7} d={0.12} color={th.trim} onClick={click} onPointerOver={hoverOn} onPointerOut={hoverOff} />
      <mesh position={[0, 1.75, 0.07]} onClick={click} onPointerOver={hoverOn} onPointerOut={hoverOff}>
        <planeGeometry args={[5.3, 1.45]} />
        <meshBasicMaterial map={tex} toneMapped={false} />
      </mesh>
    </group>
  );
}

function TeaBar({ th }: { th: Theme3D }) {
  const b = boxOf(TEA_BAR, 0, 0.95);
  return (
    <group>
      <Box {...b} color={th.wood} />
      <Box x={b.x} y={0.95} z={b.z} w={b.w + 0.1} h={0.06} d={b.d + 0.1} color={th.deskTop} />
      {[-3.5, -2.8, -2.1, 1.2, 1.9].map((x, i) => (
        <mesh key={x} position={[b.x + x, 1.08, b.z + 0.3]} castShadow>
          <cylinderGeometry args={[0.1, 0.08, 0.16, 12]} />
          <meshStandardMaterial color={["#FFFDF7", "#F2C2A8", "#9DBF8E", "#FFD75E", "#8E9CC2"][i]} />
        </mesh>
      ))}
      <mesh position={[b.x - 0.4, 1.18, b.z - 0.2]} castShadow>
        <sphereGeometry args={[0.22, 14, 10]} />
        <meshStandardMaterial color="#C0533A" />
      </mesh>
      {/* 메뉴판 */}
      <Box x={b.x} y={1.4} z={b.z - 0.85} w={3} h={1.1} d={0.06} color="#2A211A" shadow={false} />
    </group>
  );
}

function Lounge({
  th,
  onSeat,
  hoverOn,
  hoverOff,
}: { th: Theme3D; onSeat: (s: Seat) => (e: ThreeEvent<MouseEvent>) => void } & Hover) {
  const a = boxOf(SOFA_A, 0, 0.42);
  const b = boxOf(SOFA_B, 0, 0.42);
  const t = boxOf(TEA_TABLE, 0, 0.42);
  const ac = boxOf(ARMCHAIR, 0, 0.42);
  const bs = boxOf(BOOKSHELF, 0, 1.7);
  // 소파 클릭: 가장 가까운 라운지 자리
  const pick = (e: ThreeEvent<MouseEvent>) => {
    const px = toPx(e.point.x);
    const py = toPy(e.point.z);
    let best = LOUNGE_SEATS[0];
    let bd = Infinity;
    for (const s of LOUNGE_SEATS) {
      const d = Math.hypot(s.x - px, s.y - py);
      if (d < bd) {
        bd = d;
        best = s;
      }
    }
    onSeat(best)(e);
  };
  const h = { onClick: pick, onPointerOver: hoverOn, onPointerOut: hoverOff };
  const bookColors = ["#E08A5E", "#6E8FC9", "#FFD75E", "#9DBF8E", "#C98B5E", "#B48EC9"];
  return (
    <group>
      {/* 소파 A (등받이 북쪽) */}
      <Box {...a} color={th.sofa} {...h} />
      <Box x={a.x} y={0.42} z={a.z - 0.38} w={a.w} h={0.45} d={0.24} color={th.sofa} {...h} />
      <Box x={a.x - a.w / 2 + 0.12} y={0.42} z={a.z} w={0.24} h={0.22} d={a.d} color={th.sofa} />
      <Box x={a.x + a.w / 2 - 0.12} y={0.42} z={a.z} w={0.24} h={0.22} d={a.d} color={th.sofa} />
      {/* 소파 B (등받이 남쪽) */}
      <Box {...b} color={th.sofa} {...h} />
      <Box x={b.x} y={0.42} z={b.z + 0.38} w={b.w} h={0.45} d={0.24} color={th.sofa} {...h} />
      <Box x={b.x - b.w / 2 + 0.12} y={0.42} z={b.z} w={0.24} h={0.22} d={b.d} color={th.sofa} />
      <Box x={b.x + b.w / 2 - 0.12} y={0.42} z={b.z} w={0.24} h={0.22} d={b.d} color={th.sofa} />
      {/* 티 테이블 */}
      <Box {...t} color={th.wood} />
      <mesh position={[t.x - 0.4, 0.5, t.z]} castShadow>
        <cylinderGeometry args={[0.09, 0.07, 0.14, 12]} />
        <meshStandardMaterial color="#FFFDF7" />
      </mesh>
      {/* 1인 소파 (등받이 동쪽) */}
      <Box {...ac} color={th.chair} {...h} />
      <Box x={ac.x + 0.38} y={0.42} z={ac.z} w={0.24} h={0.5} d={ac.d} color={th.chair} {...h} />
      {/* 책장 */}
      <Box {...bs} color={th.woodDark} />
      {[0.25, 0.75, 1.25].map((y) =>
        Array.from({ length: 10 }, (_, i) => (
          <Box
            key={`${y}-${i}`}
            x={bs.x - 1.7 + i * 0.36}
            y={y}
            z={bs.z + 0.3}
            w={0.24}
            h={0.36 + ((i * 7) % 3) * 0.04}
            d={0.3}
            color={bookColors[(i + y * 4) % bookColors.length]}
            shadow={false}
          />
        ))
      )}
    </group>
  );
}

function Plant({ x, z, th }: { x: number; z: number; th: Theme3D }) {
  return (
    <group position={[x, 0, z]}>
      <mesh position={[0, 0.22, 0]} castShadow>
        <cylinderGeometry args={[0.24, 0.18, 0.44, 10]} />
        <meshStandardMaterial color={th.pot} flatShading />
      </mesh>
      <mesh position={[0, 0.78, 0]} castShadow>
        <icosahedronGeometry args={[0.42, 0]} />
        <meshStandardMaterial color={th.leaf} flatShading />
      </mesh>
      <mesh position={[0.12, 1.12, 0.05]} castShadow>
        <icosahedronGeometry args={[0.28, 0]} />
        <meshStandardMaterial color={th.leaf} flatShading />
      </mesh>
    </group>
  );
}

/* --- 아바타 (로우폴리 쥐) ---------------------------------------------------------- */

type Pose = "idle" | "desk" | "wave" | "up";
/** 걷는 중인지, 앉았는지 (프레임마다 갱신, 팔·다리가 읽어요) */
type Motion = MutableRefObject<{ moving: boolean; seated: boolean }>;

function poseOf(emote: string | undefined, seatIndex: number): Pose {
  if (emote === "👋" || emote === "☕") return "wave";
  if (emote === "🙆") return "up";
  if (seatIndex >= 0 && seatIndex < 100) return "desk";
  return "idle";
}

/** 팔 하나: 어깨에서 매달린 짧은 팔 + 동그란 손 */
function Arm({ side, pose, color, paw, motion }: { side: -1 | 1; pose: Pose; color: string; paw: string; motion?: Motion }) {
  const ref = useRef<THREE.Group>(null);
  // 기본 각도 (z: 옆으로 벌리기, x: 앞으로 뻗기)
  const base =
    pose === "desk"
      ? { z: side * 0.2, x: -1.15 }
      : pose === "up"
        ? { z: side * 2.75, x: 0 }
        : pose === "wave" && side === 1
          ? { z: 2.5, x: -0.2 }
          : { z: side * 0.38, x: 0 };
  useFrame(({ clock }) => {
    const g = ref.current;
    if (!g) return;
    const t = clock.elapsedTime;
    let z = base.z;
    let x = base.x;
    if (pose === "wave" && side === 1) z += Math.sin(t * 10) * 0.35; // 손 흔들기
    if (pose === "desk") x += Math.sin(t * 9 + side) * 0.06; // 타닥타닥
    if (pose === "up") z += Math.sin(t * 2.5) * 0.12 * side;
    // 걸을 때: 다리와 엇갈려 앞뒤로 흔들기
    if (pose === "idle" && motion?.current.moving) {
      x = Math.sin(t * 12 + (side === 1 ? 0 : Math.PI)) * 0.75;
      z = side * 0.22;
    }
    g.rotation.z += (z - g.rotation.z) * 0.25;
    g.rotation.x += (x - g.rotation.x) * 0.25;
  });
  return (
    <group ref={ref} position={[side * 0.25, 0.5, 0.03]}>
      <mesh position={[0, -0.12, 0]} castShadow>
        <capsuleGeometry args={[0.055, 0.14, 4, 8]} />
        <meshStandardMaterial color={color} flatShading />
      </mesh>
      <mesh position={[0, -0.23, 0]}>
        <sphereGeometry args={[0.062, 10, 8]} />
        <meshStandardMaterial color={paw} />
      </mesh>
    </group>
  );
}

/** 다리: 엉덩이에서 매달린 짧은 다리 + 발. 걸을 땐 번갈아 앞뒤로, 앉으면 앞으로 */
function Leg({ side, color, paw, motion }: { side: -1 | 1; color: string; paw: string; motion?: Motion }) {
  const ref = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    const g = ref.current;
    if (!g) return;
    const m = motion?.current;
    const target = m?.seated ? -1.35 : m?.moving ? Math.sin(clock.elapsedTime * 12 + (side === 1 ? Math.PI : 0)) * 0.65 : 0;
    g.rotation.x += (target - g.rotation.x) * 0.3;
  });
  return (
    <group ref={ref} position={[side * 0.12, 0.15, 0.02]}>
      <mesh position={[0, -0.06, 0]}>
        <capsuleGeometry args={[0.055, 0.06, 4, 8]} />
        <meshStandardMaterial color={color} flatShading />
      </mesh>
      <mesh position={[0, -0.12, 0.05]} scale={[0.075, 0.04, 0.11]}>
        <sphereGeometry args={[1, 8, 6]} />
        <meshStandardMaterial color={paw} />
      </mesh>
    </group>
  );
}

function MouseBody({ color, hat, pose = "idle", motion }: { color: number; hat?: string; pose?: Pose; motion?: Motion }) {
  const c = AVATAR_COLORS[((color % AVATAR_COLORS.length) + AVATAR_COLORS.length) % AVATAR_COLORS.length];
  return (
    <group>
      <Arm side={-1} pose={pose} color={c.body} paw={c.ear} motion={motion} />
      <Arm side={1} pose={pose} color={c.body} paw={c.ear} motion={motion} />
      <Leg side={-1} color={c.body} paw={c.ear} motion={motion} />
      <Leg side={1} color={c.body} paw={c.ear} motion={motion} />
      {/* 몸 */}
      <mesh position={[0, 0.36, 0]} scale={[0.3, 0.34, 0.28]} castShadow>
        <sphereGeometry args={[1, 14, 12]} />
        <meshStandardMaterial color={c.body} flatShading />
      </mesh>
      {/* 배 */}
      <mesh position={[0, 0.34, 0.16]} scale={[0.18, 0.22, 0.14]}>
        <sphereGeometry args={[1, 12, 10]} />
        <meshStandardMaterial color="#FFF6EA" flatShading />
      </mesh>
      {/* 머리 */}
      <mesh position={[0, 0.8, 0.02]} castShadow>
        <sphereGeometry args={[0.25, 14, 12]} />
        <meshStandardMaterial color={c.body} flatShading />
      </mesh>
      {/* 귀 */}
      {[-1, 1].map((s) => (
        <group key={s} position={[s * 0.19, 1.02, -0.02]} rotation-z={-s * 0.35}>
          <mesh scale={[0.14, 0.14, 0.05]}>
            <sphereGeometry args={[1, 12, 8]} />
            <meshStandardMaterial color={c.body} flatShading />
          </mesh>
          <mesh position={[0, 0, 0.03]} scale={[0.09, 0.09, 0.03]}>
            <sphereGeometry args={[1, 12, 8]} />
            <meshStandardMaterial color={c.ear} />
          </mesh>
        </group>
      ))}
      {/* 눈 · 코 · 볼 */}
      {[-1, 1].map((s) => (
        <mesh key={`e${s}`} position={[s * 0.09, 0.84, 0.225]}>
          <sphereGeometry args={[0.032, 8, 6]} />
          <meshBasicMaterial color="#2A211A" />
        </mesh>
      ))}
      <mesh position={[0, 0.76, 0.26]}>
        <sphereGeometry args={[0.035, 8, 6]} />
        <meshBasicMaterial color="#E87F8C" />
      </mesh>
      {[-1, 1].map((s) => (
        <mesh key={`c${s}`} position={[s * 0.15, 0.74, 0.19]} scale={[0.05, 0.03, 0.02]}>
          <sphereGeometry args={[1, 8, 6]} />
          <meshBasicMaterial color="#F6A9A9" transparent opacity={0.8} />
        </mesh>
      ))}
      {/* 꼬리: 짧고 동그랗게 말린 꼬리 + 방울 */}
      <mesh position={[0, 0.16, -0.3]} scale={[0.05, 0.05, 0.07]}>
        <sphereGeometry args={[1, 8, 6]} />
        <meshStandardMaterial color={c.ear} />
      </mesh>
      <mesh position={[0, 0.22, -0.36]} scale={[0.045, 0.06, 0.045]}>
        <sphereGeometry args={[1, 8, 6]} />
        <meshStandardMaterial color={c.ear} />
      </mesh>
      <mesh position={[0, 0.3, -0.35]}>
        <sphereGeometry args={[0.06, 10, 8]} />
        <meshStandardMaterial color={c.ear} />
      </mesh>
      {hat && hat !== "none" && <Hat kind={hat} />}
    </group>
  );
}

function Label({
  name,
  badge,
  todo,
  isMe,
  compact,
  activity,
  minutes,
  plan,
  wish,
  emote,
}: Omit<LabelData, "id">) {
  return (
    <div className="pointer-events-none flex select-none flex-col items-center gap-0.5 whitespace-nowrap">
      {emote && <span className="animate-bounce text-[26px] leading-none drop-shadow">{emote}</span>}
      {todo && !compact && (
        <span className="max-w-[160px] truncate rounded-lg bg-white/95 px-2 py-0.5 text-[10.5px] font-semibold text-ink shadow">
          💭 {todo}
        </span>
      )}
      <span
        className={cn(
          "flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-extrabold shadow",
          isMe ? "bg-carrot text-white" : "bg-[#1E1A16]/80 text-white"
        )}
      >
        {isMe ? (
          <span className="rounded-full bg-white px-1 text-[9.5px] text-carrot">나</span>
        ) : (
          <span className={cn("h-1.5 w-1.5 rounded-full", badge === "focus" ? "bg-[#5BD48A]" : badge === "done" ? "bg-[#FFB27A]" : "bg-butter")} />
        )}
        {plan && <span className="font-bold opacity-90">📝{plan[0]}/{plan[1]}</span>}
        {wish && <span>🏮</span>}
        {name}
        <span className="max-w-[110px] truncate font-bold opacity-85">
          · {activity || BADGE_LABEL[badge]}
          {minutes !== null && minutes !== undefined ? ` · ${minutes}분` : ""}
        </span>
      </span>
    </div>
  );
}

function useMouseAnim() {
  const yaw = useRef(0);
  return (
    g: THREE.Group,
    t: number,
    dt: number,
    x: number,
    z: number,
    dir: Dir,
    moving: boolean,
    seated: boolean,
    emote?: string,
    jumpAt = 0
  ) => {
    yaw.current = lerpAngle(yaw.current, DIR_YAW[dir], Math.min(1, dt * 12));
    g.rotation.y = yaw.current;
    let bob = moving ? Math.abs(Math.sin(t * 12)) * 0.07 : seated ? 0 : Math.sin(t * 2) * 0.01;
    let pitch = 0;
    let stretch = 1;
    if (emote === "👋") bob += Math.abs(Math.sin(t * 9)) * 0.16; // 콩콩 뛰며 인사
    if (emote === "🙇") pitch = Math.max(0, Math.sin(t * 3)) * 0.55; // 꾸벅
    if (emote === "🙆") stretch = 1 + Math.max(0, Math.sin(t * 2.5)) * 0.18; // 기지개
    // 점프: 0.55초 동안 포물선
    const jt = (Date.now() - jumpAt) / 550;
    if (jt >= 0 && jt < 1) bob += Math.sin(Math.PI * jt) * 0.75;
    g.position.set(x, (seated ? 0.3 : 0) + bob, z);
    g.rotation.z = moving ? Math.sin(t * 12) * 0.08 : emote === "👋" ? Math.sin(t * 9) * 0.12 : 0;
    g.rotation.x = pitch;
    g.scale.set(1 / Math.sqrt(stretch), stretch, 1 / Math.sqrt(stretch));
  };
}

function MyMouse({ ctl, groupRef }: { ctl: Ctl; groupRef: (g: THREE.Group | null) => void }) {
  const g = useRef<THREE.Group | null>(null);
  const motion = useRef({ moving: false, seated: false });
  const anim = useMouseAnim();
  const me = ctl.propsRef.current.me!;
  useFrame((s, d) => {
    if (!g.current) return;
    const p = ctl.pos.current;
    const sIdx = ctl.propsRef.current.seatIndex;
    const zOff = sIdx >= 0 && sIdx < 100 ? 0 : sIdx >= 100 ? -0.1 : -0.2;
    motion.current.moving = p.moving;
    motion.current.seated = sIdx >= 0;
    anim(g.current, s.clock.elapsedTime, Math.min(0.05, d), toX(p.x), toZ(p.y) + zOff, p.dir, p.moving, sIdx >= 0, ctl.propsRef.current.me?.emote, ctl.jumpAt.current);
  });
  return (
    <group
      ref={(el) => {
        g.current = el;
        groupRef(el);
      }}
    >
      <MouseBody color={me.color} hat={me.hat} pose={poseOf(me.emote, ctl.propsRef.current.seatIndex)} motion={motion} />
      <Shadow />
    </group>
  );
}

function Shadow() {
  return (
    <mesh position={[0, 0.01, 0]} rotation-x={-Math.PI / 2}>
      <circleGeometry args={[0.32, 18]} />
      <meshBasicMaterial color="#000" transparent opacity={0.18} />
    </mesh>
  );
}

function RemoteMouse({
  id,
  remotesRef,
  groupRef,
  onHover,
  onPick,
  hoverOn,
  hoverOff,
}: {
  id: string;
  remotesRef: MutableRefObject<Map<string, RemoteAvatar>>;
  groupRef: (g: THREE.Group | null) => void;
  onHover: (id: string | null) => void;
  onPick: () => void;
} & Hover) {
  const g = useRef<THREE.Group | null>(null);
  const motion = useRef({ moving: false, seated: false });
  const anim = useMouseAnim();
  const r = remotesRef.current.get(id);
  useFrame((s, d) => {
    const cur = remotesRef.current.get(id);
    if (!g.current || !cur) return;
    const moving = cur.moving || Math.hypot(cur.tx - cur.x, cur.ty - cur.y) > 1;
    const zOff = cur.seatIndex >= 0 && cur.seatIndex < 100 ? 0 : cur.seatIndex >= 100 ? -0.1 : -0.2;
    motion.current.moving = moving;
    motion.current.seated = cur.seatIndex >= 0;
    const emo = cur.emoteUntil && cur.emoteUntil > Date.now() ? cur.emote : undefined;
    anim(g.current, s.clock.elapsedTime, Math.min(0.05, d), toX(cur.x), toZ(cur.y) + zOff, cur.dir, moving, cur.seatIndex >= 0, emo, cur.jumpAt ?? 0);
  });
  if (!r) return null;
  return (
    <group
      ref={(el) => {
        g.current = el;
        groupRef(el);
      }}
      onPointerOver={(e) => {
        hoverOn(e);
        onHover(id);
      }}
      onPointerOut={() => {
        hoverOff();
        onHover(null);
      }}
      onClick={(e) => {
        e.stopPropagation();
        onPick();
      }}
    >
      <MouseBody color={r.color} hat={r.hat} pose={poseOf(r.emoteUntil && r.emoteUntil > Date.now() ? r.emote : undefined, r.seatIndex)} motion={motion} />
      <Shadow />
    </group>
  );
}

/* --- 모자 ------------------------------------------------------------------------- */

function Hat({ kind }: { kind: string }) {
  switch (kind) {
    case "ribbon":
      return (
        <group position={[0.12, 1.03, 0.08]} rotation-z={-0.4}>
          {[-1, 1].map((sx) => (
            <mesh key={sx} position={[sx * 0.06, 0, 0]} rotation-z={sx * 1.2}>
              <coneGeometry args={[0.055, 0.12, 8]} />
              <meshStandardMaterial color="#FF7FA8" />
            </mesh>
          ))}
          <mesh>
            <sphereGeometry args={[0.035, 8, 6]} />
            <meshStandardMaterial color="#FF5C8D" />
          </mesh>
        </group>
      );
    case "band":
      return (
        <group position={[0, 0.9, 0.02]}>
          <mesh rotation-x={Math.PI / 2}>
            <torusGeometry args={[0.245, 0.035, 8, 24]} />
            <meshStandardMaterial color="#F3F1EA" />
          </mesh>
          <mesh position={[0, 0, 0.25]}>
            <circleGeometry args={[0.045, 12]} />
            <meshBasicMaterial color="#E8443A" />
          </mesh>
        </group>
      );
    case "beanie":
      return (
        <group position={[0, 0.92, 0.02]}>
          <mesh scale={[1, 0.75, 1]}>
            <sphereGeometry args={[0.262, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2]} />
            <meshStandardMaterial color="#F2A65A" flatShading />
          </mesh>
          <mesh position={[0, 0.02, 0]} rotation-x={Math.PI / 2}>
            <torusGeometry args={[0.25, 0.04, 8, 20]} />
            <meshStandardMaterial color="#FFF3E0" />
          </mesh>
          <mesh position={[0, 0.22, 0]}>
            <sphereGeometry args={[0.07, 10, 8]} />
            <meshStandardMaterial color="#FFF3E0" />
          </mesh>
        </group>
      );
    case "headphone":
      return (
        <group position={[0, 0.82, 0.02]}>
          <mesh rotation-z={Math.PI / 2} rotation-y={Math.PI / 2}>
            <torusGeometry args={[0.27, 0.025, 6, 20, Math.PI]} />
            <meshStandardMaterial color="#3E4A61" />
          </mesh>
          {[-1, 1].map((sx) => (
            <mesh key={sx} position={[sx * 0.27, 0, 0]} rotation-z={Math.PI / 2}>
              <cylinderGeometry args={[0.08, 0.08, 0.07, 14]} />
              <meshStandardMaterial color="#7FB8E6" />
            </mesh>
          ))}
        </group>
      );
    case "flower":
      return (
        <group position={[-0.14, 1.0, 0.12]}>
          {[0, 1, 2, 3, 4].map((k) => {
            const a = (k / 5) * Math.PI * 2;
            return (
              <mesh key={k} position={[Math.cos(a) * 0.05, Math.sin(a) * 0.05, 0]}>
                <sphereGeometry args={[0.035, 8, 6]} />
                <meshStandardMaterial color="#FFFFFF" />
              </mesh>
            );
          })}
          <mesh position={[0, 0, 0.015]}>
            <sphereGeometry args={[0.03, 8, 6]} />
            <meshStandardMaterial color="#FFC93C" />
          </mesh>
        </group>
      );
    case "crown":
      return (
        <group position={[0, 1.04, 0.02]}>
          <mesh>
            <cylinderGeometry args={[0.13, 0.14, 0.08, 10, 1, true]} />
            <meshStandardMaterial color="#FFCF3F" metalness={0.4} roughness={0.4} side={THREE.DoubleSide} />
          </mesh>
          {[0, 1, 2, 3, 4].map((k) => {
            const a = (k / 5) * Math.PI * 2;
            return (
              <mesh key={k} position={[Math.cos(a) * 0.13, 0.08, Math.sin(a) * 0.13]}>
                <coneGeometry args={[0.03, 0.08, 6]} />
                <meshStandardMaterial color="#FFCF3F" metalness={0.4} roughness={0.4} />
              </mesh>
            );
          })}
        </group>
      );
    default:
      return null;
  }
}

/* --- 책상 소품 --------------------------------------------------------------------- */

function DeskProp({ kind }: { kind: string }) {
  switch (kind) {
    case "takeout":
      return (
        <group>
          <mesh position={[0, 0.09, 0]} castShadow>
            <cylinderGeometry args={[0.06, 0.045, 0.18, 12]} />
            <meshStandardMaterial color="#C9A77C" />
          </mesh>
          <mesh position={[0, 0.19, 0]}>
            <cylinderGeometry args={[0.064, 0.064, 0.025, 12]} />
            <meshStandardMaterial color="#FFFFFF" />
          </mesh>
          <mesh position={[0, 0.09, 0]}>
            <cylinderGeometry args={[0.062, 0.05, 0.05, 12, 1, true]} />
            <meshStandardMaterial color="#5B3A24" side={THREE.DoubleSide} />
          </mesh>
        </group>
      );
    case "mug":
      return (
        <group>
          <mesh position={[0, 0.07, 0]} castShadow>
            <cylinderGeometry args={[0.065, 0.06, 0.14, 12]} />
            <meshStandardMaterial color="#FFFDF7" />
          </mesh>
          <mesh position={[0.075, 0.07, 0]}>
            <torusGeometry args={[0.035, 0.012, 6, 12]} />
            <meshStandardMaterial color="#FFFDF7" />
          </mesh>
        </group>
      );
    case "plant":
      return (
        <group>
          <mesh position={[0, 0.06, 0]} castShadow>
            <cylinderGeometry args={[0.07, 0.055, 0.12, 10]} />
            <meshStandardMaterial color="#D98C5F" />
          </mesh>
          <mesh position={[0, 0.2, 0]} castShadow>
            <icosahedronGeometry args={[0.1, 0]} />
            <meshStandardMaterial color="#6DBE6A" flatShading />
          </mesh>
        </group>
      );
    case "postit":
      return (
        <mesh position={[0, 0.07, 0]} rotation-x={-0.2}>
          <boxGeometry args={[0.14, 0.14, 0.01]} />
          <meshStandardMaterial color="#FFE16B" />
        </mesh>
      );
    case "frame":
      return (
        <group rotation-x={-0.25}>
          <mesh position={[0, 0.09, 0]} castShadow>
            <boxGeometry args={[0.16, 0.18, 0.02]} />
            <meshStandardMaterial color="#B88A57" />
          </mesh>
          <mesh position={[0, 0.09, 0.011]}>
            <planeGeometry args={[0.12, 0.14]} />
            <meshBasicMaterial color="#BFE3F5" />
          </mesh>
        </group>
      );
    case "calendar":
      return (
        <group>
          <mesh position={[0, 0.06, 0]} rotation-x={-0.35}>
            <boxGeometry args={[0.16, 0.13, 0.02]} />
            <meshStandardMaterial color="#FFFFFF" />
          </mesh>
          <mesh position={[0, 0.115, -0.02]} rotation-x={-0.35}>
            <boxGeometry args={[0.16, 0.03, 0.022]} />
            <meshStandardMaterial color="#E8443A" />
          </mesh>
        </group>
      );
    case "cat":
      return (
        <group>
          <mesh position={[0, 0.07, 0]} scale={[1, 0.85, 1]} castShadow>
            <sphereGeometry args={[0.08, 10, 8]} />
            <meshStandardMaterial color="#F2B26B" flatShading />
          </mesh>
          <mesh position={[0, 0.17, 0.02]}>
            <sphereGeometry args={[0.06, 10, 8]} />
            <meshStandardMaterial color="#F2B26B" flatShading />
          </mesh>
          {[-1, 1].map((sx) => (
            <mesh key={sx} position={[sx * 0.035, 0.23, 0.02]}>
              <coneGeometry args={[0.022, 0.05, 6]} />
              <meshStandardMaterial color="#F2B26B" />
            </mesh>
          ))}
        </group>
      );
    case "candle":
      return (
        <group>
          <mesh position={[0, 0.05, 0]}>
            <cylinderGeometry args={[0.05, 0.05, 0.1, 12]} />
            <meshStandardMaterial color="#F6E6CF" />
          </mesh>
          <mesh position={[0, 0.13, 0]}>
            <sphereGeometry args={[0.022, 8, 6]} />
            <meshBasicMaterial color="#FFB43C" toneMapped={false} />
          </mesh>
        </group>
      );
    default:
      return null;
  }
}

/* --- 창밖: 시간대 · 풍등 · 날씨 ------------------------------------------------------ */

const WINDOWS_X = [-17, -9.5, 9.5, 17];
const WALL_Z = -ROWS / 2 + 2;

function Lanterns({ wishes }: { wishes: string[] }) {
  const group = useRef<THREE.Group>(null);
  const list = wishes.slice(0, 12);
  useFrame(({ clock }) => {
    const g = group.current;
    if (!g) return;
    g.children.forEach((c, i) => {
      const t = clock.elapsedTime * 0.12 + i * 0.37;
      c.position.y = 1.15 + ((t % 1) * 1.8);
      c.position.x = c.userData.x + Math.sin(t * 6) * 0.15;
      const m = c.children[0] as THREE.Mesh | undefined;
      if (m) (m.material as THREE.MeshBasicMaterial).opacity = Math.min(1, Math.sin((t % 1) * Math.PI) * 1.6);
    });
  });
  return (
    <group ref={group}>
      {list.map((w, i) => {
        const x = WINDOWS_X[i % 4] + (((i * 37) % 7) - 3) * 0.6;
        return (
          <group key={`${w}-${i}`} position={[x, 1.5, WALL_Z + 0.06]} userData={{ x }}>
            <mesh>
              <cylinderGeometry args={[0.1, 0.075, 0.2, 8]} />
              <meshBasicMaterial color="#FFB45E" transparent toneMapped={false} />
            </mesh>
          </group>
        );
      })}
    </group>
  );
}

function Weather({ kind, mobile }: { kind: "rain" | "snow"; mobile: boolean }) {
  const ref = useRef<THREE.Points>(null);
  const count = mobile ? 160 : 360;
  const positions = useMemo(() => {
    const a = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      a[i * 3] = WINDOWS_X[i % 4] + (Math.random() - 0.5) * 5.2;
      a[i * 3 + 1] = 1.05 + Math.random() * 2;
      a[i * 3 + 2] = WALL_Z + 0.04;
    }
    return a;
  }, [count]);
  useFrame((_, d) => {
    const p = ref.current;
    if (!p) return;
    const arr = p.geometry.attributes.position.array as Float32Array;
    const speed = kind === "rain" ? 4.5 : 0.45;
    for (let i = 0; i < count; i++) {
      arr[i * 3 + 1] -= speed * Math.min(0.05, d);
      if (kind === "snow") arr[i * 3] += Math.sin(performance.now() / 700 + i) * 0.002;
      if (arr[i * 3 + 1] < 1.05) arr[i * 3 + 1] = 3.05;
    }
    p.geometry.attributes.position.needsUpdate = true;
  });
  return (
    <points ref={ref}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <pointsMaterial
        color={kind === "rain" ? "#BFD8F2" : "#FFFFFF"}
        size={kind === "rain" ? 0.035 : 0.06}
        transparent
        opacity={0.85}
        toneMapped={false}
      />
    </points>
  );
}
