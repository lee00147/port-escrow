/**
 * 데모 영상 원본 녹화: 실제 Devnet 에서 원청 가입 → 일감 등록 → 중간업체 배차 → 기사 QR 정산 → 결과 확인.
 * 각 역할은 별도 브라우저 컨텍스트(휴대폰 크기)로 녹화되고, 장면 구간은 media/work/demo/scenes.json 에 기록된다.
 *
 *   BASE=http://localhost:3005 npx tsx scripts/media/demo-record.ts
 */
import { utils } from "@anchor-lang/core";
import { Connection, Keypair, LAMPORTS_PER_SOL, SystemProgram, TransactionInstruction, TransactionMessage, VersionedTransaction } from "@solana/web3.js";
import { chromium, type Page } from "playwright-core";
import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { resolve } from "node:path";

import { buildFaucetIxs, getReadonlyProgram } from "../../lib/escrow";

const BASE = process.env.BASE ?? "http://localhost:3005";
const MEDIA = resolve(__dirname, "../../../media");
const WORK = `${MEDIA}/work/demo`;
const raw = JSON.parse(readFileSync(`${MEDIA}/demo-wallets.json`, "utf8")) as Record<string, number[]>;
const W = Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, Keypair.fromSecretKey(Uint8Array.from(v))])) as Record<"client" | "broker" | "driver", Keypair>;

// 영상에서 원청 가입을 보여주므로 실행할 때마다 새 원청 지갑을 만들고 SOL·USDC 를 채운다
const conn = new Connection("https://api.devnet.solana.com", "confirmed");
const funder = Keypair.fromSecretKey(Uint8Array.from(JSON.parse(readFileSync(`${homedir()}/.config/solana/id.json`, "utf8"))));
async function sendNode(signer: Keypair, ixs: TransactionInstruction[]) {
  const { blockhash, lastValidBlockHeight } = await conn.getLatestBlockhash();
  const tx = new VersionedTransaction(new TransactionMessage({ payerKey: signer.publicKey, recentBlockhash: blockhash, instructions: ixs }).compileToV0Message());
  tx.sign([signer]);
  const sig = await conn.sendTransaction(tx);
  await conn.confirmTransaction({ signature: sig, blockhash, lastValidBlockHeight }, "confirmed");
}
async function freshClient() {
  const kp = Keypair.generate();
  await sendNode(funder, [SystemProgram.transfer({ fromPubkey: funder.publicKey, toPubkey: kp.publicKey, lamports: 0.05 * LAMPORTS_PER_SOL })]);
  await sendNode(kp, await buildFaucetIxs(getReadonlyProgram(conn), kp.publicKey));
  W.client = kp;
  raw.client = Array.from(kp.secretKey);
  writeFileSync(`${MEDIA}/demo-wallets.json`, JSON.stringify(raw));
  console.log("  새 원청 지갑", kp.publicKey.toBase58());
}

type Scene = { id: string; role: string; start: number; end: number };
const scenes: Scene[] = [];
const signatures: { role: string; sig: string }[] = [];

// 개발용 표시 숨김 + 탭 위치 표시
const PAGE_CSS = `
  [aria-label="개발자 도구"], nextjs-portal { display:none !important; }
  .__tap { position:fixed; width:44px; height:44px; margin:-22px 0 0 -22px; border-radius:50%; border:4px solid #0A0A0A; background:rgba(0,136,255,.35);
           pointer-events:none; z-index:99999; animation:__tap .55s ease-out forwards; }
  @keyframes __tap { from { transform:scale(.4); opacity:1 } to { transform:scale(1.5); opacity:0 } }`;

