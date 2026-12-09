"use client";

import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import Box from "@mui/material/Box";
import ButtonBase from "@mui/material/ButtonBase";
import Container from "@mui/material/Container";
import Typography from "@mui/material/Typography";
import Skeleton from "@mui/material/Skeleton";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import type { PublicKey } from "@solana/web3.js";
import NextLink from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { DEV_TOOLS } from "@/lib/devMock";
import { DEFAULT_ROUTE, ata, buildCreateJobIxs, formatUsdc, generateSecret, hashSecret, newJobId, parseUsdc } from "@/lib/escrow";
import { saveSecret } from "@/lib/secrets";
import { C, DISPLAY_FONT, brutal } from "@/lib/theme";
import { PageTop } from "./PageTop";
import { ProfilePicker } from "./ProfilePicker";
import { useAuth } from "./useAuth";
import { useEscrow } from "./useEscrow";
import { useTokenBalances } from "./useBalances";
import { Coin } from "./visual";

const [DEFAULT_FROM, DEFAULT_TO] = DEFAULT_ROUTE.split(" → ");
const CREATE = "금고 예치 및 일감 등록";

/** /client/new : 일감 추가 (원청 전용) */
export function NewJobView() {
  const auth = useAuth();
  const router = useRouter();
  const { program, publicKey, send, pending } = useEscrow();
  const [from, setFrom] = useState(DEFAULT_FROM);
  const [to, setTo] = useState(DEFAULT_TO);
  const [broker, setBroker] = useState<PublicKey | null>(null);
  const [amount, setAmount] = useState("500");
  const [myUsdc] = useTokenBalances([publicKey ? ata(publicKey) : null]);

  if (auth.status === "loading") return <Container maxWidth="sm" sx={{ pt: 2 }}><Skeleton variant="rounded" height={420} /></Container>;
  if (auth.status !== "ready" || auth.role !== "client") {
    return (
      <Container maxWidth="sm" sx={{ pt: 2 }}>
        <Stack spacing={2}>
          <Alert severity="warning">원청으로 로그인해야 일감을 등록할 수 있습니다.</Alert>
          <Button component={NextLink} href="/client/login">원청 로그인</Button>
        </Stack>
      </Container>
    );
  }

  const total = parseUsdc(amount);
  const route = `${from.trim()} → ${to.trim()}`;
  const routeTooLong = new TextEncoder().encode(route).length > 128;
  const insufficient = total !== null && myUsdc !== null && BigInt(total.toString()) > myUsdc;
  const canSubmit = !!publicKey && !!broker && !!total && !routeTooLong && !insufficient && !!from.trim() && !!to.trim();

  const create = async () => {
    if (!publicKey || !broker || !total) return;
    // 1회용 비밀값 생성 → SHA-256 해시만 온체인에 저장
    const secret = generateSecret();
    const jobId = newJobId();
    let jobKey = "";
    const sig = await send(CREATE, async () => {
      const { job, ixs } = await buildCreateJobIxs(program, { client: publicKey, broker, jobId, totalAmount: total, secretHash: hashSecret(secret), route });
      jobKey = job.toBase58();
      return ixs;
    });
    if (sig && jobKey) {
      saveSecret(jobKey, secret);
      router.replace(`/job?id=${jobKey}&qr=1`);
    }
  };

  const addAmount = (n: number) => {
    const cur = parseUsdc(amount);
    const next = (cur ? Number(cur.toString()) / 1_000_000 : 0) + n;
    setAmount(String(next));
  };

  const card = { ...brutal(C.paper), borderRadius: "20px", boxShadow: `5px 5px 0 ${C.ink}`, p: 2 } as const;
  const label = (t: string) => <Typography sx={{ fontFamily: DISPLAY_FONT, fontSize: "1.05rem", mb: 1.5 }}>{t}</Typography>;

  return (
    <Container maxWidth="sm" sx={{ pt: 1 }}>
      <Stack spacing={2.5}>
        <PageTop title="새 일감" fallback="/client" />

        {/* 운송 구간: 출발 ○ ┆ ● 도착 */}
        <Box sx={card}>
          {label("운송 구간")}
          <Stack direction="row" spacing={1.5}>
            <Stack sx={{ alignItems: "center", pt: 2.1, pb: 2.1 }}>
              <Box sx={{ width: 14, height: 14, borderRadius: "50%", border: `3px solid ${C.ink}`, bgcolor: C.paper }} />
              <Box sx={{ flex: 1, borderLeft: `3px dashed ${C.ink}`, my: 0.5 }} />
              <Box sx={{ width: 14, height: 14, borderRadius: "50%", border: `3px solid ${C.ink}`, bgcolor: C.blue }} />
            </Stack>
            <Stack spacing={1.5} sx={{ flex: 1, minWidth: 0 }}>
              <TextField size="small" label="출발지" value={from} onChange={(e) => setFrom(e.target.value)} />
              <TextField size="small" label="도착지" value={to} onChange={(e) => setTo(e.target.value)} error={routeTooLong} helperText={routeTooLong ? "구간이 너무 길어요 (한글 약 40자)" : undefined} />
            </Stack>
          </Stack>
        </Box>

        <Box sx={card}>
          {label("중간업체")}
          <ProfilePicker role="broker" label="중간업체 검색" onChange={setBroker} />
        </Box>

        {/* 운임: 큰 숫자 입력 */}
        <Box sx={card}>
          {label("운임")}
          <Stack direction="row" sx={{ alignItems: "baseline", borderBottom: `3px solid ${insufficient || (!!amount && !total) ? "#E0002B" : C.ink}`, pb: 0.5 }}>
            <Box
              component="input"
              inputMode="decimal"
              value={amount}
              onChange={(e: React.ChangeEvent<HTMLInputElement>) => setAmount(e.target.value)}
              aria-label="총 운임"
              sx={{ flex: 1, minWidth: 0, border: "none", outline: "none", bgcolor: "transparent", fontFamily: DISPLAY_FONT, fontSize: "2.6rem", color: C.ink, p: 0 }}
            />
            <Typography sx={{ fontFamily: DISPLAY_FONT, fontSize: "1.2rem" }}>USDC</Typography>
          </Stack>
          <Stack direction="row" spacing={1} sx={{ mt: 1.5, alignItems: "center" }}>
            {[100, 500, 1000].map((n) => (
              <ButtonBase key={n} onClick={() => addAmount(n)} sx={{ ...brutal(C.skyLight, true), boxShadow: "none", "&:hover": { boxShadow: `inset 0 0 0 2px ${C.ink}` }, px: 1.25, height: 32, borderRadius: "10px", fontFamily: DISPLAY_FONT, fontSize: "0.85rem" }}>
                +{n.toLocaleString()}
              </ButtonBase>
            ))}
            <Typography sx={{ ml: "auto !important", fontWeight: 700, fontSize: "0.8rem", color: insufficient ? "error.main" : C.muted }}>
              {insufficient ? `잔액 부족${DEV_TOOLS ? " · DEV 도구에서 받기" : ""}` : `잔액 ${myUsdc === null ? "—" : formatUsdc(myUsdc)}`}
            </Typography>
          </Stack>
        </Box>

        {total && broker && !insufficient && (
          <Stack direction="row" spacing={1.25} sx={{ alignItems: "center", px: 0.5 }}>
            <Coin size={26} />
            <Typography sx={{ fontWeight: 700, fontSize: "0.9rem" }}>
              등록하면 {formatUsdc(total)} USDC가 금고에 잠기고 도착 QR이 발급돼요.
            </Typography>
          </Stack>
        )}
      </Stack>

      <Box sx={{ position: "sticky", bottom: 0, mt: 3, pt: 1.5, pb: "max(16px, env(safe-area-inset-bottom))", bgcolor: C.page, zIndex: 5 }}>
        <Button size="large" fullWidth sx={{ height: 58, fontSize: "1.2rem" }} onClick={create} disabled={!canSubmit} loading={pending === CREATE}>
          금고에 예치하고 등록
        </Button>
      </Box>
    </Container>
  );
}
