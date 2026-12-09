"use client";

import AccountBalanceWalletRoundedIcon from "@mui/icons-material/AccountBalanceWalletRounded";
import ArrowForwardRoundedIcon from "@mui/icons-material/ArrowForwardRounded";
import CheckRoundedIcon from "@mui/icons-material/CheckRounded";
import LockRoundedIcon from "@mui/icons-material/LockRounded";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import CircularProgress from "@mui/material/CircularProgress";
import Container from "@mui/material/Container";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { useWallet } from "@solana/wallet-adapter-react";
import { useWalletModal } from "@solana/wallet-adapter-react-ui";
import { LAMPORTS_PER_SOL } from "@solana/web3.js";
import NextLink from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";

import { DEV_TOOLS } from "@/lib/devMock";
import { ROLE_LABEL, buildRegisterIxs, shortKey, type RoleKey } from "@/lib/escrow";
import { C, DISPLAY_FONT, MONO_FONT, brutal } from "@/lib/theme";
import { useAirdrop } from "./DevnetTools";
import { useAuth } from "./useAuth";
import { useEscrow } from "./useEscrow";
import { useSolBalance } from "./useBalances";
import { ContainerArt, HeroBlock, Sticker, TruckArt } from "./visual";

const FIELDS: Record<RoleKey, { name: string; namePh: string; org: string; orgPh: string }> = {
  client: { name: "회사명", namePh: "부산글로벌물류", org: "지점 / 센터", orgPh: "웅동 배후단지 물류센터" },
  broker: { name: "상호명", namePh: "신항화물주선", org: "지역", orgPh: "부산 강서구" },
  driver: { name: "이름", namePh: "김기사", org: "소속 (지입사 등, 선택)", orgPh: "개인" },
};

const TAGLINE: Record<RoleKey, string> = {
  client: "운임을 금고에 맡기고, 도착 QR로 정산해요",
  broker: "배차와 수수료만 정하고, 돈은 금고가 지켜요",
  driver: "도착 QR만 스캔하면 운임이 바로 들어와요",
};

const bytes = (s: string) => new TextEncoder().encode(s.trim()).length;
const card = { ...brutal(C.paper), borderRadius: "22px", boxShadow: `6px 6px 0 ${C.ink}`, p: 2.25 } as const;

function Shell({ role, title, children, bottom }: { role: RoleKey; title: string; children: ReactNode; bottom?: ReactNode }) {
  return (
    <Container maxWidth="sm" sx={{ pt: 1, pb: bottom ? 0 : 8 }}>
      <Stack spacing={2.5}>
        <HeroBlock sticker={<Sticker rotate={-4}>{ROLE_LABEL[role]}</Sticker>} title={title} art={role === "driver" ? <TruckArt width={128} /> : <ContainerArt width={120} />}>
          <Typography sx={{ fontWeight: 700, fontSize: "0.95rem" }}>{TAGLINE[role]}</Typography>
        </HeroBlock>
        {children}
      </Stack>
      {bottom && (
        <Box sx={{ position: "sticky", bottom: 0, mt: 3, pt: 1.5, pb: "max(16px, env(safe-area-inset-bottom))", bgcolor: C.page, zIndex: 5 }}>{bottom}</Box>
      )}
    </Container>
  );
}

/** 연결된 지갑 표시 줄 */
function WalletRow({ address, badge, badgeBg = C.sky }: { address: string; badge: string; badgeBg?: string }) {
  return (
    <Stack direction="row" spacing={1.25} sx={{ ...brutal(C.skyLight), boxShadow: "none", borderRadius: "14px", px: 1.5, py: 1.25, alignItems: "center" }}>
      <AccountBalanceWalletRoundedIcon />
      <Typography sx={{ fontFamily: MONO_FONT, fontSize: 14, flex: 1, minWidth: 0 }} noWrap>
        {shortKey(address, 6)}
      </Typography>
      <Box sx={{ px: 1, border: `2px solid ${C.ink}`, borderRadius: 1.5, bgcolor: badgeBg, fontFamily: DISPLAY_FONT, fontSize: "0.8rem" }}>{badge}</Box>
    </Stack>
  );
}

function Waiting({ text }: { text: string }) {
  return (
    <Stack direction="row" spacing={1.5} sx={{ ...card, alignItems: "center" }}>
      <CircularProgress size={22} thickness={6} sx={{ color: C.ink }} />
      <Typography sx={{ fontWeight: 700 }}>{text}</Typography>
    </Stack>
  );
}

/** 지갑이 해당 역할로 가입돼 있으면 대시보드로 */
function useRoleRedirect(role: RoleKey) {
  const auth = useAuth();
  const router = useRouter();
  useEffect(() => {
    if (auth.status === "ready" && auth.role === role) router.replace(`/${role}`);
  }, [auth, role, router]);
  return auth;
}

