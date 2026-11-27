/* 3D 장면 공용: 좌표 변환, 테마 색, 캔버스로 만든 텍스처 (외부 에셋 없음) */

import * as THREE from "three";
import type { ThemeKey } from "./types";
import { COLS, ROWS, TILE, type Rect } from "./world";

/** 월드 px → 3D (1타일 = 1유닛, 방 중심이 원점) */
export const toX = (px: number) => px / TILE - COLS / 2;
export const toZ = (py: number) => py / TILE - ROWS / 2;
/** 3D → 월드 px */
export const toPx = (x: number) => (x + COLS / 2) * TILE;
export const toPy = (z: number) => (z + ROWS / 2) * TILE;
/** 타일 Rect 의 3D 중심 */
export function rectCenter(r: Rect) {
  return { x: r.x + r.w / 2 - COLS / 2, z: r.y + r.h / 2 - ROWS / 2 };
}

export interface Theme3D {
  bg: string;
  fog: string;
  floor: string;
  floorLine: string;
  wall: string;
  trim: string;
  wood: string;
  woodDark: string;
  deskTop: string;
  panel: string;
  chair: string;
  stage: string;
  rug: string;
  sofa: string;
  leaf: string;
  pot: string;
  hemiSky: string;
  hemiGround: string;
  hemi: number;
  sun: string;
  sunI: number;
  lampColor: string;
  lampI: number;
  bulbOff: string;
  night: boolean;
}

export const THEMES_3D: Record<ThemeKey, Theme3D> = {
  forest: {
    bg: "#F3D9B5",
    fog: "#F3D9B5",
    floor: "#D9B88A",
    floorLine: "#B8925F",
    wall: "#F1E4CF",
    trim: "#A47B4F",
    wood: "#B88A57",
    woodDark: "#7D5A36",
    deskTop: "#E6CFA0",
    panel: "#C9A06B",
    chair: "#F3F2EE",
    stage: "#C79A62",
    rug: "#9DBF8E",
    sofa: "#6E9B78",
    leaf: "#5E9E5A",
    pot: "#B86A45",
    hemiSky: "#FFF1DC",
    hemiGround: "#8A6A4A",
    hemi: 1.15,
    sun: "#FFD9A0",
    sunI: 1.6,
    lampColor: "#FFC27A",
    lampI: 8,
    bulbOff: "#F4E6C8",
    night: false,
  },
  night: {
    bg: "#141833",
    fog: "#141833",
    floor: "#7A5E42",
    floorLine: "#3E2F20",
    wall: "#3A3F66",
    trim: "#4A3F6B",
    wood: "#8E6E48",
    woodDark: "#5A4430",
    deskTop: "#C9AE80",
    panel: "#8A6A46",
    chair: "#D9D6E6",
    stage: "#4A3F6B",
    rug: "#4B3F72",
    sofa: "#5B4B8A",
    leaf: "#3F7A5A",
    pot: "#7A4A3A",
    hemiSky: "#8C93D8",
    hemiGround: "#3A2C3E",
    hemi: 1.25,
    sun: "#A9B4FF",
    sunI: 0.7,
    lampColor: "#FFB45E",
    lampI: 22,
    bulbOff: "#5C5470",
    night: true,
  },
};

