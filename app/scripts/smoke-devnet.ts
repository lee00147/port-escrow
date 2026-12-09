/**
 * Devnet 배포 검증 스크립트: 배포 지갑(~/.config/solana/id.json)이 임시 지갑 3개에 소량의 SOL 을 보내고
 * 가입 → 테스트 USDC 발행 → 예치 → 배차 → QR 정산 → 취소·환불 전체 흐름을 실제 Devnet 에서 실행한다.
 *
 *   npm run smoke:devnet
 */
import { BN } from "@anchor-lang/core";
import { Connection, Keypair, LAMPORTS_PER_SOL, PublicKey, SystemProgram, TransactionInstruction, TransactionMessage, VersionedTransaction } from "@solana/web3.js";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { homedir } from "node:os";

import {
  MINT_PDA,
  ata,
  buildAssignIxs,
  buildCancelIxs,
  buildCreateJobIxs,
  buildFaucetIxs,
  buildRegisterIxs,
  buildSettleIxs,
  explainError,
  generateSecret,
  getReadonlyProgram,
  hashSecret,
  statusOf,
  vaultPda,
  JOB_ACCOUNT_SIZE,
} from "../lib/escrow";

const conn = new Connection(process.env.RPC ?? "https://api.devnet.solana.com", "confirmed");
const program = getReadonlyProgram(conn);
const funder = Keypair.fromSecretKey(Uint8Array.from(JSON.parse(readFileSync(`${homedir()}/.config/solana/id.json`, "utf8"))));
const U = (n: number) => new BN(n * 1_000_000);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function send(label: string, signer: Keypair, ixs: TransactionInstruction[]) {
  for (let attempt = 0; ; attempt++) {
    try {
      const { blockhash, lastValidBlockHeight } = await conn.getLatestBlockhash();
      const tx = new VersionedTransaction(new TransactionMessage({ payerKey: signer.publicKey, recentBlockhash: blockhash, instructions: ixs }).compileToV0Message());
      const sim = await conn.simulateTransaction(tx, { sigVerify: false });
      if (sim.value.err) throw new Error(`${label}: ${explainError(JSON.stringify(sim.value.err), sim.value.logs)}`);
      tx.sign([signer]);
      const sig = await conn.sendTransaction(tx);
      await conn.confirmTransaction({ signature: sig, blockhash, lastValidBlockHeight }, "confirmed");
      console.log(`  ✓ ${label}  https://solscan.io/tx/${sig}?cluster=devnet`);
      await sleep(400);
      return sig;
    } catch (e) {
      const msg = String((e as Error).message);
      if (attempt < 3 && /429|blockhash|timeout|fetch failed/i.test(msg)) {
        await sleep(1500 * (attempt + 1));
        continue;
      }
      throw e;
    }
  }
}

async function bal(owner: PublicKey) {
  try {
    return Number((await conn.getTokenAccountBalance(ata(owner))).value.uiAmount);
  } catch {
    return 0;
  }
}