function OtherRole({ current, address }: { current: RoleKey; address: string }) {
  const { disconnect } = useWallet();
  return (
    <Box sx={card}>
      <WalletRow address={address} badge={ROLE_LABEL[current]} />
      <Typography sx={{ fontFamily: DISPLAY_FONT, fontSize: "1.25rem", mt: 2 }}>이 지갑은 {ROLE_LABEL[current]} 계정이에요</Typography>
      <Typography sx={{ fontWeight: 600, opacity: 0.75, mb: 2 }}>지갑 하나에는 역할 하나만 쓸 수 있어요.</Typography>
      <Stack spacing={1.25}>
        <Button component={NextLink} href={`/${current}`} size="large" fullWidth>
          {ROLE_LABEL[current]} 대시보드로
        </Button>
        <Button variant="outlined" size="large" fullWidth onClick={() => disconnect().catch(() => {})}>
          다른 지갑 연결
        </Button>
      </Stack>
    </Box>
  );
}

export function LoginView({ role }: { role: RoleKey }) {
  const auth = useRoleRedirect(role);
  const { publicKey, disconnect, connecting } = useWallet();
  const { setVisible } = useWalletModal();

  return (
    <Shell role={role} title={`${ROLE_LABEL[role]} 로그인`}>
      {auth.status === "disconnected" && (
        <Box sx={card}>
          <Typography sx={{ fontFamily: DISPLAY_FONT, fontSize: "1.25rem" }}>지갑이 곧 계정이에요</Typography>
          <Typography sx={{ fontWeight: 600, opacity: 0.75, mb: 2.25 }}>비밀번호 없이, 가입한 지갑을 연결하면 바로 들어가요.</Typography>
          <Button size="large" fullWidth startIcon={<AccountBalanceWalletRoundedIcon />} loading={connecting} onClick={() => setVisible(true)} sx={{ height: 56 }}>
            지갑으로 로그인
          </Button>
          <Stack direction="row" sx={{ mt: 2.25, pt: 2, borderTop: `2px dashed ${C.ink}`, alignItems: "center", justifyContent: "space-between" }}>
            <Typography sx={{ fontWeight: 700 }}>처음이신가요?</Typography>
            <Button component={NextLink} href={`/${role}/signup`} variant="text" endIcon={<ArrowForwardRoundedIcon />} sx={{ fontSize: "1rem" }}>
              계정 만들기
            </Button>
          </Stack>
        </Box>
      )}
      {auth.status === "loading" && <Waiting text="지갑 확인 중…" />}
      {auth.status === "unregistered" && publicKey && (
        <Box sx={card}>
          <WalletRow address={publicKey.toBase58()} badge="미가입" badgeBg={C.paper} />
          <Typography sx={{ fontFamily: DISPLAY_FONT, fontSize: "1.25rem", mt: 2 }}>아직 계정이 없는 지갑이에요</Typography>
          <Typography sx={{ fontWeight: 600, opacity: 0.75, mb: 2 }}>1분이면 {ROLE_LABEL[role]} 계정을 만들 수 있어요.</Typography>
          <Stack spacing={1.25}>
            <Button component={NextLink} href={`/${role}/signup`} size="large" fullWidth endIcon={<ArrowForwardRoundedIcon />}>
              계정 만들기
            </Button>
            <Button variant="outlined" size="large" fullWidth onClick={() => disconnect().catch(() => {})}>
              다른 지갑 연결
            </Button>
          </Stack>
        </Box>
      )}
      {auth.status === "ready" && (auth.role === role ? <Waiting text="대시보드로 이동 중…" /> : <OtherRole current={auth.role} address={auth.profile.wallet.toBase58()} />)}
    </Shell>
  );
}

const STEPS = ["지갑 연결", "정보 입력", "완료"];

function Steps({ current }: { current: number }) {
  return (
    <Stack direction="row" spacing={1}>
      {STEPS.map((s, i) => {
        const done = i < current;
        const on = i === current;
        return (
          <Stack key={s} direction="row" spacing={0.75} sx={{ flex: 1, alignItems: "center", ...brutal(done ? C.blue : on ? C.paper : C.page), boxShadow: on ? `3px 3px 0 ${C.ink}` : "none", borderRadius: "12px", px: 1, py: 0.9, opacity: done || on ? 1 : 0.55 }}>
            <Box sx={{ width: 22, height: 22, borderRadius: "50%", border: `2px solid ${C.ink}`, display: "grid", placeItems: "center", bgcolor: C.paper, fontFamily: DISPLAY_FONT, fontSize: "0.75rem", flexShrink: 0 }}>
              {done ? <CheckRoundedIcon sx={{ fontSize: 15 }} /> : i + 1}
            </Box>
            <Typography noWrap sx={{ fontFamily: DISPLAY_FONT, fontSize: "0.82rem" }}>{s}</Typography>
          </Stack>
        );
      })}
    </Stack>
  );
}

const REGISTER = "계정 생성";