function canvasTex(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) {
  const cv = document.createElement("canvas");
  cv.width = w;
  cv.height = h;
  draw(cv.getContext("2d")!);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** 원목 마루 */
export function floorTexture(th: Theme3D) {
  const t = canvasTex(512, 512, (c) => {
    c.fillStyle = th.floor;
    c.fillRect(0, 0, 512, 512);
    const rows = 8;
    const h = 512 / rows;
    for (let r = 0; r < rows; r++) {
      const off = (r % 2) * 128 + (r % 3) * 40;
      for (let x = -256; x < 512; x += 256) {
        const shade = ((r * 7 + x) % 5) * 0.015;
        c.fillStyle = `rgba(0,0,0,${shade})`;
        c.fillRect(x + off, r * h, 256, h);
        c.fillStyle = th.floorLine;
        c.fillRect(x + off, r * h, 2, h);
      }
      c.fillStyle = th.floorLine;
      c.fillRect(0, r * h, 512, 2);
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(COLS / 4, ROWS / 4);
  return t;
}

export type Tod = "morning" | "day" | "sunset" | "evening" | "night";

/** "실제 시간"이면 지금 한국 시각으로 시간대를 골라요 */
export function resolveTod(t?: string): Tod {
  if (t && t !== "real") return t as Tod;
  const h = (new Date().getUTCHours() + 9) % 24;
  if (h >= 5 && h < 8) return "morning";
  if (h >= 8 && h < 16) return "day";
  if (h >= 16 && h < 18) return "sunset";
  if (h >= 18 && h < 20) return "evening";
  return "night";
}

/** 시간대별 바깥 빛 세기 */
export const TOD_LIGHT: Record<Tod, number> = { morning: 1, day: 1.08, sunset: 0.92, evening: 0.8, night: 0.7 };

const SKY: Record<Tod, [string, string, string]> = {
  morning: ["#BFE3F7", "#FFE9CF", "#FFD8B0"],
  day: ["#7CC4EE", "#BFE6FA", "#E9F6FF"],
  sunset: ["#6C7BC0", "#FF9E6E", "#FFD08A"],
  evening: ["#22285E", "#6A4C8E", "#C77A84"],
  night: ["#0B1030", "#1D2150", "#33306A"],
};

/** 창밖 풍경: 시간대별 하늘 · 먼 산 · 나무 (밤엔 별·달·먼 불빛) */
export function skyTexture(tod: Tod) {
  const dark = tod === "night" || tod === "evening";
  return canvasTex(1024, 256, (c) => {
    const g = c.createLinearGradient(0, 0, 0, 256);
    const [a, b2, d] = SKY[tod];
    g.addColorStop(0, a);
    g.addColorStop(0.6, b2);
    g.addColorStop(1, d);
    c.fillStyle = g;
    c.fillRect(0, 0, 1024, 256);
    if (tod === "night") {
      for (let i = 0; i < 90; i++) {
        c.fillStyle = `rgba(255,255,240,${0.3 + ((i * 37) % 7) / 10})`;
        c.fillRect((i * 193) % 1024, (i * 71) % 170, 2, 2);
      }
      c.fillStyle = "#FFF4C8";
      c.beginPath();
      c.arc(820, 60, 22, 0, Math.PI * 2);
      c.fill();
    } else if (tod === "sunset") {
      c.fillStyle = "rgba(255,226,150,0.95)";
      c.beginPath();
      c.arc(300, 175, 34, 0, Math.PI * 2);
      c.fill();
    } else if (tod === "day" || tod === "morning") {
      c.fillStyle = "rgba(255,255,255,0.85)";
      for (const [x, y] of [[160, 60], [520, 40], [840, 80]]) {
        c.beginPath();
        c.ellipse(x, y, 60, 16, 0, 0, Math.PI * 2);
        c.ellipse(x + 30, y - 10, 34, 14, 0, 0, Math.PI * 2);
        c.fill();
      }
    }
    c.fillStyle = dark ? "#1E2450" : tod === "sunset" ? "#7E6A8E" : "#8DBF9A";
    c.beginPath();
    c.moveTo(0, 210);
    for (let x = 0; x <= 1024; x += 64) c.lineTo(x, 175 + Math.sin(x / 90) * 22);
    c.lineTo(1024, 256);
    c.lineTo(0, 256);
    c.fill();
    c.fillStyle = dark ? "#141838" : tod === "sunset" ? "#4E3F5E" : "#4E8A5A";
    for (let x = 10; x < 1024; x += 46) {
      const hh = 40 + ((x * 13) % 30);
      c.beginPath();
      c.moveTo(x, 256);
      c.lineTo(x + 18, 256 - hh);
      c.lineTo(x + 36, 256);
      c.fill();
    }
    if (dark) {
      for (let i = 0; i < 26; i++) {
        c.fillStyle = "rgba(255,210,120,0.85)";
        c.fillRect((i * 151) % 1000, 222 + ((i * 17) % 22), 4, 4);
      }
    }
  });
}

/** 글씨 판 (보드·단상 표지) */
export function signTexture(lines: string[], bg: string, fg: string) {
  return canvasTex(512, 256, (c) => {
    c.fillStyle = bg;
    c.fillRect(0, 0, 512, 256);
    c.fillStyle = fg;
    c.textAlign = "center";
    c.textBaseline = "middle";
    lines.forEach((l, i) => {
      c.font = `${i === 0 ? 800 : 600} ${i === 0 ? 54 : 34}px "Pretendard", "Apple SD Gothic Neo", sans-serif`;
      c.fillText(l, 256, 256 / (lines.length + 1) * (i + 1));
    });
  });
}
