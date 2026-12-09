/**
 * 피치 필름: media/film/film.html 을 프레임 단위로 렌더(30fps) → 실제 데모 녹화본 합성 → 음악·효과음 → media/out/pitch.mp4
 *   npx tsx scripts/media/film.ts            전체 렌더
 *   npx tsx scripts/media/film.ts 3 18 44    해당 시각(초)의 스틸만 media/work/film/still-*.png 로
 */
import { chromium } from "playwright-core";
import { mkdirSync, readFileSync, rmSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

import { synthFilm, type Sfx } from "./film-music";
import { prepareMusic, ff, writeSrt } from "./video-lib";

const MEDIA = resolve(__dirname, "../../../media");
const WORK = `${MEDIA}/work/film`;
const FPS = 30;
const rec = JSON.parse(readFileSync(`${MEDIA}/work/demo/scenes.json`, "utf8")) as {
  scenes: { id: string; role: string; start: number; end: number }[];
  files: Record<string, string>;
  signatures: { role: string; sig: string }[];
};

// 장면 효과음 (film.html 의 타이밍과 맞춤)
const S5 = 25;
const SFX: Sfx[] = [
  { t: 7.5, kind: "boom" }, { t: 8.75, kind: "boom" }, { t: 10.0, kind: "boom" }, { t: 11.25, kind: "thud" },
  { t: 15.5, kind: "whoosh" }, { t: 17.2, kind: "stamp" }, { t: 17.6, kind: "thud" },
  { t: 20.0, kind: "boom" }, { t: 22.2, kind: "chime" },
  { t: S5 + 1.0, kind: "whoosh" }, { t: S5 + 2.3, kind: "click" },
  { t: S5 + 6.5, kind: "blip" }, { t: S5 + 7.6, kind: "click" },
  { t: S5 + 10.2, kind: "blip" }, { t: S5 + 13.3, kind: "thud" }, { t: S5 + 13.4, kind: "stamp" },
  { t: S5 + 15.8, kind: "beep" }, { t: S5 + 17.0, kind: "chime" }, { t: S5 + 17.3, kind: "click" }, { t: S5 + 17.8, kind: "whoosh" }, { t: S5 + 18.9, kind: "ding" },
  { t: 48.1, kind: "stamp" }, { t: 48.725, kind: "stamp" }, { t: 49.35, kind: "stamp" }, { t: 49.975, kind: "stamp" }, { t: 50.3, kind: "boom" },
  { t: 58.8, kind: "ding" }, { t: 63.5, kind: "ding" }, { t: 68.8, kind: "chime" },
  { t: 70.6, kind: "ding" }, { t: 75.4, kind: "boom" },
];

// 자막 파일용 (화면에 나오는 문장)
const CUES = [
  [0.4, 7.4, "새벽 4시, 부산신항. 컨테이너를 내려놓고, 운임은 두 달 뒤에."],
  [7.5, 11.2, "운송료를 떼였다는 뉴스가 계속 나옵니다."],
  [11.25, 15, "쿠팡CLS 하청업체 한 곳에서만 380여 명, 18억 원 넘게 못 받았습니다."],
  [15, 20, "왜 이런 일이 생길까. 돈이 중간업체를 거쳐 가기 때문입니다."],
  [20, 25, "그럼, 중간을 없애자. 부산항 운임 에스크로. 운임은 금고에, 정산은 도착 QR로."],
  [25, 30, "① 원청이 운임을 금고에 넣어요. 금고 열쇠는 블록체인 프로그램만 갖고 있어요."],
  [30, 35, "② 도착 QR이 만들어져요. QR 원본은 원청 폰에만, 금고엔 QR의 '지문'만 남아요."],
  [35, 40, "③ 중간업체는 기사님과 수수료만 정해요. 수수료는 최대 10%, 금고는 열 수 없어요."],
  [40, 47.5, "④ 도착해서 QR을 찍으면, 지문이 맞는지 확인하고 한 번에 나눠서 바로 보내요."],
  [47.5, 52.5, "이런 건 안 됩니다. 규칙은 블록체인 위 프로그램이 지키고, 기록은 공개돼요."],
  [52.5, 70, "진짜로 돌아갑니다. 실제 Solana Devnet에서 녹화한 화면입니다."],
  [70, 80, "도착하는 순간, 입금. 부산항 운임 에스크로."],
] as const;

async function main() {
  const stills = process.argv.slice(2).map(Number).filter((x) => !Number.isNaN(x));
  mkdirSync(WORK, { recursive: true });
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  await page.goto(pathToFileURL(`${MEDIA}/film/film.html`).href, { waitUntil: "networkidle" });
  await page.evaluate(() => document.fonts.ready);
  await page.evaluate(`setSigs(${JSON.stringify(rec.signatures.map((s) => s.sig))})`);

  if (stills.length) {
    for (const t of stills) {
      await page.evaluate(`seek(${t})`);
      await page.screenshot({ path: `${WORK}/still-${t}.png` });
      console.log("still", t);
    }
    await browser.close();
    return;
  }

  const duration = (await page.evaluate("FILM.duration")) as number;
  rmSync(`${WORK}/frames`, { recursive: true, force: true });
  mkdirSync(`${WORK}/frames`, { recursive: true });
  const total = Math.round(duration * FPS);
  const t0 = Date.now();
  for (let f = 0; f < total; f++) {
    await page.evaluate(`seek(${(f / FPS).toFixed(4)})`);
    await page.screenshot({ path: `${WORK}/frames/f${String(f).padStart(5, "0")}.jpg`, type: "jpeg", quality: 92 });
    if (f % 300 === 0) console.log(`  프레임 ${f}/${total} (${((Date.now() - t0) / 1000).toFixed(0)}s)`);
  }
  await browser.close();
  ff(["-framerate", String(FPS), "-i", `${WORK}/frames/f%05d.jpg`, "-c:v", "libx264", "-crf", "16", "-preset", "medium", "-pix_fmt", "yuv420p", `${WORK}/base.mp4`]);

  // LIVE 장면: 폰 화면 안에 실제 녹화본 3컷 합성 (빨리 감기)
  const sc = Object.fromEntries(rec.scenes.map((s) => [s.id, s]));
  const L0 = 52.5;
  const cuts = [
    { src: rec.files.client, a: sc["client-create"].start + 2.3, b: sc["client-create"].end, from: L0 + 2.0, to: L0 + 6.5 },
    { src: rec.files.broker, a: sc["broker-assign"].start + 7.0, b: sc["broker-assign"].end, from: L0 + 6.5, to: L0 + 11.25 },
    { src: rec.files.driver, a: sc["driver-settle"].start + 1.9, b: sc["driver-settle"].end, from: L0 + 11.25, to: L0 + 17.4 },
  ];
  const inputs = ["-i", `${WORK}/base.mp4`, ...cuts.flatMap((c) => ["-i", c.src])];
  const parts: string[] = [];
  let prev = "[0:v]";
  cuts.forEach((c, i) => {
    const speed = (c.b - c.a) / (c.to - c.from);
    parts.push(`[${i + 1}:v]trim=start=${c.a.toFixed(2)}:end=${c.b.toFixed(2)},setpts=(PTS-STARTPTS)/${speed.toFixed(4)}+${c.from.toFixed(3)}/TB,crop=390:844:0:0,scale=446:964:flags=lanczos,fps=${FPS}[c${i}]`);
    parts.push(`${prev}[c${i}]overlay=240:58:enable='between(t,${c.from.toFixed(3)},${c.to.toFixed(3)})':eof_action=pass[v${i}]`);
    prev = `[v${i}]`;
  });
  ff([...inputs, "-filter_complex", parts.join(";"), "-map", prev, "-c:v", "libx264", "-crf", "16", "-pix_fmt", "yuv420p", `${WORK}/video.mp4`]);

  // 음악: media/music/bgm.* 가 있으면 그 곡 + 효과음, 없으면 장면 맞춤 합성 음악
  const wav = `${WORK}/music.wav`;
  const fx = `${WORK}/sfx.wav`;
  synthFilm(duration, SFX, fx, { turn: 20, arpFrom: 25, kickFrom: 30, hatFrom: 35, dropAt: 70 });
  const external = prepareMusic(duration, `${WORK}/bgm.wav`);
  if (external.startsWith("media/music")) {
    // 외부 곡을 쓸 때도 효과음은 살린다
    ff(["-i", `${WORK}/bgm.wav`, "-i", fx, "-filter_complex", "[0:a]volume=0.7[a];[1:a]volume=0.6[b];[a][b]amix=inputs=2:normalize=0", wav]);
  } else {
    ff(["-i", fx, "-c", "copy", wav]);
  }
  ff(["-i", `${WORK}/video.mp4`, "-i", wav, "-map", "0:v", "-map", "1:a", "-c:v", "copy", "-af", "loudnorm=I=-16:TP=-1.5:LRA=11", "-ar", "48000", "-c:a", "aac", "-b:a", "192k", "-shortest", "-movflags", "+faststart", `${MEDIA}/out/pitch.mp4`]);
  writeSrt(CUES.map(([start, end, text]) => ({ start, end, text })), `${MEDIA}/out/pitch.srt`);
  console.log(`\n완료: media/out/pitch.mp4 (${duration}초)`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
