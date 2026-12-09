/**
 * 배경음악 합성기 (저작권 걱정 없는 자체 생성 음원).
 * 96 BPM, Fmaj7 → Em7 → Dm7 → Cmaj7 진행. 패드 + 베이스 + 아르페지오 + 가벼운 킥/하이햇.
 */
import { writeFileSync } from "node:fs";

const SR = 44100;
const midi = (n: number) => 440 * Math.pow(2, (n - 69) / 12);
const CHORDS = [
  [53, 57, 60, 64], // Fmaj7
  [52, 55, 59, 62], // Em7
  [50, 53, 57, 60], // Dm7
  [48, 52, 55, 59], // Cmaj7
];

export function synthMusic(seconds: number, outPath: string, bpm = 96) {
  const n = Math.ceil(seconds * SR);
  const L = new Float32Array(n);
  const R = new Float32Array(n);
  const beat = 60 / bpm;
  const bar = beat * 4;
  let seed = 7;
  const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff) * 2 - 1;

  for (let i = 0; i < n; i++) {
    const t = i / SR;
    const barIdx = Math.floor(t / bar);
    const tb = t - barIdx * bar; // 마디 안 시간
    const chord = CHORDS[barIdx % CHORDS.length];
    const intro = barIdx < 2; // 처음 두 마디는 패드만

    // 패드: 마디마다 부드럽게 들어오고 빠짐
    const envPad = Math.min(1, tb / 0.6) * Math.min(1, (bar - tb) / 0.5 + 0.35);
    let pad = 0;
    for (const m of chord) {
      const f = midi(m);
      pad += Math.sin(2 * Math.PI * f * t) + 0.6 * Math.sin(2 * Math.PI * f * 1.0025 * t);
    }
    pad *= 0.022 * envPad;

    let bass = 0, arp = 0, kick = 0, hat = 0, arpPan = 0;
    if (!intro) {
      // 베이스: 1, 3박
      const tBeat = tb % (beat * 2);
      const fb = midi(chord[0] - 12);
      bass = Math.sin(2 * Math.PI * fb * t) * 0.16 * Math.exp(-tBeat / 0.9) * Math.min(1, tBeat / 0.01);

      // 아르페지오: 8분음표, 코드 구성음 한 옥타브 위
      const e = beat / 2;
      const step = Math.floor(tb / e);
      const te = tb - step * e;
      const note = chord[[0, 1, 2, 3, 2, 1, 2, 3][step % 8]] + 12;
      const fa = midi(note);
      const ph = 2 * Math.PI * fa * t;
      arp = (Math.sin(ph) + Math.sin(3 * ph) / 9) * 0.055 * Math.exp(-te / 0.28) * Math.min(1, te / 0.004);
      arpPan = step % 2 ? 0.35 : -0.35;

      // 킥: 1, 3박 / 하이햇: 엇박
      const tk = tb % (beat * 2);
      if (tk < 0.25) {
        const fk = 45 + 75 * Math.exp(-tk / 0.03);
        kick = Math.sin(2 * Math.PI * fk * tk) * 0.28 * Math.exp(-tk / 0.12);
      }
      const th = (tb + beat / 2) % beat;
      if (th < 0.05) hat = rnd() * 0.018 * Math.exp(-th / 0.012);
    }

    const mono = pad + bass + kick;
    L[i] = mono + arp * (1 - arpPan) + hat * 0.8;
    R[i] = mono + arp * (1 + arpPan) + hat * 1.2;
  }

  // 간단한 리미터 + 페이드아웃
  const fadeOut = Math.min(4, seconds / 4) * SR;
  const buf = Buffer.alloc(44 + n * 4);
  buf.write("RIFF", 0); buf.writeUInt32LE(36 + n * 4, 4); buf.write("WAVE", 8);
  buf.write("fmt ", 12); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(2, 22);
  buf.writeUInt32LE(SR, 24); buf.writeUInt32LE(SR * 4, 28); buf.writeUInt16LE(4, 32); buf.writeUInt16LE(16, 34);
  buf.write("data", 36); buf.writeUInt32LE(n * 4, 40);
  for (let i = 0; i < n; i++) {
    const g = Math.min(1, i / (1.5 * SR)) * Math.min(1, (n - i) / fadeOut);
    buf.writeInt16LE(Math.round(Math.tanh(L[i] * 1.2) * g * 26000), 44 + i * 4);
    buf.writeInt16LE(Math.round(Math.tanh(R[i] * 1.2) * g * 26000), 46 + i * 4);
  }
  writeFileSync(outPath, buf);
}
