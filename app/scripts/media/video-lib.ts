/** 영상 렌더링 공용: 프레임 → 클립, 크로스페이드 연결, 음악 합치기, SRT */
import { execFileSync } from "node:child_process";
import { existsSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

import { synthMusic } from "./music";

export function ff(args: string[]) {
  execFileSync("ffmpeg", ["-y", "-hide_banner", "-loglevel", "error", ...args], { stdio: "inherit" });
}

export function probeDuration(file: string) {
  return Number(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", file]).toString().trim());
}

/** 자막 길이에 맞춘 표시 시간 (한국어 약 9~10자/초 + 여유) */
export function readTime(text: string) {
  return Math.max(2.8, Math.min(7.5, 1.3 + text.replace(/\s/g, "").length * 0.095));
}

/** 이미지 + 표시 시간 목록 → 30fps mp4 */
export function stillsToClip(items: { png: string; dur: number }[], out: string, listPath: string) {
  const lines: string[] = [];
  for (const it of items) lines.push(`file '${it.png.replace(/'/g, "'\\''")}'`, `duration ${it.dur.toFixed(3)}`);
  lines.push(`file '${items[items.length - 1].png.replace(/'/g, "'\\''")}'`);
  writeFileSync(listPath, lines.join("\n"));
  // 마지막 항목 반복은 concat 규칙상 필요하지만 기본 5초가 붙으므로 전체 길이로 자른다
  const total = items.reduce((a, b) => a + b.dur, 0);
  ff(["-f", "concat", "-safe", "0", "-i", listPath, "-vf", "fps=30,format=yuv420p", "-t", total.toFixed(3), "-c:v", "libx264", "-crf", "18", "-preset", "medium", out]);
}

/** 여러 클립을 크로스페이드로 연결. 각 클립의 시작 시각(초)을 반환 */
export function xfadeConcat(clips: string[], out: string, fade = 0.5) {
  const durs = clips.map(probeDuration);
  const starts: number[] = [];
  let acc = 0;
  for (let i = 0; i < clips.length; i++) {
    starts.push(i === 0 ? 0 : acc - fade);
    acc = (i === 0 ? durs[0] : acc - fade + durs[i]);
  }
  if (clips.length === 1) {
    ff(["-i", clips[0], "-c", "copy", out]);
    return { starts, total: durs[0] };
  }
  const inputs = clips.flatMap((c) => ["-i", c]);
  const parts: string[] = [];
  let prev = "[0:v]";
  for (let i = 1; i < clips.length; i++) {
    const label = i === clips.length - 1 ? "[v]" : `[x${i}]`;
    parts.push(`${prev}[${i}:v]xfade=transition=fade:duration=${fade}:offset=${starts[i].toFixed(3)}${label}`);
    prev = label;
  }
  ff([...inputs, "-filter_complex", parts.join(";"), "-map", "[v]", "-c:v", "libx264", "-crf", "18", "-pix_fmt", "yuv420p", out]);
  return { starts, total: acc };
}

export function addMusic(video: string, wav: string, out: string, volume = 0.85) {
  ff(["-i", video, "-i", wav, "-filter_complex", `[1:a]volume=${volume}[a]`, "-map", "0:v", "-map", "[a]", "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-shortest", "-movflags", "+faststart", out]);
}

const ts = (s: number) => {
  const ms = Math.round(s * 1000);
  const h = Math.floor(ms / 3600000), m = Math.floor((ms % 3600000) / 60000), sec = Math.floor((ms % 60000) / 1000), r = ms % 1000;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")},${String(r).padStart(3, "0")}`;
};
export function writeSrt(cues: { start: number; end: number; text: string }[], out: string) {
  writeFileSync(out, cues.map((c, i) => `${i + 1}\n${ts(c.start)} --> ${ts(c.end)}\n${c.text}\n`).join("\n"));
}

/**
 * 배경음악 준비: media/music/bgm.mp3 (또는 .wav/.m4a) 가 있으면 그 곡을 길이에 맞춰 반복·자르고 페이드,
 * 없으면 자체 합성 음원을 쓴다. 반환값은 사용한 음원 설명.
 */
export function prepareMusic(total: number, out: string, bpm = 96) {
  const dir = resolve(__dirname, "../../../media/music");
  const file = ["bgm.mp3", "bgm.wav", "bgm.m4a"].map((f) => `${dir}/${f}`).find((f) => existsSync(f));
  if (!file) {
    synthMusic(total + 1, out, bpm);
    return "자체 합성 음원";
  }
  const fadeOut = Math.max(0, total - 3);
  ff(["-stream_loop", "-1", "-i", file, "-t", (total + 0.5).toFixed(2), "-af", `afade=t=in:d=1.5,afade=t=out:st=${fadeOut.toFixed(2)}:d=3,loudnorm=I=-20:TP=-2:LRA=11`, "-ar", "44100", "-ac", "2", out]);
  return `media/music/${file.split("/").pop()}`;
}
