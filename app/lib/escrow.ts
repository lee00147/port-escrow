import { BN, Program, type IdlAccounts, type Provider } from "@anchor-lang/core";
import {
  ASSOCIATED_TOKEN_PROGRAM_ID,
  TOKEN_PROGRAM_ID,
  createAssociatedTokenAccountIdempotentInstruction,
  getAssociatedTokenAddressSync,
} from "@solana/spl-token";
import {
  Connection,
  PublicKey,
  SystemProgram,
  TransactionInstruction,
  clusterApiUrl,
} from "@solana/web3.js";
import { sha256 } from "@noble/hashes/sha256";
import { bytesToHex } from "@noble/hashes/utils";

import { Buffer } from "buffer";

import idlJson from "./idl/port_escrow.json";
import type { PortEscrow } from "./idl/port_escrow";

// ───────────────────────── 설정 ─────────────────────────
export const RPC_URL = process.env.NEXT_PUBLIC_RPC_URL || clusterApiUrl("devnet");
export const IDL = idlJson as PortEscrow;
export const PROGRAM_ID = new PublicKey(IDL.address);
export const USDC_DECIMALS = 6;
/** 중간 단계 수수료 "합계" 상한 (배차 중간업체 + 일감 소개 + 번호판 등 모두 합쳐 10%) */
export const MAX_FEE_BPS = 1000;
/** 배차 중간업체 외에 추가로 붙을 수 있는 중간 단계 수 */
export const MAX_EXTRA_PARTIES = 2;
/** 현재 장부(JobEscrow) 계정 크기. 구버전 계정은 목록에서 제외 */
export const JOB_ACCOUNT_SIZE = 411;
export const DEFAULT_ROUTE = "부산신항 3부두 → 웅동 배후단지 물류창고";

const enc = new TextEncoder();
export const MINT_PDA = PublicKey.findProgramAddressSync([enc.encode("test-usdc")], PROGRAM_ID)[0];

export type JobEscrow = IdlAccounts<PortEscrow>["jobEscrow"];
export type UserProfile = IdlAccounts<PortEscrow>["userProfile"];
export type RoleKey = "client" | "broker" | "driver";

export const ROLE_LABEL: Record<RoleKey, string> = {
  client: "원청",
  broker: "중간업체",
  driver: "기사",
};

export function roleOf(p: UserProfile): RoleKey {
  return Object.keys(p.role)[0] as RoleKey;
}
export type JobStatusKey = "deposited" | "assigned" | "settled" | "cancelled";
export type JobWithKey = { publicKey: PublicKey; account: JobEscrow };

export const STATUS_LABEL: Record<JobStatusKey, string> = {
  deposited: "예치됨",
  assigned: "배차완료",
  settled: "정산완료",
  cancelled: "취소됨",
};

// ───────────────────────── Program ─────────────────────────
export function getProgram(provider: Provider) {
  return new Program<PortEscrow>(IDL, provider);
}

/** 지갑 없이 읽기 전용으로 사용하는 Program */
export function getReadonlyProgram(connection: Connection) {
  return new Program<PortEscrow>(IDL, { connection } as Provider);
}

// ───────────────────────── PDA ─────────────────────────
export function jobPda(client: PublicKey, jobId: BN) {
  return PublicKey.findProgramAddressSync(
    [enc.encode("job"), client.toBuffer(), jobId.toArrayLike(Buffer, "le", 8)],
    PROGRAM_ID,
  )[0];
}

export function profilePda(wallet: PublicKey) {
  return PublicKey.findProgramAddressSync([enc.encode("profile"), wallet.toBuffer()], PROGRAM_ID)[0];
}

export function vaultPda(job: PublicKey) {
  return PublicKey.findProgramAddressSync([enc.encode("vault"), job.toBuffer()], PROGRAM_ID)[0];
}

export function ata(owner: PublicKey, mint: PublicKey = MINT_PDA) {
  return getAssociatedTokenAddressSync(mint, owner, true);
}

