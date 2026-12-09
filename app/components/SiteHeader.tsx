"use client";

import AccountBalanceWalletRoundedIcon from "@mui/icons-material/AccountBalanceWalletRounded";
import CheckRoundedIcon from "@mui/icons-material/CheckRounded";
import ContentCopyRoundedIcon from "@mui/icons-material/ContentCopyRounded";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import ButtonBase from "@mui/material/ButtonBase";
import Container from "@mui/material/Container";
import Drawer from "@mui/material/Drawer";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { useWallet } from "@solana/wallet-adapter-react";
import { LAMPORTS_PER_SOL } from "@solana/web3.js";
import NextLink from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";

import { ROLE_LABEL, ata, formatUsdc, shortKey } from "@/lib/escrow";
import { C, DISPLAY_FONT, MONO_FONT, brutal } from "@/lib/theme";
import { useAppState } from "./AppState";
import { useAuth } from "./useAuth";
import { useSolBalance, useTokenBalances } from "./useBalances";

const navBtn = {
  flex: 1,
  minWidth: 0,
  maxWidth: 200,
  height: 48,
  px: 1,
  fontSize: "1.2rem",
  borderRadius: "12px",
} as const;

/** 계정 프로필 바텀 시트 */
function ProfileSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const auth = useAuth();
  const { publicKey: walletKey, disconnect } = useWallet();
  const { devPreview, setDevPreview } = useAppState();
  const router = useRouter();
  const publicKey = auth.status === "ready" ? auth.profile.wallet : walletKey;
  const sol = useSolBalance(open ? publicKey : null);
  const [usdc] = useTokenBalances([open && publicKey ? ata(publicKey) : null]);
  const [copied, setCopied] = useState(false);
  if (!publicKey) return null;
  const ready = auth.status === "ready";

  return (
    <Drawer
      anchor="bottom"
      open={open}
      onClose={onClose}
      slotProps={{
        paper: {
          sx: { ...brutal(C.page), boxShadow: "none", borderBottom: "none", borderRadius: "24px 24px 0 0", maxWidth: 560, mx: "auto", width: "100%", p: 2.5, pb: "max(20px, env(safe-area-inset-bottom))" },
        },
      }}
    >
      <Box sx={{ width: 48, height: 5, bgcolor: C.ink, borderRadius: 3, mx: "auto", mb: 2.5 }} />
      <Stack direction="row" spacing={2} sx={{ alignItems: "center" }}>
        <Box sx={{ ...brutal(C.sky), boxShadow: "none", width: 64, height: 64, borderRadius: "18px", display: "grid", placeItems: "center", fontFamily: DISPLAY_FONT, fontSize: "1.8rem", flexShrink: 0 }}>
          {ready ? auth.profile.name.slice(0, 1) : <AccountBalanceWalletRoundedIcon />}
        </Box>
        <Box sx={{ minWidth: 0 }}>
          <Typography sx={{ fontFamily: DISPLAY_FONT, fontSize: "1.5rem", lineHeight: 1.2 }} noWrap>
            {ready ? auth.profile.name : "미가입 지갑"}
          </Typography>
          {ready && (
            <Stack direction="row" spacing={1} sx={{ mt: 0.5, alignItems: "center" }}>
              <Box sx={{ px: 1, border: `2px solid ${C.ink}`, borderRadius: 1.5, bgcolor: C.blue, fontFamily: DISPLAY_FONT, fontSize: "0.85rem" }}>{ROLE_LABEL[auth.role]}</Box>
              {auth.profile.org && <Typography variant="body2" noWrap>{auth.profile.org}</Typography>}
            </Stack>
          )}
        </Box>
      </Stack>

      <ButtonBase
        onClick={() => {
          navigator.clipboard?.writeText(publicKey.toBase58()).catch(() => {});
          setCopied(true);
          setTimeout(() => setCopied(false), 1500);
        }}
        sx={{ ...brutal(C.paper, true), boxShadow: "none", "&:hover": { boxShadow: `inset 0 0 0 2px ${C.ink}` }, width: "100%", mt: 2.5, px: 2, py: 1.5, justifyContent: "space-between", borderRadius: "12px" }}
      >
        <Typography sx={{ fontFamily: MONO_FONT, fontSize: 14 }}>{shortKey(publicKey, 8)}</Typography>
        {copied ? <CheckRoundedIcon fontSize="small" /> : <ContentCopyRoundedIcon fontSize="small" />}
      </ButtonBase>

      <Stack direction="row" spacing={1.5} sx={{ mt: 1.5 }}>
        {[
          ["SOL", sol === null ? "…" : (sol / LAMPORTS_PER_SOL).toFixed(3)],
          ["USDC", usdc === null ? "…" : formatUsdc(usdc)],
        ].map(([k, v]) => (
          <Box key={k} sx={{ ...brutal(C.paper), boxShadow: "none", borderRadius: "12px", flex: 1, px: 2, py: 1.25 }}>
            <Typography variant="body2" sx={{ fontWeight: 700 }}>{k}</Typography>
            <Typography sx={{ fontFamily: DISPLAY_FONT, fontSize: "1.3rem" }}>{v}</Typography>
          </Box>
        ))}
      </Stack>

      <Stack spacing={1.5} sx={{ mt: 2.5 }}>
        {ready ? (
          <Button component={NextLink} href={`/${auth.role}`} onClick={onClose} size="large" fullWidth>
            내 대시보드
          </Button>
        ) : null}
        <Button
          variant="outlined"
          size="large"
          fullWidth
          onClick={() => {
            onClose();
            if (devPreview) {
              setDevPreview(null);
              router.push("/");
            } else disconnect().catch(() => {});
          }}
        >
          {devPreview ? "미리보기 종료" : "로그아웃"}
        </Button>
      </Stack>
    </Drawer>
  );
}

