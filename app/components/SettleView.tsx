"use client";

import AccountBalanceWalletRoundedIcon from "@mui/icons-material/AccountBalanceWalletRounded";
import CheckRoundedIcon from "@mui/icons-material/CheckRounded";
import LockRoundedIcon from "@mui/icons-material/LockRounded";
import WarningAmberRoundedIcon from "@mui/icons-material/WarningAmberRounded";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Skeleton from "@mui/material/Skeleton";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { WalletReadyState } from "@solana/wallet-adapter-base";
import { useWallet } from "@solana/wallet-adapter-react";
import { useWalletModal } from "@solana/wallet-adapter-react-ui";
import NextLink from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState, type ReactNode } from "react";

import { PARTY_LABEL, buildSettleIxs, extrasOf, formatUsdc, isDefaultKey, jobSplit, parseKey, pctLabel, secretMatches, statusOf, totalFeeBps, type JobWithKey } from "@/lib/escrow";
import { C, DISPLAY_FONT, brutal } from "@/lib/theme";
import { useMounted } from "@/lib/useMounted";
import { useAppState } from "./AppState";
import { JobTicket } from "./JobTicket";
import { TxLink } from "./ui";
import { useNameOf } from "./useAuth";
import { useEscrow } from "./useEscrow";
import { Sticker } from "./visual";

const SETTLE = "도착 인증 및 즉시 정산";
const box = { ...brutal(C.paper), borderRadius: "22px", boxShadow: `6px 6px 0 ${C.ink}`, p: 2.25 } as const;

export function SettleSkeleton() {
  return (
    <Stack spacing={2.5}>
      <Skeleton variant="rounded" height={44} />
      <Skeleton variant="rounded" height={230} sx={{ borderRadius: "22px" }} />
      <Skeleton variant="rounded" height={200} sx={{ borderRadius: "22px" }} />
    </Stack>
  );
}

/** 금액 행: 이름은 아래 작은 글씨 */
function Row({ k, amount, who, strong }: { k: string; amount: ReactNode; who?: ReactNode; strong?: boolean }) {
  return (
    <Stack direction="row" sx={{ py: 1, alignItems: "center", justifyContent: "space-between", borderTop: `2px solid ${C.ink}`, "&:first-of-type": { borderTop: "none" } }}>
      <Typography sx={{ fontWeight: 700, opacity: 0.7 }}>{k}</Typography>
      <Box sx={{ textAlign: "right" }}>
        <Typography sx={{ fontFamily: strong ? DISPLAY_FONT : undefined, fontWeight: 800, fontSize: strong ? "1.15rem" : "0.95rem" }}>{amount}</Typography>
        {who && <Typography sx={{ fontWeight: 600, fontSize: "0.8rem", opacity: 0.7 }}>{who}</Typography>}
      </Box>
    </Stack>
  );
}