function walletInitScript(address: string, bytes: number[], css: string) {
  return `(() => {
    const css = ${JSON.stringify(css)};
    document.addEventListener("DOMContentLoaded", () => { const st = document.createElement("style"); st.textContent = css; document.head.appendChild(st); });
    window.addEventListener("pointerdown", (e) => { const d = document.createElement("div"); d.className = "__tap"; d.style.left = e.clientX + "px"; d.style.top = e.clientY + "px"; document.body.appendChild(d); setTimeout(() => d.remove(), 700); }, true);
    const listeners = [];
    const chains = ["solana:devnet"];
    const acct = { address: ${JSON.stringify(address)}, publicKey: new Uint8Array(${JSON.stringify(bytes)}), chains, features: ["solana:signTransaction"] };
    const icon = "data:image/svg+xml;base64," + btoa('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="8" fill="#0088FF"/><rect x="7" y="10" width="18" height="13" rx="3" fill="#fff" stroke="#0A0A0A" stroke-width="2"/></svg>');
    const wallet = {
      version: "1.0.0", name: "데모 지갑", icon, chains, accounts: [],
      features: {
        "standard:connect": { version: "1.0.0", connect: async () => { wallet.accounts = [acct]; listeners.forEach((l) => l({ accounts: wallet.accounts })); return { accounts: [acct] }; } },
        "standard:disconnect": { version: "1.0.0", disconnect: async () => { wallet.accounts = []; listeners.forEach((l) => l({ accounts: [] })); } },
        "standard:events": { version: "1.0.0", on: (e, l) => { listeners.push(l); return () => {}; } },
        "solana:signTransaction": { version: "1.0.0", supportedTransactionVersions: ["legacy", 0], signTransaction: async (...inputs) => {
          const out = [];
          for (const inp of inputs) out.push({ signedTransaction: new Uint8Array(await window.__demoSign(Array.from(inp.transaction))) });
          return out;
        } },
      },
    };
    const register = ({ register }) => register(wallet);
    try { window.dispatchEvent(new (class extends Event { constructor() { super("wallet-standard:register-wallet"); this.detail = register; } })()); } catch {}
    window.addEventListener("wallet-standard:app-ready", ({ detail }) => detail.register(wallet));
    try { (window.navigator.wallets ||= []).push(register); } catch {}
  })();`;
}

async function newRole(browser: import("playwright-core").Browser, role: "client" | "broker" | "driver") {
  const kp = W[role];
  const ctx = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    locale: "ko-KR",
    recordVideo: { dir: `${WORK}/raw`, size: { width: 780, height: 1688 } },
  });
  await ctx.exposeFunction("__demoSign", (arr: number[]) => {
    const tx = VersionedTransaction.deserialize(Uint8Array.from(arr));
    tx.sign([kp]);
    signatures.push({ role, sig: utils.bytes.bs58.encode(tx.signatures[0]) });
    return Array.from(tx.serialize());
  });
  await ctx.addInitScript(walletInitScript(kp.publicKey.toBase58(), Array.from(kp.publicKey.toBytes()), PAGE_CSS));
  const page = await ctx.newPage();
  const t0 = Date.now();
  const mark = { t0, start: (id: string) => ({ id, role, s: (Date.now() - t0) / 1000 }) };
  return { ctx, page, mark };
}

const pause = (page: Page, ms: number) => page.waitForTimeout(ms);
async function tap(page: Page, locator: ReturnType<Page["locator"]>, wait = 700) {
  await locator.scrollIntoViewIfNeeded();
  await pause(page, 250);
  await locator.click();
  await pause(page, wait);
}
async function typeSlow(page: Page, locator: ReturnType<Page["locator"]>, text: string) {
  await locator.click();
  await locator.pressSequentially(text, { delay: 90 });
  await pause(page, 500);
}
async function pickWallet(page: Page) {
  await page.locator(".wallet-adapter-modal").waitFor();
  await pause(page, 600);
  await tap(page, page.locator(".wallet-adapter-modal-list button", { hasText: "데모 지갑" }), 1200);
}
async function smoothScroll(page: Page, to: number | "bottom", ms = 900) {
  // 문자열로 넘겨 esbuild 의 __name 헬퍼가 브라우저 코드에 섞이지 않게 함
  await page.evaluate(`new Promise((res) => {
    const from = window.scrollY;
    const target = ${JSON.stringify(to)} === "bottom" ? document.body.scrollHeight - window.innerHeight : ${typeof to === "number" ? to : 0};
    const t0 = performance.now();
    function step(now) {
      const k = Math.min(1, (now - t0) / ${ms});
      window.scrollTo(0, from + (target - from) * (1 - Math.pow(1 - k, 3)));
      if (k < 1) requestAnimationFrame(step); else res();
    }
    requestAnimationFrame(step);
  })`);
  await pause(page, 300);
}
function end(sc: { id: string; role: string; s: number }, t0: number) {
  scenes.push({ id: sc.id, role: sc.role, start: sc.s, end: (Date.now() - t0) / 1000 });
  console.log(`  ✓ ${sc.id} (${(scenes[scenes.length - 1].end - sc.s).toFixed(1)}s)`);
}

