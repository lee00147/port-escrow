"use client";

import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import ButtonBase from "@mui/material/ButtonBase";
import Collapse from "@mui/material/Collapse";
import Container from "@mui/material/Container";
import Skeleton from "@mui/material/Skeleton";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import NextLink from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";

import { ROLE_LABEL, formatUsdc, jobSplit, statusOf, type JobWithKey, type RoleKey } from "@/lib/escrow";
import { C, DISPLAY_FONT, brutal } from "@/lib/theme";
import { useAppState } from "./AppState";
import { DriverLinkOpener } from "./DriverTab";
import { JobList, PlusButton } from "./JobList";
import { useAuth } from "./useAuth";
import { ContainerArt, Sticker, TruckArt } from "./visual";

type Filter = "live" | "done" | "all";
const isLive = (j: JobWithKey) => ["deposited", "assigned"].includes(statusOf(j.account));
const sum = (xs: bigint[]) => xs.reduce((a, b) => a + b, 0n);
const big = (b: { toString(): string }) => BigInt(b.toString());

/** 역할별 핵심 숫자 */
function heroOf(role: RoleKey, jobs: JobWithKey[]) {
  const by = (s: string) => jobs.filter((j) => statusOf(j.account) === s);
  if (role === "client")
    return {
      label: "금고에 잠긴 운임",
      value: `${formatUsdc(sum(jobs.filter(isLive).map((j) => big(j.account.totalAmount))))}`,
      unit: "USDC",
      chips: [`진행 중 ${jobs.filter(isLive).length}건`, `정산 완료 ${by("settled").length}건`],
    };
  if (role === "broker")
    return {
      label: "배차를 기다리는 일감",
      value: `${by("deposited").length}`,
      unit: "건",
      chips: [`받은 수수료 ${formatUsdc(sum(by("settled").map((j) => big(jobSplit(j.account).broker))))} USDC`, `운행 중 ${by("assigned").length}건`],
    };
  return {
    label: "받을 예정 운임",
    value: `${formatUsdc(sum(by("assigned").map((j) => big(jobSplit(j.account).driver))))}`,
    unit: "USDC",
    chips: [`누적 수령 ${formatUsdc(sum(by("settled").map((j) => big(jobSplit(j.account).driver))))} USDC`, `운행 중 ${by("assigned").length}건`],
  };
}

function Segmented({ value, onChange, counts }: { value: Filter; onChange: (f: Filter) => void; counts: Record<Filter, number> }) {
  const items: [Filter, string][] = [["live", "진행 중"], ["done", "완료"], ["all", "전체"]];
  return (
    <Stack direction="row" sx={{ ...brutal(C.paper), boxShadow: "none", borderRadius: "14px", p: 0.5, gap: 0.5 }}>
      {items.map(([k, label]) => {
        const on = value === k;
        return (
          <ButtonBase
            key={k}
            onClick={() => onChange(k)}
            sx={{
              flex: 1,
              height: 38,
              borderRadius: "10px",
              fontFamily: DISPLAY_FONT,
              fontSize: "0.95rem",
              gap: 0.75,
              bgcolor: on ? C.ink : "transparent",
              color: on ? C.paper : C.ink,
              "&:hover": { boxShadow: on ? "none" : `inset 0 0 0 2px ${C.ink}` },
            }}
          >
            {label}
            <Box component="span" sx={{ fontSize: "0.75rem", px: 0.6, borderRadius: 1, bgcolor: on ? C.blue : C.skyLight, color: C.ink }}>{counts[k]}</Box>
          </ButtonBase>
        );
      })}
    </Stack>
  );
}

