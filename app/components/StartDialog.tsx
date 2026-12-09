"use client";

import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Dialog from "@mui/material/Dialog";
import IconButton from "@mui/material/IconButton";
import Slide from "@mui/material/Slide";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { useWallet } from "@solana/wallet-adapter-react";
import { useWalletModal } from "@solana/wallet-adapter-react-ui";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { ROLE_LABEL, type RoleKey } from "@/lib/escrow";
import { C, brutal } from "@/lib/theme";
import { useAppState } from "./AppState";
import { useAuth } from "./useAuth";

// 위에서 아래로: 기사 → 중간업체 → 원청
const ROLES: { key: RoleKey; bg: string; btn: string }[] = [
  { key: "driver", bg: C.blue, btn: C.paper },
  { key: "broker", bg: C.sky, btn: C.paper },
  { key: "client", bg: C.paper, btn: C.blue },
];

/** 시작하기 → 화면을 꽉 채우는 역할 선택창. 지갑 연결 후 신규는 계정 생성, 기존은 로그인 */
export function StartDialog() {
  const { startOpen, setStartOpen } = useAppState();
  const auth = useAuth();
  const router = useRouter();
  const { setVisible, visible } = useWalletModal();
  const { publicKey, connecting, wallet } = useWallet();
  const [pending, setPending] = useState<RoleKey | null>(null);

  useEffect(() => {
    if (!pending) return;
    const go = auth.status === "unregistered" ? "signup" : auth.status === "ready" ? "login" : null;
    if (!go) return;
    router.push(`/${pending}/${go}`);
    const t = setTimeout(() => {
      setPending(null);
      setStartOpen(false);
    }, 0);
    return () => clearTimeout(t);
  }, [pending, auth.status, router, setStartOpen]);

  // 지갑을 고르지 않고 지갑 선택 창을 닫으면 대기 취소
  useEffect(() => {
    if (pending && !visible && !wallet && !publicKey && !connecting) {
      const t = setTimeout(() => setPending(null), 300);
      return () => clearTimeout(t);
    }
  }, [pending, visible, wallet, publicKey, connecting]);

  const continueAs = (role: RoleKey) => {
    setPending(role);
    if (!publicKey) setVisible(true);
  };

  return (
    <Dialog
      fullScreen
      open={startOpen}
      onClose={() => setStartOpen(false)}
      disableEnforceFocus
      slots={{ transition: Slide }}
      slotProps={{ transition: { direction: "up" } as object, paper: { sx: { bgcolor: C.page } } }}
    >
      <Stack sx={{ height: "100%", width: "100%", maxWidth: 560, mx: "auto", p: 2, pb: "max(16px, env(safe-area-inset-bottom))" }} spacing={2}>
        <Stack direction="row" sx={{ alignItems: "center", minHeight: 52 }}>
          <Typography variant="h5" component="h2" sx={{ flex: 1 }}>
            시작하기
          </Typography>
          <IconButton aria-label="닫기" onClick={() => setStartOpen(false)} sx={{ ...brutal(C.paper, true), borderRadius: "12px", width: 48, height: 48 }}>
            <CloseRoundedIcon />
          </IconButton>
        </Stack>

        {ROLES.map((r) => (
          <Stack
            key={r.key}
            sx={{ ...brutal(r.bg), borderRadius: "22px", boxShadow: `6px 6px 0 ${C.ink}`, flex: 1, minHeight: 150, p: 2.5, justifyContent: "space-between" }}
          >
            <Typography variant="h4" component="h3" sx={{ fontSize: "2rem" }}>
              {ROLE_LABEL[r.key]}이신가요?
            </Typography>
            <Box>
              <Button
                fullWidth
                size="large"
                onClick={() => continueAs(r.key)}
                loading={pending === r.key}
                disabled={!!pending && pending !== r.key}
                sx={{ height: 56, bgcolor: r.btn, "&:hover": { bgcolor: r.btn } }}
              >
                지갑으로 계속하기
              </Button>
            </Box>
          </Stack>
        ))}
      </Stack>
    </Dialog>
  );
}