(async () => {
  rmSync(WORK, { recursive: true, force: true });
  mkdirSync(`${WORK}/raw`, { recursive: true });
  await freshClient();
  const browser = await chromium.launch({ channel: "chrome", headless: true });

  // ─── 원청 ───
  const C = await newRole(browser, "client");
  const cp = C.page;
  await cp.goto(BASE + "/", { waitUntil: "networkidle" });
  await cp.evaluate(() => document.fonts.ready);
  let sc = C.mark.start("client-signup");
  await pause(cp, 1200);
  await tap(cp, cp.getByRole("button", { name: "시작하기", exact: true }), 1000);
  await tap(cp, cp.getByRole("button", { name: "지갑으로 계속하기" }).nth(2), 600);
  await pickWallet(cp);
  await cp.waitForURL("**/client/signup", { timeout: 60000 });
  await cp.getByLabel(/회사명/).waitFor();
  await pause(cp, 900);
  await typeSlow(cp, cp.getByLabel(/회사명/), "부산글로벌물류");
  await typeSlow(cp, cp.getByLabel(/지점/), "웅동 센터");
  await tap(cp, cp.getByRole("button", { name: "원청 계정 만들기" }), 300);
  await cp.waitForURL("**/client", { timeout: 90000 });
  await cp.getByText("부산글로벌물류님").waitFor({ timeout: 60000 });
  await pause(cp, 1800);
  end(sc, C.mark.t0);

  sc = C.mark.start("client-create");
  await tap(cp, cp.getByRole("link", { name: "일감 추가" }), 1200);
  await cp.getByRole("combobox", { name: "중간업체 검색" }).waitFor();
  await pause(cp, 800);
  await typeSlow(cp, cp.getByRole("combobox", { name: "중간업체 검색" }), "신항");
  await tap(cp, cp.getByRole("option", { name: /신항화물주선/ }), 900);
  await smoothScroll(cp, "bottom");
  await pause(cp, 900);
  await tap(cp, cp.getByRole("button", { name: "금고에 예치하고 등록" }), 300);
  await cp.waitForURL("**/job?**qr=1", { timeout: 90000 });
  await cp.getByText("도착 확인 QR").waitFor({ timeout: 60000 });
  await pause(cp, 3200);
  end(sc, C.mark.t0);

  const jobId = new URL(cp.url()).searchParams.get("id")!;
  const secret = await cp.evaluate((id) => JSON.parse(localStorage.getItem("port-escrow:secrets") || "{}")[id], jobId);
  const settleUrl = `${BASE}/settle?jobId=${jobId}&secret=${secret}`;

  sc = C.mark.start("client-locked");
  await tap(cp, cp.getByRole("button", { name: "닫기" }).last(), 900);
  await smoothScroll(cp, 520, 1200);
  await pause(cp, 3200);
  end(sc, C.mark.t0);

  // ─── 중간업체 ───
  const B = await newRole(browser, "broker");
  const bp = B.page;
  await bp.goto(BASE + "/broker/login", { waitUntil: "networkidle" });
  await bp.evaluate(() => document.fonts.ready);
  sc = B.mark.start("broker-assign");
  await pause(bp, 1000);
  await tap(bp, bp.getByRole("button", { name: "지갑으로 로그인" }), 500);
  await pickWallet(bp);
  await bp.waitForURL("**/broker", { timeout: 60000 });
  await bp.getByText("신항화물주선님").waitFor({ timeout: 60000 });
  await bp.locator(`a[href="/job?id=${jobId}"]`).waitFor({ timeout: 90000 });
  await pause(bp, 1600);
  await tap(bp, bp.locator(`a[href="/job?id=${jobId}"]`), 1500);
  await smoothScroll(bp, "bottom", 1400);
  await typeSlow(bp, bp.getByRole("combobox", { name: "기사" }), "김");
  await tap(bp, bp.getByRole("option", { name: /김기사/ }), 900);
  // 배차 7% + 번호판(지입) 3% = 합계 10%
  const myFee = bp.getByLabel("내 수수료율", { exact: true });
  await myFee.fill("");
  await typeSlow(bp, myFee, "7");
  await pause(bp, 500);
  await tap(bp, bp.getByRole("button", { name: "+ 중간 단계 추가" }), 700);
  await typeSlow(bp, bp.getByRole("combobox", { name: "번호판(지입)" }), "신항지");
  await tap(bp, bp.getByRole("option", { name: /신항지입/ }), 600);
  const plateFee = bp.getByLabel("번호판(지입) 수수료율");
  await plateFee.fill("");
  await typeSlow(bp, plateFee, "3");
  await bp.locator("body").click({ position: { x: 5, y: 5 } });
  await bp.getByText("중간 단계 합계", { exact: true }).scrollIntoViewIfNeeded();
  await smoothScroll(bp, "bottom", 900);
  await pause(bp, 2200);
  await tap(bp, bp.getByRole("button", { name: /배차 확정/ }), 300);
  await bp.getByText("기사 배차 전").waitFor({ state: "detached", timeout: 90000 }).catch(() => {});
  await bp.getByText(/294|450 USDC 예정/).first().waitFor({ timeout: 60000 }).catch(() => {});
  await pause(bp, 800);
  await smoothScroll(bp, 380, 1000);
  await pause(bp, 2800);
  end(sc, B.mark.t0);

  // ─── 기사 ───
  const D = await newRole(browser, "driver");
  const dp = D.page;
  await dp.goto(settleUrl, { waitUntil: "networkidle" });
  await dp.evaluate(() => document.fonts.ready);
  sc = D.mark.start("driver-settle");
  await pause(dp, 2200);
  await tap(dp, dp.getByRole("button", { name: "기사 지갑 연결" }), 500);
  await pickWallet(dp);
  await dp.getByRole("button", { name: /도착 인증하고/ }).waitFor({ timeout: 60000 });
  await pause(dp, 1400);
  await tap(dp, dp.getByRole("button", { name: /도착 인증하고/ }), 300);
  await dp.getByText("영수증").waitFor({ timeout: 90000 });
  await pause(dp, 1200);
  await smoothScroll(dp, "bottom", 1400);
  await pause(dp, 3000);
  end(sc, D.mark.t0);

  // ─── 원청: 결과 ───
  sc = C.mark.start("client-result");
  await cp.reload({ waitUntil: "networkidle" });
  await cp.getByText(/기사에게 (한 번에 )?지급됐어요/).waitFor({ timeout: 90000 });
  await pause(cp, 900);
  await smoothScroll(cp, 520, 1400);
  await pause(cp, 3600);
  end(sc, C.mark.t0);

  // 녹화 파일 정리
  const files: Record<string, string> = {};
  for (const [role, r] of [["client", C], ["broker", B], ["driver", D]] as const) {
    const p = await r.page.video()!.path();
    await r.ctx.close();
    const dst = `${WORK}/${role}.webm`;
    renameSync(p, dst);
    files[role] = dst;
  }
  await browser.close();
  writeFileSync(`${WORK}/scenes.json`, JSON.stringify({ scenes, files, signatures, jobId }, null, 2));
  console.log("\n서명된 트랜잭션:", signatures.length, "건 · job", jobId);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
