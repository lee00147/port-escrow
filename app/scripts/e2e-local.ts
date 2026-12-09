/**
 * 프론트엔드와 "동일한" 인스트럭션 빌더(lib/escrow.ts)로 전체 시나리오를 실행하는 E2E 스크립트.
 * 지갑 대신 임시 Keypair 로 서명한다.
 *
 *   RPC=http://127.0.0.1:8899 npx tsx scripts/e2e-local.ts
 */
import { BN } from "@anchor-lang/core";
import { Connection, Keypair, LAMPORTS_PER_SOL, PublicKey, TransactionInstruction, TransactionMessage, VersionedTransaction } from "@solana/web3.js";
import assert from "node:assert/strict";

import {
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
  type JobWithKey,
} from "../lib/escrow";

const conn = new Connection(process.env.RPC ?? "http://127.0.0.1:8899", "confirmed");
const program = getReadonlyProgram(conn);
const U = (n: number) => new BN(n).mul(new BN(1_000_000));

async function send(label: string, payer: Keypair, ixs: TransactionInstruction[]) {
  const { blockhash, lastValidBlockHeight } = await conn.getLatestBlockhash();
  const tx = new VersionedTransaction(new TransactionMessage({ payerKey: payer.publicKey, recentBlockhash: blockhash, instructions: ixs }).compileToV0Message());
  const sim = await conn.simulateTransaction(tx, { sigVerify: false });
  if (sim.value.err) throw new Error(`${label}: ${explainError(JSON.stringify(sim.value.err), sim.value.logs)}`);
  tx.sign([payer]);
  const sig = await conn.sendTransaction(tx);
  await conn.confirmTransaction({ signature: sig, blockhash, lastValidBlockHeight }, "confirmed");
  console.log(`  ✓ ${label}`);
  return sig;
}

async function expectFail(label: string, payer: Keypair, ixs: TransactionInstruction[], pattern: RegExp) {
  try {
    await send(label, payer, ixs);
  } catch (e) {
    const msg = String((e as Error).message);
    assert.match(msg, pattern, msg);
    console.log(`  ✓ (거부됨) ${label} → ${msg.split(": ").slice(1).join(": ")}`);
    return;
  }
  throw new Error(`expected failure: ${label}`);
}

async function bal(owner: PublicKey) {
  try {
    return Number((await conn.getTokenAccountBalance(ata(owner))).value.uiAmount);
  } catch {
    return 0;
  }
}

async function fetchJob(k: PublicKey): Promise<JobWithKey> {
  return { publicKey: k, account: await program.account.jobEscrow.fetch(k) };
}

async function main() {
  const [client, broker, driver] = [Keypair.generate(), Keypair.generate(), Keypair.generate()];
  for (const k of [client, broker, driver]) {
    await conn.confirmTransaction(await conn.requestAirdrop(k.publicKey, 2 * LAMPORTS_PER_SOL));
  }

  console.log("회원가입 (역할 프로필)");
  const stranger = Keypair.generate();
  await conn.confirmTransaction(await conn.requestAirdrop(stranger.publicKey, LAMPORTS_PER_SOL));
  await send("원청 가입", client, await buildRegisterIxs(program, client.publicKey, "client", "부산글로벌물류", "웅동 센터"));
  await send("중간업체 가입", broker, await buildRegisterIxs(program, broker.publicKey, "broker", "신항화물주선", "강서구"));
  await send("기사 가입", driver, await buildRegisterIxs(program, driver.publicKey, "driver", "김기사", ""));
  await expectFail("중복 가입", broker, await buildRegisterIxs(program, broker.publicKey, "driver", "x", ""), /이미 가입된 지갑/);
  const profs = await program.account.userProfile.all();
  assert.ok(profs.some((p) => p.account.wallet.equals(driver.publicKey) && "driver" in p.account.role));

  console.log("Devnet 헬퍼: 테스트 USDC 발행 (최초 호출 시 민트 생성 포함)");
  await send("faucet(원청)", client, await buildFaucetIxs(program, client.publicKey));
  assert.equal(await bal(client.publicKey), 1000);

  console.log("시나리오 A: 예치 → 배차 → QR 정산");
  const secret = generateSecret();
  const { job, ixs } = await buildCreateJobIxs(program, {
    client: client.publicKey, broker: broker.publicKey, jobId: new BN(Date.now()),
    totalAmount: U(500), secretHash: hashSecret(secret), route: "부산신항 3부두 → 웅동 배후단지 물류창고",
  });
  await send("create_job 500 USDC", client, ixs);
  assert.equal(await bal(client.publicKey), 500);
  assert.equal(Number((await conn.getTokenAccountBalance(vaultPda(job))).value.uiAmount), 500);

  const all = await program.account.jobEscrow.all();
  assert.ok(all.some((j) => j.publicKey.equals(job)), "jobEscrow.all() 에 포함");

  await expectFail("미가입 지갑에게 배차", broker, await buildAssignIxs(program, job, broker.publicKey, stranger.publicKey, 1000), /기사 지갑이 아직 회원가입/);
  await expectFail("assign 11% (상한 초과)", broker, await buildAssignIxs(program, job, broker.publicKey, driver.publicKey, 1100), /10%/);
  await expectFail("원청이 배차 시도", client, await buildAssignIxs(program, job, client.publicKey, driver.publicKey, 1000), /권한이 없는/);
  await send("assign_driver 10%", broker, await buildAssignIxs(program, job, broker.publicKey, driver.publicKey, 1000));
  await expectFail("배차 후 취소", client, await buildCancelIxs(program, await fetchJob(job)), /상태/);
  await expectFail("틀린 QR 비밀값", driver, await buildSettleIxs(program, await fetchJob(job), driver.publicKey, "deadbeef"), /비밀값/);

  // 중간업체·기사 ATA 가 아직 없는 상태에서 정산 → 멱등 ATA 생성 포함 확인
  assert.equal(await conn.getAccountInfo(ata(broker.publicKey)), null);
  await send("complete_and_settle", driver, await buildSettleIxs(program, await fetchJob(job), driver.publicKey, secret));
  assert.equal(await bal(broker.publicKey), 50);
  assert.equal(await bal(driver.publicKey), 450);
  assert.equal(await conn.getAccountInfo(vaultPda(job)), null, "금고 계정 종료");
  assert.equal(statusOf((await fetchJob(job)).account), "settled");
  console.log(`  → 중간업체 ${await bal(broker.publicKey)} / 기사 ${await bal(driver.publicKey)} USDC`);

  console.log("역할 검사");
  const bad = await buildCreateJobIxs(program, {
    client: client.publicKey, broker: driver.publicKey, jobId: new BN(Date.now() + 7),
    totalAmount: U(1), secretHash: hashSecret("z"), route: "x → y",
  });
  await expectFail("기사 지갑을 중간업체로 지정", client, bad.ixs, /역할이 일치하지/);

  console.log("시나리오 B: 배차 전 취소 → 환불");
  const b = await buildCreateJobIxs(program, {
    client: client.publicKey, broker: broker.publicKey, jobId: new BN(Date.now() + 1),
    totalAmount: U(200), secretHash: hashSecret("x"), route: "감만부두 → 신항 배후단지",
  });
  await send("create_job 200 USDC", client, b.ixs);
  assert.equal(await bal(client.publicKey), 300);
  await send("cancel_job", client, await buildCancelIxs(program, await fetchJob(b.job)));
  assert.equal(await bal(client.publicKey), 500);
  assert.equal(statusOf((await fetchJob(b.job)).account), "cancelled");

  console.log("\nALL E2E CHECKS PASSED");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