/** /settle?jobId=…&secret=… : 기사가 도착 QR 을 스캔하면 열리는 정산 화면 */
export default function SettleView() {
  const params = useSearchParams();
  const jobId = params.get("jobId") ?? "";
  const secret = params.get("secret") ?? "";
  const jobKey = useMemo(() => parseKey(jobId), [jobId]);

  const { program, publicKey, send, pending, connection } = useEscrow();
  const { tick, selectJob, devPreview, jobs } = useAppState();
  const nameOf = useNameOf();
  const { wallets, connecting } = useWallet();
  const { setVisible } = useWalletModal();
  const [job, setJob] = useState<JobWithKey | null>(null);
  const [loadErr, setLoadErr] = useState<string | null>(null);
  const [sig, setSig] = useState<string | null>(null);
  const mounted = useMounted();
  const href = mounted ? window.location.href : "";

  useEffect(() => {
    if (jobKey) selectJob(jobKey.toBase58());
  }, [jobKey, selectJob]);

  useEffect(() => {
    if (!jobKey || devPreview) return;
    let cancelled = false;
    program.account.jobEscrow
      .fetch(jobKey)
      .then((account) => {
        if (cancelled) return;
        setJob({ publicKey: jobKey, account });
        setLoadErr(null);
      })
      .catch(() => !cancelled && setLoadErr("일감을 찾을 수 없어요. QR을 다시 확인하세요."));
    return () => {
      cancelled = true;
    };
  }, [program, jobKey, tick, devPreview]);
  const shown = devPreview ? (jobs.find((j) => jobKey && j.publicKey.equals(jobKey)) ?? null) : job;

  // 이미 정산된 일감이면 마지막 트랜잭션을 영수증 링크로 표시
  const status = shown ? statusOf(shown.account) : null;
  useEffect(() => {
    if (!jobKey || status !== "settled" || sig || devPreview) return;
    connection
      .getSignaturesForAddress(jobKey, { limit: 1 }, "confirmed")
      .then((s) => s[0] && setSig(s[0].signature))
      .catch(() => {});
  }, [connection, jobKey, status, sig, devPreview]);

  if (!jobKey || !secret) {
    return (
      <Box sx={box}>
        <Typography sx={{ fontFamily: DISPLAY_FONT, fontSize: "1.3rem", mb: 2 }}>잘못된 정산 링크예요</Typography>
        <Button component={NextLink} href="/" fullWidth>
          홈으로
        </Button>
      </Box>
    );
  }
  if (loadErr && !devPreview) return <Alert severity="error">{loadErr}</Alert>;
  if (!shown) return devPreview ? <Alert severity="info">미리보기 데이터에 없는 일감이에요.</Alert> : <SettleSkeleton />;

  const a = shown.account;
  const { broker, others, driver } = jobSplit(a);
  const extras = extrasOf(a);
  const validSecret = secretMatches(secret, a);
  const assignedDriver = isDefaultKey(a.driver) ? null : a.driver;
  const isDriver = !!(publicKey && assignedDriver && publicKey.equals(assignedDriver));
  const noWallet = !wallets.some((w) => w.readyState === WalletReadyState.Installed || w.readyState === WalletReadyState.Loadable);
  const feePct = totalFeeBps(a) / 100;
  const settled = status === "settled";

  const settle = async () => {
    const s = await send(SETTLE, () => buildSettleIxs(program, shown, publicKey!, secret));
    if (s) setSig(s);
  };

  const blocker = !validSecret
    ? "QR이 이 일감과 맞지 않아요. 원청에게 다시 받아주세요."
    : status === "deposited"
      ? "아직 배차 전이에요."
      : status === "cancelled"
        ? "취소된 일감이에요."
        : publicKey && !isDriver
          ? "이 일감에 배정된 기사 지갑이 아니에요."
          : null;

  return (
    <>
      <Stack spacing={2.5}>
        <Stack direction="row" sx={{ alignItems: "center" }}>
          <Typography variant="h4" component="h1" sx={{ fontSize: "1.9rem", flex: 1 }}>
            도착 인증
          </Typography>
          <Sticker bg={validSecret ? C.sky : "#FFD6DD"} rotate={3}>
            {validSecret ? "✓ QR 확인됨" : "✕ QR 불일치"}
          </Sticker>
        </Stack>

        <JobTicket
          account={a}
          amountLabel={settled ? "받은 운임" : "내가 받을 운임"}
          amount={formatUsdc(driver)}
          footerRight={
            <Stack sx={{ alignItems: "flex-end" }}>
              <Typography sx={{ fontWeight: 700, fontSize: "0.75rem", opacity: 0.6 }}>총 {formatUsdc(a.totalAmount)} USDC</Typography>
              <Typography sx={{ fontWeight: 700, fontSize: "0.75rem", opacity: 0.6 }}>수수료 합계 {feePct}%</Typography>
            </Stack>
          }
        />

        {settled ? (
          <Box sx={{ ...box, position: "relative", pt: 3 }}>
            <Box sx={{ position: "absolute", top: -18, right: 16 }}>
              <Sticker bg={C.blue} rotate={-6} sx={{ fontSize: "1.1rem", px: 1.5, py: 0.5 }}>
                <CheckRoundedIcon sx={{ fontSize: 20 }} /> 정산 완료
              </Sticker>
            </Box>
            <Typography sx={{ fontFamily: DISPLAY_FONT, fontSize: "1.25rem", mb: 1 }}>영수증</Typography>
            <Box>
              <Row k="기사 입금" amount={`${formatUsdc(driver)} USDC`} who={nameOf(a.driver) ?? "기사"} strong />
              <Row k="배차 중간업체 입금" amount={`${formatUsdc(broker)} USDC`} who={nameOf(a.broker) ?? "중간업체"} />
              {extras.map((p, i) => (
                <Row key={p.wallet.toBase58()} k={`${PARTY_LABEL[p.kind]} 입금`} amount={`${formatUsdc(others[i])} USDC`} who={nameOf(p.wallet) ?? PARTY_LABEL[p.kind]} />
              ))}
              <Row k="금고" amount="0 USDC · 종료" />
              <Row k="정산 시각" amount={new Date(a.settledAt.toNumber() * 1000).toLocaleString("ko-KR")} />
            </Box>
            <Stack direction="row" sx={{ mt: 1.5, pt: 1.5, borderTop: `2px dashed ${C.ink}`, alignItems: "center", justifyContent: "space-between" }}>
              {sig ? <TxLink sig={sig} /> : <Typography sx={{ fontWeight: 700, opacity: 0.6 }}>{devPreview ? "미리보기" : "트랜잭션 조회 중…"}</Typography>}
              <Button component={NextLink} href="/driver" variant="outlined" size="small">
                대시보드
              </Button>
            </Stack>
          </Box>
        ) : (
          <Box sx={box}>
            <Typography sx={{ fontFamily: DISPLAY_FONT, fontSize: "1.15rem", mb: 1.5 }}>이렇게 나눠 받아요</Typography>
            <Stack direction="row" sx={{ height: 36, border: `3px solid ${C.ink}`, borderRadius: "10px", overflow: "hidden" }}>
              {feePct > 0 && <Box sx={{ width: `${feePct}%`, bgcolor: C.sky, borderRight: `3px solid ${C.ink}` }} />}
              <Box sx={{ flex: 1, bgcolor: C.blue, display: "grid", placeItems: "center", fontFamily: DISPLAY_FONT, fontSize: "0.85rem" }}>기사 {(100 - feePct).toFixed(1)}%</Box>
            </Stack>
            <Box sx={{ mt: 1.5 }}>
              <Row k="기사" amount={`${formatUsdc(driver)} USDC`} who={assignedDriver ? (nameOf(assignedDriver) ?? "기사") : "미배정"} strong />
              <Row k={`배차 수수료 ${pctLabel(a.brokerFeeBps)}`} amount={`${formatUsdc(broker)} USDC`} who={nameOf(a.broker) ?? "중간업체"} />
              {extras.map((p, i) => (
                <Row key={p.wallet.toBase58()} k={`${PARTY_LABEL[p.kind]} ${pctLabel(p.feeBps)}`} amount={`${formatUsdc(others[i])} USDC`} who={nameOf(p.wallet) ?? PARTY_LABEL[p.kind]} />
              ))}
            </Box>
            <Stack direction="row" spacing={1} sx={{ mt: 1.5, pt: 1.5, borderTop: `2px dashed ${C.ink}`, alignItems: "flex-start" }}>
              <LockRoundedIcon sx={{ fontSize: 18, mt: 0.2 }} />
              <Typography sx={{ fontSize: "0.82rem", fontWeight: 700, opacity: 0.75 }}>
                운임은 지금 금고에 잠겨 있어요. 인증하면 한 번의 트랜잭션으로 두 지갑에 바로 입금돼요.
              </Typography>
            </Stack>
          </Box>
        )}
      </Stack>

      {!settled && (
        <Box sx={{ position: "sticky", bottom: 0, mt: 3, pt: 1.5, pb: "max(16px, env(safe-area-inset-bottom))", bgcolor: C.page, zIndex: 5 }}>
          <Stack spacing={1.25}>
            {blocker && (
              <Stack direction="row" spacing={1} sx={{ ...brutal("#FFF3C4"), boxShadow: "none", borderRadius: "12px", px: 1.5, py: 1, alignItems: "center" }}>
                <WarningAmberRoundedIcon sx={{ fontSize: 20 }} />
                <Typography sx={{ fontWeight: 700, fontSize: "0.9rem" }}>{blocker}</Typography>
              </Stack>
            )}
            {!publicKey ? (
              <>
                <Button size="large" fullWidth startIcon={<AccountBalanceWalletRoundedIcon />} onClick={() => setVisible(true)} loading={connecting} sx={{ height: 58, fontSize: "1.15rem" }}>
                  기사 지갑 연결
                </Button>
                {noWallet && href && (
                  <Stack direction="row" spacing={1}>
                    <Button fullWidth variant="outlined" size="small" href={`https://phantom.app/ul/browse/${encodeURIComponent(href)}?ref=${encodeURIComponent(new URL(href).origin)}`}>
                      Phantom 앱으로 열기
                    </Button>
                    <Button fullWidth variant="outlined" size="small" href={`https://solflare.com/ul/v1/browse/${encodeURIComponent(href)}?ref=${encodeURIComponent(new URL(href).origin)}`}>
                      Solflare 앱으로 열기
                    </Button>
                  </Stack>
                )}
              </>
            ) : (
              <Button size="large" fullWidth disabled={!!blocker} loading={pending === SETTLE} onClick={settle} sx={{ height: 58, fontSize: "1.15rem" }}>
                도착 인증하고 {formatUsdc(driver)} USDC 받기
              </Button>
            )}
          </Stack>
        </Box>
      )}
    </>
  );
}