export function SignupView({ role }: { role: RoleKey }) {
  const auth = useRoleRedirect(role);
  const { program, publicKey, send, pending } = useEscrow();
  const { connecting, disconnect } = useWallet();
  const { setVisible } = useWalletModal();
  const sol = useSolBalance(publicKey);
  const { airdrop, loading: airdropping } = useAirdrop();
  const f = FIELDS[role];
  const [name, setName] = useState("");
  const [org, setOrg] = useState("");

  const nameErr = name && bytes(name) > 48 ? "너무 길어요 (한글 약 16자)" : null;
  const orgErr = org && bytes(org) > 64 ? "너무 길어요 (한글 약 21자)" : null;
  const noSol = sol !== null && sol < 0.005 * LAMPORTS_PER_SOL;
  const canSubmit = !!publicKey && name.trim() !== "" && !nameErr && !orgErr && !noSol;
  const step = auth.status === "unregistered" ? 1 : auth.status === "ready" ? 2 : 0;

  const submit =
    auth.status === "unregistered" ? (
      <Button
        size="large"
        fullWidth
        disabled={!canSubmit}
        loading={pending === REGISTER}
        onClick={() => send(REGISTER, () => buildRegisterIxs(program, publicKey!, role, name.trim(), org.trim()))}
        sx={{ height: 58, fontSize: "1.2rem" }}
      >
        {ROLE_LABEL[role]} 계정 만들기
      </Button>
    ) : undefined;

  return (
    <Shell role={role} title={`${ROLE_LABEL[role]} 계정 만들기`} bottom={submit}>
      <Steps current={step} />

      {auth.status === "disconnected" && (
        <Box sx={card}>
          <Typography sx={{ fontFamily: DISPLAY_FONT, fontSize: "1.25rem" }}>먼저 지갑을 연결하세요</Typography>
          <Typography sx={{ fontWeight: 600, opacity: 0.75, mb: 2.25 }}>연결한 지갑이 그대로 {ROLE_LABEL[role]} 계정이 돼요.</Typography>
          <Button size="large" fullWidth startIcon={<AccountBalanceWalletRoundedIcon />} loading={connecting} onClick={() => setVisible(true)} sx={{ height: 56 }}>
            지갑 연결
          </Button>
          <Stack direction="row" sx={{ mt: 2.25, pt: 2, borderTop: `2px dashed ${C.ink}`, alignItems: "center", justifyContent: "space-between" }}>
            <Typography sx={{ fontWeight: 700 }}>이미 계정이 있나요?</Typography>
            <Button component={NextLink} href={`/${role}/login`} variant="text" endIcon={<ArrowForwardRoundedIcon />} sx={{ fontSize: "1rem" }}>
              로그인
            </Button>
          </Stack>
        </Box>
      )}
      {auth.status === "loading" && <Waiting text="지갑 확인 중…" />}
      {auth.status === "ready" && (auth.role === role ? <Waiting text="가입 완료! 대시보드로 이동 중…" /> : <OtherRole current={auth.role} address={auth.profile.wallet.toBase58()} />)}

      {auth.status === "unregistered" && publicKey && (
        <Box sx={card}>
          <Stack spacing={2.25}>
            <Box>
              <Stack direction="row" sx={{ alignItems: "center", mb: 1 }}>
                <Typography sx={{ fontFamily: DISPLAY_FONT, flex: 1 }}>연결된 지갑</Typography>
                <Button variant="text" size="small" onClick={() => disconnect().catch(() => {})} sx={{ fontSize: "0.85rem" }}>
                  변경
                </Button>
              </Stack>
              <WalletRow address={publicKey.toBase58()} badge="연결됨" />
            </Box>
            <TextField label={f.name} placeholder={f.namePh} value={name} onChange={(e) => setName(e.target.value)} error={!!nameErr} helperText={nameErr} required />
            <TextField label={f.org} placeholder={f.orgPh} value={org} onChange={(e) => setOrg(e.target.value)} error={!!orgErr} helperText={orgErr} />
            <Stack direction="row" spacing={1} sx={{ alignItems: "flex-start" }}>
              <LockRoundedIcon sx={{ fontSize: 18, mt: 0.25 }} />
              <Typography sx={{ fontSize: "0.82rem", fontWeight: 700, opacity: 0.75 }}>이름과 소속은 블록체인에 공개돼요. 연락처 같은 개인정보는 넣지 마세요.</Typography>
            </Stack>
            {noSol && (
              <Stack direction="row" spacing={1.5} sx={{ ...brutal("#FFF3C4"), boxShadow: "none", borderRadius: "14px", px: 1.5, py: 1.25, alignItems: "center" }}>
                <Typography sx={{ fontWeight: 700, fontSize: "0.85rem", flex: 1 }}>
                  가입 수수료용 Devnet SOL이 필요해요{DEV_TOOLS ? "" : " (faucet.solana.com)"}
                </Typography>
                {DEV_TOOLS && (
                  <Button size="small" onClick={airdrop} loading={airdropping} sx={{ flexShrink: 0 }}>
                    SOL 받기
                  </Button>
                )}
              </Stack>
            )}
          </Stack>
        </Box>
      )}
    </Shell>
  );
}
