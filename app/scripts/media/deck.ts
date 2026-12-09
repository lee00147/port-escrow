/**
 * PDF 발표 장표: media/pitch/slides.html 을 장표 모드(자막 대신 한 줄 설명 + 부록)로 인쇄 → media/out/부산항_운임_에스크로_발표장표.pdf
 *   npx tsx scripts/media/deck.ts
 */
import { chromium } from "playwright-core";
import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const MEDIA = resolve(__dirname, "../../../media");

(async () => {
  mkdirSync(`${MEDIA}/out`, { recursive: true });
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  await page.goto(pathToFileURL(`${MEDIA}/pitch/slides.html`).href, { waitUntil: "networkidle" });
  await page.evaluate(() => document.fonts.ready);
  await page.evaluate("printMode()");
  await page.emulateMedia({ media: "print" });
  await page.waitForTimeout(400);
  const out = `${MEDIA}/out/부산항_운임_에스크로_발표장표.pdf`;
  await page.pdf({ path: out, width: "1920px", height: "1080px", printBackground: true, margin: { top: "0", right: "0", bottom: "0", left: "0" } });
  await browser.close();
  console.log("완료:", out);
})();