async function main() {
  const [client, broker, driver, plate, referral] = [Keypair.generate(), Keypair.generate(), Keypair.generate(), Keypair.generate(), Keypair.generate()];
  console.log("배포 지갑", funder.publicKey.toBase58(), "→ 임시 지갑 5개에 SOL 지급");
  await send(
    "SOL 지급",
    funder,
    [client, broker, driver, plate, referral].map((k) => SystemProgram.transfer({ fromPubkey: funder.publicKey, toPubkey: k.publicKey, lamports: (k === plate || k === referral ? 0.01 : 0.05) * LAMPORTS_PER_SOL })),
  );

  console.log("가입");
  await send("원청 가입", client, await buildRegisterIxs(program, client.publicKey, "client", "검증용 원청", ""));
  await send("중간업체 가입", broker, await buildRegisterIxs(program, broker.publicKey, "broker", "검증용 중간업체", ""));
  await send("기사 가입", driver, await buildRegisterIxs(program, driver.publicKey, "driver", "검증용 기사", ""));
  await send("번호판(지입) 가입", plate, await buildRegisterIxs(program, plate.publicKey, "broker", "검증용 지입사", ""));
  await send("일감 소개 가입", referral, await buildRegisterIxs(program, referral.publicKey, "broker", "검증용 일감 소개", ""));

  console.log("테스트 USDC");
  await send("faucet (민트가 없으면 생성 포함)", client, await buildFaucetIxs(program, client.publicKey));
  assert.equal(await bal(client.publicKey), 1000);
  console.log("  민트 주소", MINT_PDA.toBase58());

  console.log("예치 → 배차 → QR 정산");
  const secret = generateSecret();
  const a = await buildCreateJobIxs(program, { client: client.publicKey, broker: broker.publicKey, jobId: new BN(Date.now()), totalAmount: U(100), secretHash: hashSecret(secret), route: "검증 출발 → 검증 도착" });
  await send("create_job 100 USDC", client, a.ixs);
  assert.equal(Number((await conn.getTokenAccountBalance(vaultPda(a.job))).value.uiAmount), 100);
  await assert.rejects(send("assign_driver 11% (상한 초과 → 거부돼야 함)", broker, await buildAssignIxs(program, a.job, broker.publicKey, driver.publicKey, 1100)), /10%/);
  console.log("  ✓ 수수료 11% 거부 확인");
  await send("assign_driver 10%", broker, await buildAssignIxs(program, a.job, broker.publicKey, driver.publicKey, 1000));
  const jobA = { publicKey: a.job, account: await program.account.jobEscrow.fetch(a.job) };
  await send("complete_and_settle", driver, await buildSettleIxs(program, jobA, driver.publicKey, secret));
  assert.equal(await bal(broker.publicKey), 10);
  assert.equal(await bal(driver.publicKey), 90);
  assert.equal(statusOf((await program.account.jobEscrow.fetch(a.job))), "settled");

  console.log("중간 단계 3곳 (배차 5% + 일감 소개 3% + 번호판 2%)");
  const s2 = generateSecret();
  const m = await buildCreateJobIxs(program, { client: client.publicKey, broker: broker.publicKey, jobId: new BN(Date.now() + 2), totalAmount: U(100), secretHash: hashSecret(s2), route: "검증 다단계 → 합계 10%" });
  await send("create_job 100 USDC", client, m.ixs);
  assert.equal((await conn.getAccountInfo(m.job))!.data.length, JOB_ACCOUNT_SIZE, "장부 계정 크기");
  const over = [{ wallet: referral.publicKey, kind: "referral" as const, feeBps: 300 }, { wallet: plate.publicKey, kind: "plate" as const, feeBps: 300 }];
  await assert.rejects(send("합계 11% (거부돼야 함)", broker, await buildAssignIxs(program, m.job, broker.publicKey, driver.publicKey, 500, over)), /10%/);
  console.log("  ✓ 합계 11% 거부 확인");
  const ok = [{ wallet: referral.publicKey, kind: "referral" as const, feeBps: 300 }, { wallet: plate.publicKey, kind: "plate" as const, feeBps: 200 }];
  await send("assign 합계 10%", broker, await buildAssignIxs(program, m.job, broker.publicKey, driver.publicKey, 500, ok));
  const jobM = { publicKey: m.job, account: await program.account.jobEscrow.fetch(m.job) };
  assert.equal(jobM.account.extraParties.length, 2);
  await send("complete_and_settle (4곳 동시 지급)", driver, await buildSettleIxs(program, jobM, driver.publicKey, s2));
  assert.equal(await bal(broker.publicKey), 15);
  assert.equal(await bal(referral.publicKey), 3);
  assert.equal(await bal(plate.publicKey), 2);
  assert.equal(await bal(driver.publicKey), 180);
  const listed = await program.account.jobEscrow.all([{ dataSize: JOB_ACCOUNT_SIZE }]);
  assert.ok(listed.some((j) => j.publicKey.equals(m.job)), "목록 조회에 포함");

  console.log("취소 → 환불");
  const b = await buildCreateJobIxs(program, { client: client.publicKey, broker: broker.publicKey, jobId: new BN(Date.now() + 1), totalAmount: U(50), secretHash: hashSecret("x"), route: "검증 취소 → 환불" });
  await send("create_job 50 USDC", client, b.ixs);
  const jobB = { publicKey: b.job, account: await program.account.jobEscrow.fetch(b.job) };
  await send("cancel_job", client, await buildCancelIxs(program, jobB));
  assert.equal(await bal(client.publicKey), 800);

  console.log("\nDEVNET SMOKE TEST PASSED");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