/** 수신 ATA 가 없으면 만들어 주는 멱등 인스트럭션 (이미 있으면 no-op) */
export function ataIdempotentIx(payer: PublicKey, owner: PublicKey, mint: PublicKey = MINT_PDA) {
  return createAssociatedTokenAccountIdempotentInstruction(payer, ata(owner, mint), owner, mint);
}

// ───────────────────────── 유틸 ─────────────────────────
export function statusOf(job: JobEscrow): JobStatusKey {
  return Object.keys(job.status)[0] as JobStatusKey;
}

export function isDefaultKey(k: PublicKey) {
  return k.equals(PublicKey.default);
}

export function splitAmounts(total: BN, feeBps: number) {
  const broker = total.mul(new BN(feeBps)).div(new BN(10_000));
  return { broker, driver: total.sub(broker) };
}

export type PartyKindKey = "referral" | "plate" | "carrier";
export const PARTY_LABEL: Record<PartyKindKey, string> = {
  referral: "일감 소개",
  plate: "번호판(지입)",
  carrier: "운송사",
};
export type ExtraParty = { wallet: PublicKey; kind: PartyKindKey; feeBps: number };

export function extrasOf(job: JobEscrow): ExtraParty[] {
  return (job.extraParties ?? []).map((p) => ({ wallet: p.wallet, kind: Object.keys(p.kind)[0] as PartyKindKey, feeBps: p.feeBps }));
}

export function totalFeeBps(job: JobEscrow) {
  return extrasOf(job).reduce((s, p) => s + p.feeBps, job.brokerFeeBps);
}

/** 컨트랙트와 같은 방식(각각 내림, 남는 단위는 기사)으로 나눈 금액 */
export function splitByParties(total: BN, brokerFeeBps: number, extras: { feeBps: number }[]) {
  const cut = (bps: number) => total.mul(new BN(bps)).div(new BN(10_000));
  const broker = cut(brokerFeeBps);
  const others = extras.map((p) => cut(p.feeBps));
  const middle = others.reduce((s, x) => s.add(x), broker);
  return { broker, others, middle, driver: total.sub(middle) };
}

export function jobSplit(job: JobEscrow) {
  return splitByParties(job.totalAmount, job.brokerFeeBps, extrasOf(job));
}

export function pctLabel(bps: number) {
  return `${(bps / 100).toFixed(bps % 100 ? 1 : 0)}%`;
}

/** "1,234.5" → BN(1234500000) */
export function parseUsdc(input: string): BN | null {
  const s = input.replace(/,/g, "").trim();
  if (!/^\d+(\.\d{0,6})?$/.test(s)) return null;
  const [whole, frac = ""] = s.split(".");
  const v = new BN(whole + frac.padEnd(USDC_DECIMALS, "0"));
  return v.isZero() ? null : v;
}

export function formatUsdc(raw: BN | bigint | number | null | undefined): string {
  if (raw === null || raw === undefined) return "—";
  const s = raw.toString().padStart(USDC_DECIMALS + 1, "0");
  const whole = s.slice(0, -USDC_DECIMALS);
  const frac = s.slice(-USDC_DECIMALS).replace(/0+$/, "");
  const w = BigInt(whole).toLocaleString("ko-KR");
  return frac ? `${w}.${frac.slice(0, 2).padEnd(2, "0")}` : w;
}

export function shortKey(k: PublicKey | string, n = 4) {
  const s = k.toString();
  return `${s.slice(0, n)}…${s.slice(-n)}`;
}

export function parseKey(s: string): PublicKey | null {
  try {
    return new PublicKey(s.trim());
  } catch {
    return null;
  }
}

/** 새 일감 ID (밀리초 타임스탬프 → u64). 이벤트 핸들러에서만 호출 */
export function newJobId() {
  return new BN(Date.now());
}

/** QR 비밀 문자열: 128-bit 랜덤 hex (32자). crypto.getRandomValues 는 http LAN 환경에서도 동작 */
export function generateSecret() {
  const b = new Uint8Array(16);
  crypto.getRandomValues(b);
  return bytesToHex(b);
}

export function hashSecret(secret: string): number[] {
  return Array.from(sha256(enc.encode(secret)));
}

