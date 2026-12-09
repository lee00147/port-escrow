"use client";

import ApartmentRoundedIcon from "@mui/icons-material/ApartmentRounded";
import HandshakeRoundedIcon from "@mui/icons-material/HandshakeRounded";
import BadgeRoundedIcon from "@mui/icons-material/BadgeRounded";
import CampaignRoundedIcon from "@mui/icons-material/CampaignRounded";
import WarehouseRoundedIcon from "@mui/icons-material/WarehouseRounded";
import LocalShippingRoundedIcon from "@mui/icons-material/LocalShippingRounded";
import LockRoundedIcon from "@mui/icons-material/LockRounded";
import QrCode2RoundedIcon from "@mui/icons-material/QrCode2Rounded";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Container from "@mui/material/Container";
import Drawer from "@mui/material/Drawer";
import Skeleton from "@mui/material/Skeleton";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { PublicKey } from "@solana/web3.js";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState, type ReactNode } from "react";

import { PARTY_LABEL, buildCancelIxs, extrasOf, formatUsdc, isDefaultKey, jobSplit, parseKey, pctLabel, statusOf, totalFeeBps, type JobWithKey, type PartyKindKey } from "@/lib/escrow";
import { loadSecret } from "@/lib/secrets";
import { C, DISPLAY_FONT, MONO_FONT, brutal } from "@/lib/theme";
import { useAppState } from "./AppState";
import { AssignForm } from "./BrokerTab";
import { PageTop } from "./PageTop";
import { QrPanel } from "./QrPanel";
import { TxLink } from "./ui";
import { useAuth, useNameOf } from "./useAuth";
import { useEscrow } from "./useEscrow";
import { JobTicket } from "./JobTicket";
import { Coin, Sticker } from "./visual";

const PARTY_ICON: Record<PartyKindKey, ReactNode> = {
  plate: <BadgeRoundedIcon />,
  referral: <CampaignRoundedIcon />,
  carrier: <WarehouseRoundedIcon />,
};

const CANCEL = "일감 취소 및 환불";

/** 타임라인 한 칸: 왼쪽 레일(원 + 선) + 오른쪽 내용 */
function Stop({
  icon,
  role,
  name,
  wallet,
  line,
  holds,
  amount,
  holdText,
  me,
  last,
  railActive,
}: {
  icon: ReactNode;
  role: string;
  name?: string | null;
  wallet?: PublicKey | null;
  line: string;
  holds: boolean;
  amount?: string;
  holdText?: string;
  me?: boolean;
  last?: boolean;
  /** 이 칸 아래로 돈이 흘러갔는지 (레일 색) */
  railActive?: boolean;
}) {
  return (
    <Stack direction="row" spacing={1.75}>
      <Stack sx={{ alignItems: "center", width: 48, flexShrink: 0 }}>
        <Box
          sx={{
            width: 48,
            height: 48,
            borderRadius: "50%",
            display: "grid",
            placeItems: "center",
            border: `3px solid ${C.ink}`,
            bgcolor: holds ? C.blue : C.paper,
            boxShadow: holds ? `3px 3px 0 ${C.ink}` : "none",
            flexShrink: 0,
          }}
        >
          {icon}
        </Box>
        {!last && <Box sx={{ flex: 1, width: 4, minHeight: 28, my: 0.5, borderRadius: 2, bgcolor: railActive ? C.ink : "transparent", borderLeft: railActive ? "none" : `3px dashed ${C.ink}`, opacity: railActive ? 1 : 0.35 }} />}
      </Stack>
      <Box sx={{ flex: 1, minWidth: 0, pb: last ? 0 : 2.5, pt: 0.25 }}>
        <Stack direction="row" spacing={0.75} sx={{ alignItems: "center" }}>
          <Typography sx={{ fontFamily: DISPLAY_FONT, fontSize: "0.85rem", opacity: 0.6 }}>{role}</Typography>
          {me && <Box sx={{ px: 0.6, border: `2px solid ${C.ink}`, borderRadius: 1.5, fontFamily: DISPLAY_FONT, fontSize: "0.7rem", bgcolor: C.sky }}>나</Box>}
        </Stack>
        <Typography noWrap sx={{ fontWeight: 800, fontSize: "1.1rem", lineHeight: 1.3 }}>
          {name ?? (wallet ? <Box component="span" sx={{ fontFamily: MONO_FONT, fontSize: "0.9rem" }}>{wallet.toBase58().slice(0, 6)}…</Box> : "아직 없음")}
        </Typography>
        <Typography sx={{ fontWeight: 600, fontSize: "0.88rem", opacity: 0.75 }}>{line}</Typography>
        {holds && (
          <Box sx={{ mt: 1 }}>
            <Sticker bg={C.blue} rotate={-2} sx={{ fontSize: "0.95rem", py: 0.5, px: 1.25, gap: 0.75 }}>
              <Coin size={20} />
              {amount} USDC {holdText}
            </Sticker>
          </Box>
        )}
      </Box>
    </Stack>
  );
}

