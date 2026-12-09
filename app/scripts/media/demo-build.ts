/**
 * 데모 영상 편집: demo-record.ts 의 녹화본 + 장면 정보 → media/out/demo.mp4 (+ demo.srt)
 *   npx tsx scripts/media/demo-build.ts
 */
import { chromium } from "playwright-core";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

import { PROGRAM_ID } from "../../lib/escrow";
import { addMusic, ff, prepareMusic, stillsToClip, writeSrt, xfadeConcat } from "./video-lib";

const MEDIA = resolve(__dirname, "../../../media");
const WORK = `${MEDIA}/work/demo`;
const OUT = `${MEDIA}/out`;
const rec = JSON.parse(readFileSync(`${WORK}/scenes.json`, "utf8")) as {
  scenes: { id: string; role: string; start: number; end: number }[];
  files: Record<string, string>;
  signatures: { role: string; sig: string }[];
};

const INFO: Record<string, { step: number; role: string; title: string; cap: string }> = {
  "client-signup": { step: 1, role: "원청", title: "가입", cap: "지갑을 연결하고 회사 이름만 넣으면 끝." },
  "client-create": { step: 2, role: "원청", title: "운임 맡기기", cap: "중간업체를 고르고 500 USDC를 금고에 넣어요. 도착 확인용 QR이 바로 나옵니다." },
  "client-locked": { step: 2, role: "원청", title: "지금 돈은 금고에", cap: "원청도, 중간업체도 이 돈을 꺼낼 수 없어요." },
  "broker-assign": { step: 3, role: "중간업체", title: "기사님 배정", cap: "기사님을 고르고, 번호판(지입)처럼 끼는 곳도 함께 적어요. 수수료는 모두 합쳐 최대 10%." },
  "driver-settle": { step: 4, role: "기사님", title: "도착 → QR → 입금", cap: "도착해서 QR을 열고 버튼 한 번. 450 USDC가 바로 들어옵니다." },
  "client-result": { step: 5, role: "원청", title: "정산 끝", cap: "금고에서 기사님 450, 중간업체 35, 번호판 15. 한 번에 나뉘어 들어갔어요." },
};
const TX_LABELS = ["원청 가입", "금고 예치", "배차 확정", "도착 정산"];

(async () => {
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  await page.goto(pathToFileURL(`${MEDIA}/demo/frame.html`).href, { waitUntil: "networkidle" });
  await page.evaluate(() => document.fonts.ready);
  const shot = async (png: string) => {
    await page.waitForTimeout(150);
    await page.locator("#stage").screenshot({ path: png });
  };

  const MAX_SCENE: Record<string, number> = { "client-signup": 13, "client-create": 13, "broker-assign": 24, "driver-settle": 15 };
  const clips: string[] = [];
  const cues: { text: string; dur: number }[] = [];

  // 표지
  await page.evaluate(`card(${JSON.stringify(`<span class="sticker">데모</span><h1>부산항<br>운임 에스크로</h1><p class="sub">원청 · 중간업체 · 기사님, 1분 만에 정산까지</p><p class="sub" style="font-size:32px; font-weight:600; margin-top:28px;">USDC = 달러와 1:1인 디지털 화폐 (지금은 테스트용)</p>`)})`);
  await shot(`${WORK}/intro.png`);
  stillsToClip([{ png: `${WORK}/intro.png`, dur: 4 }], `${WORK}/c-intro.mp4`, `${WORK}/c-intro.txt`);
  clips.push(`${WORK}/c-intro.mp4`);
  cues.push({ text: "부산항 운임 에스크로 데모", dur: 3.6 });

  // 장면
  for (const s of rec.scenes) {
    const info = INFO[s.id];
    await page.evaluate(`scene(${JSON.stringify(info)})`);
    const bg = `${WORK}/bg-${s.id}.png`;
    await shot(bg);
    const start = Math.max(0, s.start - 0.2);
    const raw = s.end - start;
    // 네트워크 대기 등으로 길어진 장면은 빨리 감기 (최대 길이 MAX_SCENE)
    const dur = Math.min(raw, MAX_SCENE[s.id] ?? raw);
    const speed = raw / dur;
    const out = `${WORK}/c-${s.id}.mp4`;
    ff([
      "-loop", "1", "-i", bg,
      "-ss", start.toFixed(2), "-t", raw.toFixed(2), "-i", rec.files[s.role],
      "-filter_complex", `[1:v]crop=390:844:0:0,scale=446:964:flags=lanczos,setpts=(PTS-STARTPTS)/${speed.toFixed(4)},fps=30[p];[0:v][p]overlay=240:58:shortest=1,format=yuv420p`,
      "-t", dur.toFixed(2), "-r", "30", "-c:v", "libx264", "-crf", "18", out,
    ]);
    clips.push(out);
    cues.push({ text: `${info.title} · ${info.cap}`, dur });
    console.log(`✓ ${s.id} ${dur.toFixed(1)}s`);
  }

  // 마무리: 실제 트랜잭션
  const txRows = rec.signatures
    .slice(0, 4)
    .map((t, i) => `<div class="tx"><b>${TX_LABELS[i] ?? t.role}</b><code>${t.sig.slice(0, 22)}…${t.sig.slice(-6)}</code></div>`)
    .join("");
  await page.evaluate(
    `card(${JSON.stringify(`<span class="sticker">방금 본 건 모두 실제 블록체인 거래</span><h1 style="font-size:84px;">운임은 금고에,<br>정산은 도착 QR로</h1><div id="txs">${txRows}<div class="tx"><b>프로그램</b><code>${PROGRAM_ID.toBase58()}</code></div></div>`)})`,
  );
  await shot(`${WORK}/outro.png`);
  stillsToClip([{ png: `${WORK}/outro.png`, dur: 6 }], `${WORK}/c-outro.mp4`, `${WORK}/c-outro.txt`);
  clips.push(`${WORK}/c-outro.mp4`);
  cues.push({ text: "방금 본 건 모두 실제 블록체인(Solana 테스트 네트워크) 거래입니다.", dur: 6 });
  await browser.close();

  const { starts, total } = xfadeConcat(clips, `${WORK}/demo-silent.mp4`, 0.4);
  console.log("배경음악:", prepareMusic(total, `${WORK}/music.wav`, 100));
  addMusic(`${WORK}/demo-silent.mp4`, `${WORK}/music.wav`, `${OUT}/demo.mp4`, 0.7);
  writeSrt(cues.map((c, i) => ({ text: c.text, start: starts[i], end: starts[i] + c.dur - (i < cues.length - 1 ? 0.4 : 0) })), `${OUT}/demo.srt`);
  console.log(`\n완료: media/out/demo.mp4 (${total.toFixed(1)}초)`);
  console.log("트랜잭션:\n" + rec.signatures.map((t, i) => `  ${TX_LABELS[i] ?? t.role}: https://solscan.io/tx/${t.sig}?cluster=devnet`).join("\n"));
})();