export default function RoleDashboard({ role }: { role: RoleKey }) {
  const auth = useAuth();
  const router = useRouter();
  const { jobs, jobsError, devPreview, setDevPreview } = useAppState();
  const [filter, setFilter] = useState<Filter>("all");
  const [linkOpen, setLinkOpen] = useState(false);

  // 미리보기 중 다른 역할의 대시보드로 이동하면 그 역할로 전환
  useEffect(() => {
    if (devPreview && devPreview !== role) setDevPreview(role);
  }, [devPreview, role, setDevPreview]);

  // 비로그인 → 로그인, 미가입 → 회원가입
  useEffect(() => {
    if (auth.status === "disconnected") router.replace(`/${role}/login`);
    if (auth.status === "unregistered") router.replace(`/${role}/signup`);
  }, [auth.status, role, router]);

  const me = auth.status === "ready" ? auth.profile.wallet : null;
  const myJobs = useMemo(() => {
    if (!me) return [];
    return jobs.filter((j) => (role === "client" ? j.account.client : role === "broker" ? j.account.broker : j.account.driver).equals(me));
  }, [jobs, me, role]);

  if (auth.status !== "ready") {
    return (
      <Container maxWidth="sm" sx={{ pt: 1 }}>
        <Stack spacing={2.5}>
          <Skeleton variant="rounded" height={190} sx={{ borderRadius: "22px" }} />
          <Skeleton variant="rounded" height={48} />
          <Skeleton variant="rounded" height={300} />
        </Stack>
      </Container>
    );
  }

  if (auth.role !== role) {
    return (
      <Container maxWidth="sm" sx={{ pt: 2 }}>
        <Stack spacing={2.5}>
          <Alert severity="warning">이 지갑은 {ROLE_LABEL[auth.role]}(으)로 가입되어 있습니다.</Alert>
          <Button component={NextLink} href={`/${auth.role}`} size="large">
            {ROLE_LABEL[auth.role]} 대시보드로
          </Button>
        </Stack>
      </Container>
    );
  }

  // 역할마다 "내가 당사자인 일감"만 표시 (중간업체 = job.broker 가 내 지갑인 일감)
  const base = myJobs;
  const counts = { live: base.filter(isLive).length, done: base.filter((j) => !isLive(j)).length, all: base.length };
  const shown = filter === "all" ? base : base.filter((j) => (filter === "live" ? isLive(j) : !isLive(j)));
  const hero = heroOf(role, myJobs);

  return (
    <Container maxWidth="sm" sx={{ pt: 1, pb: 10 }}>
      <Stack spacing={2.5}>
        {/* 히어로: 역할별 핵심 숫자 */}
        <Box sx={{ ...brutal(C.blue), borderRadius: "22px", boxShadow: `6px 6px 0 ${C.ink}`, p: 2.25, position: "relative", overflow: "hidden" }}>
          <Box sx={{ position: "absolute", right: -8, bottom: -10, opacity: 0.95 }}>
            {role === "driver" ? <TruckArt width={132} /> : <ContainerArt width={128} />}
          </Box>
          <Stack spacing={1.25} sx={{ position: "relative", pr: { xs: 10, sm: 14 } }}>
            <Stack direction="row" spacing={1} sx={{ alignItems: "center", flexWrap: "wrap" }} useFlexGap>
              <Sticker rotate={-4}>{ROLE_LABEL[role]}</Sticker>
              {devPreview && <Sticker bg={C.ink} rotate={2} sx={{ color: C.paper }}>미리보기</Sticker>}
            </Stack>
            <Typography sx={{ fontFamily: DISPLAY_FONT, fontSize: "1.45rem", lineHeight: 1.25 }}>{auth.profile.name}님</Typography>
            <Box>
              <Typography sx={{ fontWeight: 700, fontSize: "0.9rem" }}>{hero.label}</Typography>
              <Typography sx={{ fontFamily: DISPLAY_FONT, fontSize: "2.6rem", lineHeight: 1.05 }}>
                {hero.value}
                <Typography component="span" sx={{ fontFamily: DISPLAY_FONT, fontSize: "1rem", ml: 0.75 }}>{hero.unit}</Typography>
              </Typography>
            </Box>
            <Stack direction="row" spacing={0.75} useFlexGap sx={{ flexWrap: "wrap" }}>
              {hero.chips.map((c) => (
                <Box key={c} sx={{ px: 1, py: 0.25, bgcolor: C.paper, border: `2px solid ${C.ink}`, borderRadius: "8px", fontWeight: 800, fontSize: "0.78rem" }}>{c}</Box>
              ))}
            </Stack>
          </Stack>
        </Box>

        {role === "broker" && (
          <Stack direction="row" spacing={1} sx={{ alignItems: "center", px: 0.5 }}>
            <Box sx={{ width: 10, height: 10, borderRadius: "50%", bgcolor: "#FF5C7A", border: `2px solid ${C.ink}` }} />
            <Typography sx={{ fontWeight: 700, fontSize: "0.85rem" }}>출금 권한 없음 — 배차와 수수료만 정해요 (중간 단계 합계 최대 10%)</Typography>
          </Stack>
        )}

        {jobsError && <Alert severity="error">일감 조회 실패: {jobsError}</Alert>}

        <Stack direction="row" spacing={1.5} sx={{ alignItems: "center" }}>
          <Typography variant="h5" component="h2" sx={{ flex: 1 }}>일감</Typography>
          {role === "client" && <PlusButton href="/client/new" label="일감 추가" />}
        </Stack>

        <Segmented value={filter} onChange={setFilter} counts={counts} />

        <JobList
          jobs={shown}
          empty={
            base.length === 0
              ? role === "client"
                ? "＋ 새 일감으로 첫 운송을 등록해 보세요"
                : "아직 배정된 일감이 없어요"
              : "이 조건의 일감이 없어요"
          }
        />

        {role === "driver" && (
          <Box>
            <ButtonBase onClick={() => setLinkOpen((v) => !v)} sx={{ fontWeight: 700, textDecoration: "underline", px: 0.5 }}>
              QR 스캔이 안 되나요? 정산 링크로 열기
            </ButtonBase>
            <Collapse in={linkOpen}>
              <Box sx={{ pt: 1.5 }}>
                <DriverLinkOpener />
              </Box>
            </Collapse>
          </Box>
        )}
      </Stack>
    </Container>
  );
}