export function JobDetailSkeleton() {
  return (
    <Container maxWidth="sm" sx={{ pt: 1 }}>
      <Stack spacing={2}>
        <Skeleton variant="rounded" height={44} />
        <Skeleton variant="rounded" height={200} sx={{ borderRadius: "22px" }} />
        <Skeleton variant="rounded" height={380} />
      </Stack>
    </Container>
  );
}

/** /job?id=… : 일감 진행상황 — 원청 → 금고 → 중간업체 → 기사, 돈의 현재 위치 */
export default function JobDetail() {
  const params = useSearchParams();
  const id = params.get("id") ?? "";
  const autoQr = params.get("qr") === "1";
  const jobKey = useMemo(() => parseKey(id), [id]);

  const auth = useAuth();
  const nameOf = useNameOf();
  const { jobs, jobsLoading, devPreview, tick } = useAppState();
  const { program, connection, send, pending } = useEscrow();
  const [fetched, setFetched] = useState<JobWithKey | null>(null);
  const [notFound, setNotFound] = useState<string | null>(null);
  const [qrOpen, setQrOpen] = useState<boolean | null>(null);
  const [sig, setSig] = useState<string | null>(null);

  const listed = jobKey ? (jobs.find((j) => j.publicKey.equals(jobKey)) ?? null) : null;

  // 목록에 아직 없으면(방금 등록 등) 직접 조회
  useEffect(() => {
    if (!jobKey || listed || devPreview) return;
    let cancelled = false;
    program.account.jobEscrow
      .fetch(jobKey)
      .then((account) => !cancelled && setFetched({ publicKey: jobKey, account }))
      .catch(() => !cancelled && setNotFound(jobKey.toBase58()));
    return () => {
      cancelled = true;
    };
  }, [program, jobKey, listed, devPreview, tick]);

  const job = listed ?? (fetched && jobKey && fetched.publicKey.equals(jobKey) ? fetched : null);
  const status = job ? statusOf(job.account) : null;

  useEffect(() => {
    if (!jobKey || status !== "settled" || sig || devPreview) return;
    connection
      .getSignaturesForAddress(jobKey, { limit: 1 }, "confirmed")
      .then((s) => s[0] && setSig(s[0].signature))
      .catch(() => {});
  }, [connection, jobKey, status, sig, devPreview]);

  const back = auth.status === "ready" ? `/${auth.role}` : "/";
  if (!jobKey) return <Container maxWidth="sm" sx={{ pt: 2 }}><Alert severity="error">잘못된 일감 주소입니다.</Alert></Container>;
  const missing = devPreview ? !jobsLoading : notFound === jobKey.toBase58();
  if (!job) return missing ? <Container maxWidth="sm" sx={{ pt: 2 }}><Alert severity="info">일감을 찾을 수 없습니다.</Alert></Container> : <JobDetailSkeleton />;

  const a = job.account;
  const st = status!;
  const { broker: brokerCut, others, driver: driverCut } = jobSplit(a);
  const extras = extrasOf(a);
  const total = formatUsdc(a.totalAmount);
  const driver = isDefaultKey(a.driver) ? null : a.driver;
  const me = auth.status === "ready" ? auth.profile.wallet : null;
  const isMe = (k: PublicKey | null) => !!(me && k && me.equals(k));
  const pct = pctLabel(a.brokerFeeBps);
  const live = st === "deposited" || st === "assigned";
  const settled = st === "settled";

  const where = {
    deposited: "금고에 잠겨 있어요",
    assigned: "금고에 잠겨 있어요",
    settled: extras.length ? `중간 ${1 + extras.length}곳과 기사에게 한 번에 지급됐어요` : "중간업체와 기사에게 지급됐어요",
    cancelled: "원청에게 환불됐어요",
  }[st];
  const next = {
    deposited: "다음 단계 · 중간업체가 기사를 배차하면 운송이 시작돼요",
    assigned: "다음 단계 · 도착지에서 기사가 QR을 스캔하면 즉시 정산돼요",
    settled: null,
    cancelled: null,
  }[st];

  const secret = isMe(a.client) && live ? loadSecret(job.publicKey.toBase58()) : null;
  const qrVisible = !!secret && (qrOpen ?? autoQr);

  const canCancel = isMe(a.client) && st === "deposited";
  const hasBar = !!secret || canCancel;

  return (
    <Container maxWidth="sm" sx={{ pt: 1, pb: hasBar ? 2 : 8 }}>
      <Stack spacing={2.5}>
        <PageTop title="진행상황" fallback={back} />

        <JobTicket account={a} />

        {/* 돈의 위치 */}
        <Box sx={{ ...brutal(C.paper), borderRadius: "22px", boxShadow: `6px 6px 0 ${C.ink}`, p: 2 }}>
          <Typography sx={{ fontFamily: DISPLAY_FONT, fontSize: "0.9rem", opacity: 0.6 }}>지금 돈은</Typography>
          <Typography sx={{ fontFamily: DISPLAY_FONT, fontSize: "1.45rem", lineHeight: 1.3, mb: next ? 0.5 : 2.25 }}>{where}</Typography>
          {next && <Typography sx={{ fontWeight: 700, fontSize: "0.85rem", mb: 2.25, opacity: 0.75 }}>{next}</Typography>}

          <Stop
            icon={<ApartmentRoundedIcon />}
            role="원청"
            name={nameOf(a.client)}
            wallet={a.client}
            me={isMe(a.client)}
            line={st === "cancelled" ? "배차 전에 취소" : `${total} USDC를 금고에 예치`}
            holds={st === "cancelled"}
            amount={total}
            holdText="환불 받음"
            railActive={st !== "cancelled"}
          />
          <Stop
            icon={<LockRoundedIcon />}
            role="금고 · 에스크로"
            name="스마트 컨트랙트 금고"
            line={live ? "원청·중간업체 누구도 출금할 수 없어요" : "비어 있음 · 종료"}
            holds={live}
            amount={total}
            holdText="보관 중"
            railActive={settled}
          />
          <Stop
            icon={<HandshakeRoundedIcon />}
            role="중간업체"
            name={nameOf(a.broker)}
            wallet={a.broker}
            me={isMe(a.broker)}
            line={st === "deposited" ? "기사 배차 전" : st === "cancelled" ? "—" : `배차 · 수수료 ${pct} · ${formatUsdc(brokerCut)} USDC${settled ? "" : " 예정"}`}
            holds={settled && !brokerCut.isZero()}
            amount={formatUsdc(brokerCut)}
            holdText="받음"
            railActive={settled}
          />
          {extras.map((p, i) => (
            <Stop
              key={p.wallet.toBase58()}
              icon={PARTY_ICON[p.kind]}
              role={PARTY_LABEL[p.kind]}
              name={nameOf(p.wallet)}
              wallet={p.wallet}
              me={isMe(p.wallet)}
              line={`수수료 ${pctLabel(p.feeBps)} · ${formatUsdc(others[i])} USDC${settled ? "" : " 예정"}`}
              holds={settled && !others[i].isZero()}
              amount={formatUsdc(others[i])}
              holdText="받음"
              railActive={settled}
            />
          ))}
          {extras.length > 0 && st !== "cancelled" && (
            <Typography sx={{ fontWeight: 800, fontSize: "0.82rem", ml: 7, mb: 1.25, px: 1, py: 0.25, display: "inline-block", border: `2px solid ${C.ink}`, borderRadius: "8px", bgcolor: C.skyLight }}>
              중간 {1 + extras.length}곳 합계 {pctLabel(totalFeeBps(a))} · 최대 10%
            </Typography>
          )}
          <Stop
            icon={<LocalShippingRoundedIcon />}
            role="기사"
            name={driver ? nameOf(driver) : null}
            wallet={driver}
            me={isMe(driver)}
            line={st === "deposited" ? "배차 대기 중" : st === "cancelled" ? "—" : `운임 ${formatUsdc(driverCut)} USDC${settled ? "" : " 예정 · 도착 인증 대기"}`}
            holds={settled}
            amount={formatUsdc(driverCut)}
            holdText="받음"
            last
          />
          {sig && (
            <Box sx={{ mt: 2, pt: 1.5, borderTop: `2px solid ${C.ink}` }}>
              <TxLink sig={sig} />
            </Box>
          )}
        </Box>

        {/* 중간업체: 배차 */}
        {isMe(a.broker) && st === "deposited" && (
          <Box>
            <Typography variant="h5" component="h2" sx={{ mb: 1.25 }}>기사 배차</Typography>
            <AssignForm job={job} />
          </Box>
        )}
        {isMe(driver) && st === "assigned" && <Alert severity="info">도착지에서 원청이 보여주는 QR을 스캔하면 바로 정산돼요.</Alert>}
      </Stack>

      {/* 하단 고정 액션 (원청) */}
      {hasBar && (
        <Box sx={{ position: "sticky", bottom: 0, mt: 3, pt: 1.5, pb: "max(16px, env(safe-area-inset-bottom))", bgcolor: C.page, zIndex: 5 }}>
          <Stack direction="row" spacing={1.25}>
            {canCancel && (
              <Button variant="outlined" size="large" loading={pending === CANCEL} onClick={() => send(CANCEL, () => buildCancelIxs(program, job))} sx={{ height: 56, flex: secret ? "0 0 auto" : 1 }}>
                취소·환불
              </Button>
            )}
            {secret && (
              <Button size="large" fullWidth startIcon={<QrCode2RoundedIcon />} onClick={() => setQrOpen(true)} sx={{ height: 56 }}>
                도착 QR 보기
              </Button>
            )}
          </Stack>
        </Box>
      )}

      {secret && (
        <Drawer
          anchor="bottom"
          open={qrVisible}
          onClose={() => setQrOpen(false)}
          slotProps={{ paper: { sx: { bgcolor: "transparent", boxShadow: "none", maxWidth: 560, mx: "auto", width: "100%", p: 2, pb: "max(16px, env(safe-area-inset-bottom))" } } }}
        >
          <QrPanel job={job.publicKey.toBase58()} secret={secret} onClose={() => setQrOpen(false)} />
        </Drawer>
      )}
    </Container>
  );
}
