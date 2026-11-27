"use client";

/* 백색소음 · 로파이: 외부 음원 없이 Web Audio API 로 직접 합성 */

export type SoundKind = "rain" | "fire" | "lofi";

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let stopCurrent: (() => void) | null = null;
let noiseBuf: AudioBuffer | null = null;

function audio() {
  if (!ctx) {
    const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    ctx = new Ctor();
    master = ctx.createGain();
    master.gain.value = 0.5;
    master.connect(ctx.destination);
  }
  return { ctx, master: master! };
}

function noise(ac: AudioContext) {
  if (noiseBuf) return noiseBuf;
  const len = ac.sampleRate * 2;
  noiseBuf = ac.createBuffer(1, len, ac.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  return noiseBuf;
}

function loopNoise(ac: AudioContext) {
  const src = ac.createBufferSource();
  src.buffer = noise(ac);
  src.loop = true;
  return src;
}

/** 짧은 노이즈 버스트 (빗방울·장작 튀는 소리·하이햇) */
function burst(ac: AudioContext, out: AudioNode, when: number, dur: number, freq: number, gain: number, type: BiquadFilterType = "highpass") {
  const src = ac.createBufferSource();
  src.buffer = noise(ac);
  const f = ac.createBiquadFilter();
  f.type = type;
  f.frequency.value = freq;
  const g = ac.createGain();
  g.gain.setValueAtTime(gain, when);
  g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
  src.connect(f).connect(g).connect(out);
  src.start(when, Math.random() * 1.5, dur + 0.05);
}

function startRain(ac: AudioContext, out: AudioNode) {
  const src = loopNoise(ac);
  const lp = ac.createBiquadFilter();
  lp.type = "lowpass";
  lp.frequency.value = 1400;
  const hp = ac.createBiquadFilter();
  hp.type = "highpass";
  hp.frequency.value = 300;
  const g = ac.createGain();
  g.gain.value = 0.35;
  src.connect(hp).connect(lp).connect(g).connect(out);
  src.start();
  const timer = window.setInterval(() => {
    const t = ac.currentTime;
    for (let i = 0; i < 6; i++) {
      burst(ac, out, t + Math.random() * 0.25, 0.03 + Math.random() * 0.03, 2500 + Math.random() * 3000, 0.08 + Math.random() * 0.1);
    }
  }, 250);
  return () => {
    window.clearInterval(timer);
    src.stop();
  };
}

function startFire(ac: AudioContext, out: AudioNode) {
  // 브라운 노이즈 느낌: 강한 로우패스
  const src = loopNoise(ac);
  const lp = ac.createBiquadFilter();
  lp.type = "lowpass";
  lp.frequency.value = 320;
  const g = ac.createGain();
  g.gain.value = 0.9;
  const lfo = ac.createOscillator();
  lfo.frequency.value = 0.35;
  const lfoGain = ac.createGain();
  lfoGain.gain.value = 0.25;
  lfo.connect(lfoGain).connect(g.gain);
  src.connect(lp).connect(g).connect(out);
  src.start();
  lfo.start();
  const timer = window.setInterval(() => {
    const t = ac.currentTime;
    const n = Math.random() < 0.5 ? 1 : 3;
    for (let i = 0; i < n; i++) {
      burst(ac, out, t + Math.random() * 0.3, 0.01 + Math.random() * 0.025, 1500 + Math.random() * 2500, 0.15 + Math.random() * 0.35);
    }
  }, 280);
  return () => {
    window.clearInterval(timer);
    src.stop();
    lfo.stop();
  };
}

/* 로파이: Fmaj7 – Em7 – Dm7 – Cmaj7, 72bpm, 킥/햇 + 바이닐 노이즈 */
const CHORDS = [
  [53, 57, 60, 64],
  [52, 55, 59, 62],
  [50, 53, 57, 60],
  [48, 52, 55, 59],
];
const midi = (n: number) => 440 * Math.pow(2, (n - 69) / 12);

function startLofi(ac: AudioContext, out: AudioNode) {
  const bus = ac.createGain();
  bus.gain.value = 0.8;
  const warm = ac.createBiquadFilter();
  warm.type = "lowpass";
  warm.frequency.value = 1800;
  bus.connect(warm).connect(out);

  // 바이닐 지글거림
  const vinyl = loopNoise(ac);
  const vf = ac.createBiquadFilter();
  vf.type = "bandpass";
  vf.frequency.value = 3000;
  const vg = ac.createGain();
  vg.gain.value = 0.025;
  vinyl.connect(vf).connect(vg).connect(out);
  vinyl.start();

  const beat = 60 / 72;
  let nextBar = ac.currentTime + 0.1;
  let bar = 0;

  const scheduleBar = (t0: number, chord: number[]) => {
    // 패드 화음
    chord.forEach((n, i) => {
      const o = ac.createOscillator();
      o.type = i === 0 ? "sine" : "triangle";
      o.frequency.value = midi(n);
      o.detune.value = (Math.random() - 0.5) * 12;
      const g = ac.createGain();
      g.gain.setValueAtTime(0, t0);
      g.gain.linearRampToValueAtTime(0.06, t0 + 0.08);
      g.gain.setValueAtTime(0.06, t0 + beat * 3.6);
      g.gain.linearRampToValueAtTime(0, t0 + beat * 4);
      o.connect(g).connect(bus);
      o.start(t0);
      o.stop(t0 + beat * 4 + 0.05);
    });
    // 베이스
    const b = ac.createOscillator();
    b.type = "sine";
    b.frequency.value = midi(chord[0] - 12);
    const bg = ac.createGain();
    bg.gain.setValueAtTime(0.18, t0);
    bg.gain.exponentialRampToValueAtTime(0.001, t0 + beat * 1.8);
    b.connect(bg).connect(bus);
    b.start(t0);
    b.stop(t0 + beat * 2);
    // 멜로디 몇 음
    for (let k = 0; k < 2; k++) {
      if (Math.random() < 0.35) continue;
      const m = ac.createOscillator();
      m.type = "sine";
      m.frequency.value = midi(chord[1 + Math.floor(Math.random() * 3)] + 12);
      const mg = ac.createGain();
      const mt = t0 + beat * (1 + k * 1.5);
      mg.gain.setValueAtTime(0, mt);
      mg.gain.linearRampToValueAtTime(0.04, mt + 0.02);
      mg.gain.exponentialRampToValueAtTime(0.001, mt + beat * 1.2);
      m.connect(mg).connect(bus);
      m.start(mt);
      m.stop(mt + beat * 1.3);
    }
    // 드럼
    for (let s = 0; s < 4; s++) {
      const bt = t0 + s * beat;
      if (s === 0 || s === 2) {
        const k = ac.createOscillator();
        k.type = "sine";
        k.frequency.setValueAtTime(110, bt);
        k.frequency.exponentialRampToValueAtTime(40, bt + 0.15);
        const kg = ac.createGain();
        kg.gain.setValueAtTime(0.35, bt);
        kg.gain.exponentialRampToValueAtTime(0.001, bt + 0.25);
        k.connect(kg).connect(bus);
        k.start(bt);
        k.stop(bt + 0.3);
      } else {
        burst(ac, bus, bt, 0.12, 1800, 0.12, "bandpass"); // 스네어(브러시)
      }
      burst(ac, bus, bt + beat / 2 + 0.03, 0.04, 7000, 0.05); // 햇 (살짝 늦게 = 스윙)
    }
  };

  const timer = window.setInterval(() => {
    while (nextBar < ac.currentTime + 0.5) {
      scheduleBar(nextBar, CHORDS[bar % CHORDS.length]);
      nextBar += beat * 4;
      bar++;
    }
  }, 100);

  return () => {
    window.clearInterval(timer);
    vinyl.stop();
    bus.disconnect();
  };
}

export function playSound(kind: SoundKind | "off", volume: number) {
  stopCurrent?.();
  stopCurrent = null;
  if (kind === "off") return;
  const { ctx: ac, master: m } = audio();
  void ac.resume();
  m.gain.value = volume;
  const out = ac.createGain();
  out.gain.value = 1;
  out.connect(m);
  const stop = kind === "rain" ? startRain(ac, out) : kind === "fire" ? startFire(ac, out) : startLofi(ac, out);
  stopCurrent = () => {
    stop();
    out.gain.setTargetAtTime(0, ac.currentTime, 0.05);
    window.setTimeout(() => out.disconnect(), 300);
  };
}

export function setVolume(volume: number) {
  if (master) master.gain.value = volume;
}