export function secretMatches(secret: string, job: JobEscrow) {
  const h = hashSecret(secret);
  return h.every((b, i) => b === job.secretHash[i]);
}

export function solscanTx(sig: string) {
  return `https://solscan.io/tx/${sig}?cluster=devnet`;
}

export function solscanAccount(addr: string) {
  return `https://solscan.io/account/${addr}?cluster=devnet`;
}

// ───────────────────────── 인스트럭션 빌더 ─────────────────────────
// 모든 빌더는 필요한 ATA 를 멱등 생성하는 인스트럭션을 앞에 붙여 반환한다.

export async function buildFaucetIxs(
  program: Program<PortEscrow>,
  user: PublicKey,
): Promise<TransactionInstruction[]> {
  const ixs: TransactionInstruction[] = [];
  const mintInfo = await program.provider.connection.getAccountInfo(MINT_PDA);
  if (!mintInfo) {
    // 최초 1회: 테스트 USDC 민트(PDA) 생성
    ixs.push(
      await program.methods
        .initTestMint()
        .accountsPartial({
          payer: user,
          mint: MINT_PDA,
          tokenProgram: TOKEN_PROGRAM_ID,
          systemProgram: SystemProgram.programId,
        })
        .instruction(),
    );
  }
  ixs.push(ataIdempotentIx(user, user));
  ixs.push(
    await program.methods
      .faucet()
      .accountsPartial({
        user,
        mint: MINT_PDA,
        userToken: ata(user),
        tokenProgram: TOKEN_PROGRAM_ID,
        associatedTokenProgram: ASSOCIATED_TOKEN_PROGRAM_ID,
      })
      .instruction(),
  );
  return ixs;
}

export async function buildRegisterIxs(
  program: Program<PortEscrow>,
  wallet: PublicKey,
  role: RoleKey,
  name: string,
  org: string,
) {
  const roleArg = { [role]: {} } as never;
  return [
    await program.methods
      .registerProfile(roleArg, name, org)
      .accountsPartial({ wallet, profile: profilePda(wallet), systemProgram: SystemProgram.programId })
      .instruction(),
  ];
}

export async function buildCreateJobIxs(
  program: Program<PortEscrow>,
  args: {
    client: PublicKey;
    broker: PublicKey;
    jobId: BN;
    totalAmount: BN;
    secretHash: number[];
    route: string;
  },
) {
  const job = jobPda(args.client, args.jobId);
  const ixs = [
    ataIdempotentIx(args.client, args.client),
    await program.methods
      .createJob(args.jobId, args.totalAmount, args.broker, args.secretHash, args.route)
      .accountsPartial({
        client: args.client,
        mint: MINT_PDA,
        clientProfile: profilePda(args.client),
        brokerProfile: profilePda(args.broker),
        job,
        vault: vaultPda(job),
        clientToken: ata(args.client),
        tokenProgram: TOKEN_PROGRAM_ID,
        systemProgram: SystemProgram.programId,
      })
      .instruction(),
  ];
  return { job, ixs };
}

export async function buildCancelIxs(program: Program<PortEscrow>, job: JobWithKey) {
  const client = job.account.client;
  return [
    ataIdempotentIx(client, client, job.account.mint),
    await program.methods
      .cancelJob()
      .accountsPartial({
        client,
        mint: job.account.mint,
        job: job.publicKey,
        vault: vaultPda(job.publicKey),
        clientToken: ata(client, job.account.mint),
        tokenProgram: TOKEN_PROGRAM_ID,
      })
      .instruction(),
  ];
}

export async function buildAssignIxs(
  program: Program<PortEscrow>,
  job: PublicKey,
  broker: PublicKey,
  driver: PublicKey,
  feeBps: number,
  extras: ExtraParty[] = [],
) {
  const extraArg = extras.map((p) => ({ wallet: p.wallet, kind: { [p.kind]: {} } as never, feeBps: p.feeBps }));
  return [
    await program.methods
      .assignDriver(driver, feeBps, extraArg)
      .accountsPartial({ broker, job, driverProfile: profilePda(driver) })
      // 추가 중간 단계의 가입 프로필 (순서대로)
      .remainingAccounts(extras.map((p) => ({ pubkey: profilePda(p.wallet), isSigner: false, isWritable: false })))
      .instruction(),
  ];
}

