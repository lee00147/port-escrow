/**
 * 피치 필름용 음악·효과음 합성 (96 BPM, 한 마디 2.5초).
 * 0–20s: 어두운 드론 + 심장박동 + 상승음 / 20s: 전환 타격 / 이후: 밝은 진행 + 비트, 장면별 효과음.
 */
import { writeFileSync } from "node:fs";

const SR = 44100;
const midi = (n: number) => 440 * Math.pow(2, (n - 69) / 12);

export type Sfx = { t: number; kind: "boom" | "click" | "blip" | "thud" | "beep" | "chime" | "whoosh" | "stamp" | "ding" };

export function synthFilm(seconds: number, sfx: Sfx[], outPath: string, opts: { turn: number; arpFrom: number; kickFrom: number; hatFrom: number; dropAt: number }) {
  const n = Math.ceil(seconds * SR);
  const L = new Float32Array(n), R = new Float32Array(n);
  const add = (i: number, l: number, r = l) => { if (i >= 0 && i < n) { L[i] += l; R[i] += r; } };
  let seed = 11;
  const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff) * 2 - 1;
  const beat = 60 / 96, bar = beat * 4;
  const CH = [[53, 57, 60, 64], [52, 55, 59, 62], [50, 53, 57, 60], [48, 52, 55, 59]];

  for (let i = 0; i < n; i++) {
    const t = i / SR;
    let l = 0, r = 0;
    if (t < opts.turn) {
      // 드론: A1/E2/A2 톱니 근사 + 느린 흔들림
      const sw = Math.min(1, t / 3) * (0.8 + 0.2 * Math.sin(2 * Math.PI * 0.18 * t));
      for (const [f, a] of [[55, 0.05], [82.4, 0.035], [110, 0.03]] as const)
        for (let h = 1; h <= 5; h++) { const v = (a / h) * Math.sin(2 * Math.PI * f * h * t + h); l += v * sw; r += v * sw * (h % 2 ? 0.9 : 1.1); }
      // 심장박동 (반 마디마다 두 번)
      const hb = t % (bar / 2);
      for (const o of [0, 0.26]) { const d = hb - o; if (d >= 0 && d < 0.3) { const v = Math.sin(2 * Math.PI * (48 + 30 * Math.exp(-d / 0.04)) * d) * 0.32 * Math.exp(-d / 0.09) * Math.min(1, t / 6); l += v; r += v; } }
      // 상승음 (전환 직전 2.5초)
      const rs = t - (opts.turn - 2.6);
      if (rs > 0 && rs < 2.5) { const k = rs / 2.5; const v = (Math.sin(2 * Math.PI * (180 + 900 * k * k) * t) * 0.05 + rnd() * 0.05) * k * k; l += v; r += v; }
    } else {
      const tt = t - opts.turn;
      const barIdx = Math.floor(tt / bar), tb = tt - barIdx * bar;
      const ch = CH[barIdx % 4];
      const fadeEnd = t > seconds - 4 ? Math.max(0, (seconds - t) / 4) : 1;
      // 패드
      const env = Math.min(1, tb / 0.5) * Math.min(1, (bar - tb) / 0.4 + 0.4);
      let pad = 0;
      for (const m of ch) { const f = midi(m); pad += Math.sin(2 * Math.PI * f * t) + 0.55 * Math.sin(2 * Math.PI * f * 1.003 * t); }
      pad *= 0.02 * env;
      l += pad * fadeEnd; r += pad * fadeEnd;
      // 베이스
      if (t >= opts.arpFrom && t < opts.dropAt) { const d = tb % (beat * 2); const v = Math.sin(2 * Math.PI * midi(ch[0] - 12) * t) * 0.15 * Math.exp(-d / 0.8) * Math.min(1, d / 0.01); l += v; r += v; }
      // 아르페지오 16분음표
      if (t >= opts.arpFrom) {
        const e = beat / 4, st = Math.floor(tb / e), te = tb - st * e;
        const note = ch[[0, 1, 2, 3, 2, 3, 1, 2][st % 8]] + 12 + (st % 16 >= 8 ? 12 : 0);
        const ph = 2 * Math.PI * midi(note) * t;
        const v = (Math.sin(ph) + Math.sin(3 * ph) / 9) * 0.045 * Math.exp(-te / 0.12) * Math.min(1, te / 0.003) * fadeEnd;
        const pan = st % 2 ? 0.4 : -0.4;
        l += v * (1 - pan); r += v * (1 + pan);
      }
      // 킥 / 하이햇
      if (t >= opts.kickFrom && t < opts.dropAt) { const d = tb % beat; if (d < 0.25) { const v = Math.sin(2 * Math.PI * (44 + 80 * Math.exp(-d / 0.03)) * d) * 0.34 * Math.exp(-d / 0.13); l += v; r += v; } }
      if (t >= opts.hatFrom && t < opts.dropAt) { const d = (tb + beat / 2) % beat; if (d < 0.05) { const v = rnd() * 0.022 * Math.exp(-d / 0.012); l += v * 0.8; r += v * 1.2; } }
    }
    L[i] += l; R[i] += r;
  }

  // 효과음
  for (const s of sfx) {
    const i0 = Math.floor(s.t * SR);
    const len = Math.floor(SR * 1.6);
    let lp = 0;
    for (let k = 0; k < len; k++) {
      const d = k / SR;
      let v = 0;
      switch (s.kind) {
        case "boom": v = Math.sin(2 * Math.PI * (38 + 90 * Math.exp(-d / 0.05)) * d) * 0.55 * Math.exp(-d / 0.45) + rnd() * 0.18 * Math.exp(-d / 0.08); break;
        case "thud": v = Math.sin(2 * Math.PI * (55 + 60 * Math.exp(-d / 0.03)) * d) * 0.45 * Math.exp(-d / 0.16); break;
        case "stamp": v = Math.sin(2 * Math.PI * (70 + 50 * Math.exp(-d / 0.02)) * d) * 0.4 * Math.exp(-d / 0.1) + rnd() * 0.12 * Math.exp(-d / 0.02); break;
        case "click": v = (rnd() * 0.25 + Math.sin(2 * Math.PI * 2400 * d) * 0.2) * Math.exp(-d / 0.012) + Math.sin(2 * Math.PI * 900 * d) * 0.12 * Math.exp(-(d - 0.06) * (d - 0.06) / 0.0002); break;
        case "blip": v = Math.sin(2 * Math.PI * (880 + 600 * Math.min(1, d / 0.08)) * d) * 0.12 * Math.exp(-d / 0.12); break;
        case "beep": v = (d < 0.09 || (d > 0.14 && d < 0.23) ? Math.sin(2 * Math.PI * (d < 0.1 ? 1320 : 1760) * d) * 0.1 : 0); break;
        case "chime": for (const [f, a] of [[1046.5, 0.1], [1318.5, 0.08], [1568, 0.06]]) v += Math.sin(2 * Math.PI * f * d) * a * Math.exp(-d / 0.6); break;
        case "ding": for (const [f, a] of [[1568, 0.12], [2093, 0.06]]) v += Math.sin(2 * Math.PI * f * d) * a * Math.exp(-d / 0.5); break;
        case "whoosh": { lp += (0.02 + 0.25 * Math.sin(Math.PI * Math.min(1, d / 0.7))) * (rnd() - lp); v = lp * 0.5 * Math.sin(Math.PI * Math.min(1, d / 0.7)); break; }
      }
      add(i0 + k, v);
    }
  }

  // 출력 (리미터)
  const buf = Buffer.alloc(44 + n * 4);
  buf.write("RIFF", 0); buf.writeUInt32LE(36 + n * 4, 4); buf.write("WAVE", 8); buf.write("fmt ", 12);
  buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(2, 22); buf.writeUInt32LE(SR, 24); buf.writeUInt32LE(SR * 4, 28); buf.writeUInt16LE(4, 32); buf.writeUInt16LE(16, 34);
  buf.write("data", 36); buf.writeUInt32LE(n * 4, 40);
  for (let i = 0; i < n; i++) {
    const g = Math.min(1, i / (0.3 * SR));
    buf.writeInt16LE(Math.round(Math.tanh(L[i] * 1.15) * g * 27000), 44 + i * 4);
    buf.writeInt16LE(Math.round(Math.tanh(R[i] * 1.15) * g * 27000), 46 + i * 4);
  }
  writeFileSync(outPath, buf);
}
