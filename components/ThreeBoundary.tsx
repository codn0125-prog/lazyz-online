"use client";

/* 3D 화면이 깨져도 페이지 전체가 멈추지 않게, 2D 맵으로 바꿔 보여 줘요. */

import { Component, type ReactNode } from "react";

interface Props {
  fallback: ReactNode;
  onFail?: (err: unknown) => void;
  children: ReactNode;
}

export class ThreeBoundary extends Component<Props, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(err: unknown) {
    this.props.onFail?.(err);
  }

  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

/** 이 기기에서 3D(WebGL)를 쓸 수 있는지 */
export function webglAvailable() {
  if (typeof window === "undefined") return true;
  try {
    const c = document.createElement("canvas");
    return !!(c.getContext("webgl2") || c.getContext("webgl"));
  } catch {
    return false;
  }
}

/** 메모리가 작은 기기 (2GB 이하) */
export function lowEndDevice() {
  if (typeof navigator === "undefined") return false;
  const mem = (navigator as Navigator & { deviceMemory?: number }).deviceMemory;
  return typeof mem === "number" && mem <= 2;
}