/** Figma "Frame 1": 파란 라운드 바 + 홈 / 대시보드, 로그인 시 오른쪽 계정 프로필 */
export function SiteHeader() {
  const auth = useAuth();
  const { publicKey } = useWallet();
  const pathname = usePathname();
  const { setStartOpen } = useAppState();
  const [sheet, setSheet] = useState(false);

  const ready = auth.status === "ready";
  const dashHref = ready ? `/${auth.role}` : "/";
  const onDash = /^\/(client|broker|driver)(\/new)?$|^\/job/.test(pathname);

  return (
    <Container maxWidth="sm" sx={{ pt: 1.5, pb: 1.5, position: "sticky", top: 0, zIndex: 1100, bgcolor: C.page }}>
      <Box component="nav" sx={{ ...brutal(C.blue), borderRadius: "24px", boxShadow: `5px 5px 0 ${C.ink}`, p: 1.25 }}>
        <Stack direction="row" spacing={1.25} sx={{ alignItems: "center" }}>
          <Button component={NextLink} href="/" sx={{ ...navBtn, bgcolor: pathname === "/" ? C.sky : C.paper, "&:hover": { bgcolor: pathname === "/" ? C.sky : C.paper } }}>
            홈
          </Button>
          <Button
            component={NextLink}
            href={dashHref}
            onClick={() => !ready && setStartOpen(true)}
            sx={{ ...navBtn, bgcolor: onDash ? C.sky : C.paper, "&:hover": { bgcolor: onDash ? C.sky : C.paper } }}
          >
            대시보드
          </Button>
          <Box sx={{ flex: 1 }} />
          {(publicKey || ready) && (
            <ButtonBase
              aria-label="내 계정"
              onClick={() => setSheet(true)}
              sx={{ ...brutal(C.paper, true), width: 48, height: 48, flexShrink: 0, borderRadius: "14px", fontFamily: DISPLAY_FONT, fontSize: "1.35rem" }}
            >
              {ready ? auth.profile.name.slice(0, 1) : <AccountBalanceWalletRoundedIcon fontSize="small" />}
            </ButtonBase>
          )}
        </Stack>
      </Box>
      <ProfileSheet open={sheet} onClose={() => setSheet(false)} />
    </Container>
  );
}