export async function buildSettleIxs(
  program: Program<PortEscrow>,
  job: JobWithKey,
  driver: PublicKey,
  secret: string,
) {
  const { broker, client, mint } = job.account;
  const extras = extrasOf(job.account);
  return [
    // 중간 단계·기사 수령 계좌가 없어도 정산이 실패하지 않도록 기사가 멱등 생성
    ataIdempotentIx(driver, broker, mint),
    ...extras.map((p) => ataIdempotentIx(driver, p.wallet, mint)),
    ataIdempotentIx(driver, driver, mint),
    await program.methods
      .completeAndSettle(secret)
      .accountsPartial({
        driver,
        mint,
        job: job.publicKey,
        broker,
        client,
        vault: vaultPda(job.publicKey),
        brokerToken: ata(broker, mint),
        driverToken: ata(driver, mint),
        tokenProgram: TOKEN_PROGRAM_ID,
        associatedTokenProgram: ASSOCIATED_TOKEN_PROGRAM_ID,
      })
      // 추가 중간 단계의 수령 계좌 (순서대로)
      .remainingAccounts(extras.map((p) => ({ pubkey: ata(p.wallet, mint), isSigner: false, isWritable: true })))
      .instruction(),
  ];
}

// ───────────────────────── 에러 메시지 ─────────────────────────
const ERROR_BY_CODE = new Map<number, string>(
  IDL.errors.map((e) => [e.code, e.msg]),
);

/** 시뮬레이션 로그나 예외에서 사람이 읽을 수 있는 메시지를 뽑아낸다 */
export function explainError(err: unknown, logs?: string[] | null): string {
  const all = [...(logs ?? []), String((err as Error)?.message ?? err)];
  // 이미 존재하는 프로필 PDA 에 init → 시스템 프로그램이 거부 (런타임에 따라 'already in use' 또는 'invalid instruction data')
  if (all.some((l) => l.includes("Instruction: RegisterProfile")) && all.some((l) => /already in use|invalid instruction data/i.test(l)))
    return "이미 가입된 지갑입니다";
  for (const line of all) {
    const prof = line.match(/caused by account: (client|broker|driver)_profile.*(AccountNotInitialized|AccountOwnedByWrongProgram)/i);
    if (prof) return `${ROLE_LABEL[prof[1].toLowerCase() as RoleKey]} 지갑이 아직 회원가입하지 않았습니다`;
    if (/ConstraintHasOne|has one constraint/i.test(line))
      return "이 일감에 대한 권한이 없는 지갑입니다 (장부에 등록된 역할의 지갑으로 연결하세요)";
    if (/ConstraintSeeds|ConstraintAssociated|ConstraintTokenOwner/i.test(line))
      return "계정 주소가 일감 장부와 일치하지 않습니다";
    const m = line.match(/Error Message: (.+?)\.?$/);
    if (m) return m[1];
  }
  for (const line of all) {
    const m = line.match(/custom program error: 0x([0-9a-f]+)/i);
    if (m) {
      const code = parseInt(m[1], 16);
      if (ERROR_BY_CODE.has(code)) return ERROR_BY_CODE.get(code)!;
      if (code === 1) return "토큰 잔액이 부족합니다 (상단 '테스트 USDC 받기'로 충전하세요)";
    }
  }
  const msg = all.join(" ");
  if (/User rejected|rejected the request/i.test(msg)) return "지갑에서 서명을 거절했습니다";
  if (/insufficient lamports|Attempt to debit an account but found no record of a prior credit/i.test(msg))
    return "Devnet SOL 이 부족합니다 (상단 'SOL 에어드롭' 또는 faucet.solana.com 이용)";
  if (/AccountNotInitialized|could not find account|0xbc4/i.test(msg))
    return "필요한 계정이 아직 생성되지 않았습니다 (프로그램이 Devnet 에 배포되었는지 확인)";
  return String((err as Error)?.message ?? err).slice(0, 300);
}
