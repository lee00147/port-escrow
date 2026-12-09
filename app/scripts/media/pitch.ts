/**
 * 피치 영상: media/pitch/slides.html 을 자막과 함께 1920×1080 으로 렌더 → 배경음악 → media/out/pitch.mp4
 *   npx tsx scripts/media/pitch.ts
 */
import { chromium } from "playwright-core";
import { mkdirSync, rmSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

import { addMusic, prepareMusic, readTime, stillsToClip, writeSrt, xfadeConcat } from "./video-lib";

const MEDIA = resolve(__dirname, "../../../media");
const WORK = `${MEDIA}/work/pitch`;
const OUT = `${MEDIA}/out`;

// 슬라이드 id → 자막 (말하듯 짧게, 전문용어 없이)
const CAPTIONS: [string, string[]][] = [
  ["news", ["", "부산항 컨테이너를 나르는 기사님들 이야기입니다.", "운임이 기사님에게 닿기 전에 자꾸 줄어듭니다."]],
  ["scale", ["부산 컨테이너 업체 30여 곳이 운임 규칙을 어겼다는 주장이 나왔습니다.", "신고는 1,200건이 넘었지만, 과태료 처분은 0건이었습니다."]],
  ["why", ["부산항 컨테이너도 원청과 기사님 사이에 중간 업체가 여러 겹 낍니다.", "중간에서 떼거나 사라져도, 기사님은 알 수가 없습니다."]],
  ["idea", ["그래서 운임이 중간을 거치지 않게 만들었습니다."]],
  ["how", ["원청은 운임을 먼저 금고에 넣고,", "중간업체는 기사님만 배정하고,", "기사님은 도착해서 QR만 찍으면 됩니다."]],
  ["flow", ["운임 500에 배차 5%, 번호판 3%, 일감 소개 2%라면", "기사님 450, 나머지 세 곳은 25·15·10. 한 번에 나뉘어 바로 들어갑니다."]],
  ["safe", ["중간이 몇 곳이 끼든, 누가 얼마를 받는지 배정할 때 모두 공개됩니다.", "모두 합쳐 10%를 넘을 수 없고, 나중에 더 뗄 수도 없습니다. 이 규칙은 블록체인 위 프로그램이 지킵니다."]],
  ["app", ["원청은 돈이 어디 있는지 보고, 중간업체는 기사님을 고르고,", "기사님은 QR 하나로 받습니다."]],
  ["end", ["일한 만큼, 도착하면 바로 받는 현장을 만들겠습니다."]],
];

(async () => {
  rmSync(WORK, { recursive: true, force: true });
  mkdirSync(WORK, { recursive: true });
  mkdirSync(OUT, { recursive: true });

  const browser = await chromium.launch({ channel: "chrome", headless: true });
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
  await page.goto(pathToFileURL(`${MEDIA}/pitch/slides.html`).href, { waitUntil: "networkidle" });
  await page.evaluate(() => document.fonts.ready);

  const clips: string[] = [];
  const timing: { slide: number; offsets: number[]; durs: number[] }[] = [];
  for (let s = 0; s < CAPTIONS.length; s++) {
    const [slideId, caps] = CAPTIONS[s];
    const items: { png: string; dur: number }[] = [];
    const offsets: number[] = [];
    let t = 0;
    for (let c = 0; c < caps.length; c++) {
      const cap = caps[c];
      await page.evaluate(`show(${JSON.stringify(slideId)}, ${JSON.stringify(cap)})`);
      await page.waitForTimeout(120);
      const png = `${WORK}/s${s + 1}_${c}.png`;
      await page.locator("#stage").screenshot({ path: png });
      const dur = cap ? readTime(cap) : 1.6;
      items.push({ png, dur });
      offsets.push(t);
      t += dur;
    }
    // 슬라이드 끝 여유 (크로스페이드 0.5초 포함)
    items[items.length - 1].dur += 0.9;
    const clip = `${WORK}/slide${s + 1}.mp4`;
    stillsToClip(items, clip, `${WORK}/slide${s + 1}.txt`);
    clips.push(clip);
    timing.push({ slide: s, offsets, durs: items.map((i) => i.dur) });
    console.log(`✓ 슬라이드 ${s + 1} (${t.toFixed(1)}s)`);
  }
  await browser.close();

  const { starts, total } = xfadeConcat(clips, `${WORK}/pitch-silent.mp4`, 0.5);
  console.log("배경음악:", prepareMusic(total, `${WORK}/music.wav`));
  addMusic(`${WORK}/pitch-silent.mp4`, `${WORK}/music.wav`, `${OUT}/pitch.mp4`);

  const cues = timing.flatMap(({ slide, offsets, durs }) =>
    CAPTIONS[slide][1]
      .map((text, i) => ({ text, start: starts[slide] + offsets[i], end: starts[slide] + offsets[i] + durs[i] - (i === durs.length - 1 ? 0.5 : 0) }))
      .filter((c) => c.text),
  );
  writeSrt(cues, `${OUT}/pitch.srt`);
  console.log(`\n완료: media/out/pitch.mp4 (${total.toFixed(1)}초)`);
})();
