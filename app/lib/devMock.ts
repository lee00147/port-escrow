/**
 * 개발자 도구용 목업 데이터 (지갑·배포 없이 대시보드 UI 미리보기).
 * DEV_TOOLS 가 false(프로덕션 빌드)면 사용되지 않는다.
 */
import { BN } from "@anchor-lang/core";
import { Keypair, PublicKey } from "@solana/web3.js";

import { MINT_PDA, ata, hashSecret, jobPda, jobSplit, vaultPda, type PartyKindKey, type JobEscrow, type JobWithKey, type RoleKey, type UserProfile } from "./escrow";

/** `npm run dev` 에서는 항상, 배포 빌드에서는 NEXT_PUBLIC_DEV_TOOLS=1 일 때만 */
export const DEV_TOOLS = process.env.NODE_ENV !== "production" || process.env.NEXT_PUBLIC_DEV_TOOLS === "1";

const key = (n: number) => Keypair.fromSeed(new Uint8Array(32).fill(n)).publicKey;
const U = (n: number) => new BN(Math.round(n * 1_000_000));
const T0 = 1_796_700_000;

const W = {
  client: key(11),
  broker: key(22),
  driver: key(33),
  driver2: key(44),
  broker2: key(55),
  plate: key(66),
  referral: key(77),
};

/** 미리보기에서 "나"로 쓰는 지갑 */
export const MOCK_ME: Record<RoleKey, PublicKey> = { client: W.client, broker: W.broker, driver: W.driver };

function profile(wallet: PublicKey, role: RoleKey, name: string, org: string): UserProfile {
  return { wallet, role: { [role]: {} }, name, org, createdAt: new BN(T0), bump: 255 } as unknown as UserProfile;
}

export const MOCK_PROFILES = new Map<string, UserProfile>(
  [
    profile(W.client, "client", "부산글로벌물류", "웅동 센터"),
    profile(W.broker, "broker", "신항화물주선", "부산 강서구"),
    profile(W.broker2, "broker", "감천로지스", "사하구"),
    profile(W.plate, "broker", "신항지입", "번호판 · 강서구"),
    profile(W.referral, "broker", "부산일감소개", "주선 · 중구"),
    profile(W.driver, "driver", "김기사", "개인"),
    profile(W.driver2, "driver", "박기사", "해운대 지입"),
  ].map((p) => [p.wallet.toBase58(), p]),
);

type Status = "deposited" | "assigned" | "settled" | "cancelled";
type Extra = { wallet: PublicKey; kind: PartyKindKey; fee: number };
const SPECS: { id: number; amount: number; route: string; status: Status; driver?: PublicKey; fee: number; extras?: Extra[] }[] = [
  { id: 4, amount: 280, route: "신항 2-4단계 → 녹산 산단 냉장창고", status: "deposited", fee: 0 },
  { id: 3, amount: 150, route: "북항 자성대부두 → 사상 공단", status: "deposited", fee: 0 },
  { id: 2, amount: 320, route: "감천항 냉동창고 → 미음 국제물류단지", status: "assigned", driver: W.driver, fee: 500, extras: [{ wallet: W.plate, kind: "plate", fee: 300 }] },
  { id: 1, amount: 500, route: "부산신항 3부두 → 웅동 배후단지 물류창고", status: "settled", driver: W.driver, fee: 500, extras: [{ wallet: W.referral, kind: "referral", fee: 300 }, { wallet: W.plate, kind: "plate", fee: 200 }] },
  { id: 0, amount: 200, route: "감만부두 → 신항 배후단지", status: "cancelled", fee: 0 },
];

export const MOCK_SECRETS = new Map<string, string>();

export const MOCK_JOBS: JobWithKey[] = SPECS.map((s) => {
  const jobId = new BN(s.id + 1);
  const publicKey = jobPda(W.client, jobId);
  const secret = `dev-secret-${s.id}`;
  MOCK_SECRETS.set(publicKey.toBase58(), secret);
  const account = {
    jobId,
    client: W.client,
    broker: W.broker,
    driver: s.driver ?? PublicKey.default, // 미배정
    mint: MINT_PDA,
    totalAmount: U(s.amount),
    brokerFeeBps: s.fee,
    extraParties: (s.extras ?? []).map((e) => ({ wallet: e.wallet, kind: { [e.kind]: {} }, feeBps: e.fee })),
    secretHash: hashSecret(secret),
    status: { [s.status]: {} },
    route: s.route,
    createdAt: new BN(T0 + s.id * 3600),
    settledAt: new BN(s.status === "settled" || s.status === "cancelled" ? T0 + s.id * 3600 + 5400 : 0),
    bump: 255,
    vaultBump: 255,
  } as unknown as JobEscrow;
  return { publicKey, account };
});

/** 미리보기용 토큰 잔액: 주소(base58) → 원시 단위 */
export const MOCK_BALANCES: Map<string, bigint> = (() => {
  const m = new Map<string, bigint>();
  const add = (k: PublicKey, v: bigint) => m.set(k.toBase58(), (m.get(k.toBase58()) ?? 0n) + v);
  add(ata(W.client), BigInt(U(2000).toString()));
  for (const j of MOCK_JOBS) {
    const a = j.account;
    const st = Object.keys(a.status)[0] as Status;
    const total = BigInt(a.totalAmount.toString());
    if (st !== "cancelled") add(ata(W.client), -total);
    add(vaultPda(j.publicKey), st === "deposited" || st === "assigned" ? total : 0n);
    if (st === "settled") {
      const { broker, others, driver } = jobSplit(a);
      add(ata(a.broker), BigInt(broker.toString()));
      a.extraParties.forEach((p, i) => add(ata(p.wallet), BigInt(others[i].toString())));
      add(ata(a.driver), BigInt(driver.toString()));
    }
  }
  for (const w of Object.values(W)) if (!m.has(ata(w).toBase58())) m.set(ata(w).toBase58(), 0n);
  return m;
})();
