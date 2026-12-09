/**
 * 피치 슬라이드용 앱 스크린샷 (DEV 미리보기 = 목업 데이터, 지갑 불필요).
 * 개발 서버가 떠 있어야 함:  BASE=http://localhost:3006 npx tsx scripts/media/shots.ts
 */
import { chromium } from "playwright-core";
import { mkdirSync } from "node:fs";
import { resolve } from "node:path";

const BASE = process.env.BASE ?? "http://localhost:3006";
const OUT = resolve(__dirname, "../../../media/shots");
mkdirSync(OUT, { recursive: true });

// 개발용 표시(DEV 탭, Next.js 인디케이터) 숨김
const HIDE = `[aria-label="개발자 도구"], nextjs-portal { display: none !important; }`;

const JOB_ASSIGNED = "5X7qqGw55FpZ2QnMUEZou3aqgVnMotYjtCAcbMCUHYkR";
const JOB_DEPOSITED = "5isJKPcCqmdFwqx32fzdcbSL5ecgyci1CUnpc1PRyeJc";
const JOB_SETTLED = "A9QpbwnEv6meEY2y4hQQ34jJy6zVhYaBXmpxFVR8Zz8k";

type Page = import("playwright-core").Page;
const SHOTS: { name: string; role: "client" | "broker" | "driver" | null; path: string; scrollTo?: "bottom" | number; click?: string; act?: (p: Page) => Promise<void> }[] = [
  { name: "landing", role: null, path: "/" },
  { name: "start", role: null, path: "/", click: "시작하기" },
  { name: "client-dash", role: "client", path: "/client" },
  { name: "client-progress", role: "client", path: `/job?id=${JOB_ASSIGNED}`, scrollTo: 330 },
  { name: "client-qr", role: "client", path: `/job?id=${JOB_ASSIGNED}&qr=1` },
  { name: "broker-assign", role: "broker", path: `/job?id=${JOB_DEPOSITED}`, scrollTo: "bottom" },
  {
    name: "broker-assign-multi",
    role: "broker",
    path: `/job?id=${JOB_DEPOSITED}`,
    act: async (p) => {
      // 배차 5% + 번호판(지입) 3% + 일감 소개 2% = 합계 10%
      await p.getByRole("combobox", { name: "기사" }).fill("김기사");
      await p.getByRole("option").first().click();
      await p.getByLabel("내 수수료율", { exact: true }).fill("5");
      for (const [kind, name, pct] of [["번호판(지입)", "신항지입", "3"], ["일감 소개", "부산일감소개", "2"]] as const) {
        await p.getByRole("button", { name: "+ 중간 단계 추가" }).click();
        await p.waitForTimeout(200);
        const box = p.getByRole("combobox", { name: kind }).last();
        await box.fill(name);
        await p.getByRole("option").first().click();
        await p.getByLabel(`${kind} 수수료율`).last().fill(pct);
      }
      await p.locator("body").click({ position: { x: 5, y: 5 } });
      await p.getByText("중간 단계 합계").scrollIntoViewIfNeeded();
      await p.evaluate(() => window.scrollBy(0, 260));
    },
  },
  { name: "driver-settle", role: "driver", path: `/settle?jobId=${JOB_ASSIGNED}&secret=dev-secret-2` },
  { name: "driver-receipt", role: "driver", path: `/settle?jobId=${JOB_SETTLED}&secret=dev-secret-1`, scrollTo: "bottom" },
  { name: "settled-progress", role: "client", path: `/job?id=${JOB_SETTLED}`, scrollTo: 330 },
];

(async () => {
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  for (const s of SHOTS) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, locale: "ko-KR" });
    await ctx.addInitScript(([role, css]) => {
      if (role) sessionStorage.setItem("port-escrow:dev-preview", role);
      else sessionStorage.removeItem("port-escrow:dev-preview");
      document.addEventListener("DOMContentLoaded", () => {
        const st = document.createElement("style");
        st.textContent = css;
        document.head.appendChild(st);
      });
    }, [s.role, HIDE] as const);
    const page = await ctx.newPage();
    await page.goto(BASE + s.path, { waitUntil: "networkidle" });
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(1200);
    if (s.click) {
      await page.getByRole("button", { name: s.click, exact: true }).click();
      await page.waitForTimeout(900);
    }
    if (s.act) {
      await s.act(page);
      await page.waitForTimeout(500);
    }
    if (s.scrollTo !== undefined) {
      await page.evaluate((y) => window.scrollTo(0, y === "bottom" ? document.body.scrollHeight : y), s.scrollTo);
      await page.waitForTimeout(500);
    }
    await page.screenshot({ path: `${OUT}/${s.name}.png` });
    console.log("✓", s.name);
    await ctx.close();
  }
  await browser.close();
})();
