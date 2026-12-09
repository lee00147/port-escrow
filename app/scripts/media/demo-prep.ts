/**
 * 데모 녹화용 Devnet 지갑 준비 (한 번만 실행).
 * - 원청/중간업체/기사 키페어 생성 → media/demo-wallets.json (Devnet 전용 키)
 * - 배포 지갑에서 각 0.08 SOL 지급
 * - 중간업체·기사는 미리 가입, 원청은 영상에서 가입하도록 남겨 두고 USDC 1,000 발행
 */
import { Connection, Keypair, LAMPORTS_PER_SOL, SystemProgram, TransactionInstruction, TransactionMessage, VersionedTransaction } from "@solana/web3.js";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { resolve } from "node:path";

import { buildFaucetIxs, buildRegisterIxs, getReadonlyProgram } from "../../lib/escrow";

const FILE = resolve(__dirname, "../../../media/demo-wallets.json");
const conn = new Connection("https://api.devnet.solana.com", "confirmed");
const program = getReadonlyProgram(conn);
const funder = Keypair.fromSecretKey(Uint8Array.from(JSON.parse(readFileSync(`${homedir()}/.config/solana/id.json`, "utf8"))));

async function send(label: string, signer: Keypair, ixs: TransactionInstruction[]) {
  const { blockhash, lastValidBlockHeight } = await conn.getLatestBlockhash();
  const tx = new VersionedTransaction(new TransactionMessage({ payerKey: signer.publicKey, recentBlockhash: blockhash, instructions: ixs }).compileToV0Message());
  tx.sign([signer]);
  const sig = await conn.sendTransaction(tx);
  await conn.confirmTransaction({ signature: sig, blockhash, lastValidBlockHeight }, "confirmed");
  console.log("  ✓", label);
}

(async () => {
  if (existsSync(FILE)) {
    // 기존 데모 지갑에 번호판(지입) 중간 단계 지갑이 없으면 추가
    const saved = JSON.parse(readFileSync(FILE, "utf8")) as Record<string, number[]>;
    if (!saved.plate) {
      const plate = Keypair.generate();
      await send("SOL 지급 (지입사)", funder, [SystemProgram.transfer({ fromPubkey: funder.publicKey, toPubkey: plate.publicKey, lamports: 0.01 * LAMPORTS_PER_SOL })]);
      await send("중간업체 가입 (신항지입)", plate, await buildRegisterIxs(program, plate.publicKey, "broker", "신항지입", "번호판 · 강서구"));
      writeFileSync(FILE, JSON.stringify({ ...saved, plate: Array.from(plate.secretKey) }, null, 0));
      console.log("  plate:", plate.publicKey.toBase58());
    }
    console.log("이미 준비됨:", FILE);
    return;
  }
  const w = { client: Keypair.generate(), broker: Keypair.generate(), driver: Keypair.generate() };
  writeFileSync(FILE, JSON.stringify(Object.fromEntries(Object.entries(w).map(([k, v]) => [k, Array.from(v.secretKey)])), null, 0));
  console.log("키 저장:", FILE);
  await send("SOL 지급", funder, Object.values(w).map((k) => SystemProgram.transfer({ fromPubkey: funder.publicKey, toPubkey: k.publicKey, lamports: 0.08 * LAMPORTS_PER_SOL })));
  await send("중간업체 가입 (신항화물주선)", w.broker, await buildRegisterIxs(program, w.broker.publicKey, "broker", "신항화물주선", "부산 강서구"));
  await send("기사 가입 (김기사)", w.driver, await buildRegisterIxs(program, w.driver.publicKey, "driver", "김기사", "개인"));
  await send("원청 USDC 1,000 발행", w.client, await buildFaucetIxs(program, w.client.publicKey));
  for (const [k, v] of Object.entries(w)) console.log(`  ${k}: ${v.publicKey.toBase58()}`);
})();
