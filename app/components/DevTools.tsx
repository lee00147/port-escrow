"use client";

import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import ButtonBase from "@mui/material/ButtonBase";
import Drawer from "@mui/material/Drawer";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { useWallet } from "@solana/wallet-adapter-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { DEV_TOOLS } from "@/lib/devMock";
import { ROLE_LABEL, buildFaucetIxs, type RoleKey } from "@/lib/escrow";
import { C, DISPLAY_FONT, brutal } from "@/lib/theme";
import { useAppState } from "./AppState";
import { useAirdrop } from "./DevnetTools";
import { useEscrow } from "./useEscrow";

const ROLES: RoleKey[] = ["driver", "broker", "client"];
const MINT = "테스트 USDC 1,000개 발행";

/** 개발자 전용 도구: `npm run dev` 에서만 화면 오른쪽 아래에 표시 */
export function DevTools() {
  const [open, setOpen] = useState(false);
  const { devPreview, setDevPreview, setStartOpen } = useAppState();
  const { publicKey: walletKey } = useWallet();
  const { program, send, pending } = useEscrow();
  const { airdrop, loading } = useAirdrop();
  const router = useRouter();

  if (!DEV_TOOLS) return null;

  const preview = (r: RoleKey) => {
    setDevPreview(r);
    setStartOpen(false);
    setOpen(false);
    router.push(`/${r}`);
  };
  const realWallet = !!walletKey && !devPreview;

  return (
    <>
      <ButtonBase
        aria-label="개발자 도구"
        onClick={() => setOpen(true)}
        sx={{
          position: "fixed",
          right: 0,
          top: "42%",
          zIndex: 1150, // 헤더(1100) 위, 시트/다이얼로그(1200+) 아래
          bgcolor: C.ink,
          color: C.paper,
          border: `3px solid ${C.ink}`,
          borderRight: "none",
          borderRadius: "10px 0 0 10px",
          px: 0.5,
          py: 1.25,
          writingMode: "vertical-rl",
          fontFamily: DISPLAY_FONT,
          fontSize: "0.8rem",
          letterSpacing: 1,
          "&:hover": { bgcolor: C.blueDeep },
        }}
      >
        DEV{devPreview && ` · ${ROLE_LABEL[devPreview]}`}
      </ButtonBase>

      <Drawer
        anchor="bottom"
        open={open}
        onClose={() => setOpen(false)}
        slotProps={{
          paper: {
            sx: { ...brutal(C.page), boxShadow: "none", borderBottom: "none", borderRadius: "24px 24px 0 0", maxWidth: 560, mx: "auto", width: "100%", p: 2.5, pb: "max(20px, env(safe-area-inset-bottom))" },
          },
        }}
      >
        <Box sx={{ width: 48, height: 5, bgcolor: C.ink, borderRadius: 3, mx: "auto", mb: 2 }} />
        <Typography variant="h5" component="h2">개발자 도구</Typography>
        <Typography variant="body2" sx={{ color: C.muted, mb: 2.5 }}>개발 서버에서만 보입니다.</Typography>

        <Typography sx={{ fontWeight: 700, mb: 1 }}>대시보드 미리보기 · 목업 데이터, 지갑 불필요</Typography>
        <Stack direction="row" spacing={1} sx={{ "& > *": { flex: 1 } }}>
          {ROLES.map((r) => (
            <Button key={r} onClick={() => preview(r)} sx={{ bgcolor: devPreview === r ? C.sky : C.paper, "&:hover": { bgcolor: devPreview === r ? C.sky : C.paper } }}>
              {ROLE_LABEL[r]}
            </Button>
          ))}
        </Stack>
        {devPreview && (
          <Button
            variant="outlined"
            fullWidth
            sx={{ mt: 1.5 }}
            onClick={() => {
              setDevPreview(null);
              setOpen(false);
              router.push("/");
            }}
          >
            미리보기 종료
          </Button>
        )}

        <Typography sx={{ fontWeight: 700, mt: 3, mb: 1 }}>Devnet 테스트 자금 받기 · 연결된 지갑</Typography>
        <Stack direction="row" spacing={1} sx={{ "& > *": { flex: 1 } }}>
          <Button variant="outlined" disabled={!realWallet} loading={loading} onClick={airdrop}>
            SOL 1
          </Button>
          <Button disabled={!realWallet} loading={pending === MINT} onClick={() => walletKey && send(MINT, () => buildFaucetIxs(program, walletKey))}>
            USDC 1,000
          </Button>
        </Stack>
        {!realWallet && (
          <Typography variant="body2" sx={{ mt: 1, color: C.muted }}>
            {devPreview ? "미리보기를 종료하고 실제 지갑으로 로그인하면 사용할 수 있습니다." : "지갑을 연결하면 사용할 수 있습니다."}
          </Typography>
        )}
      </Drawer>
    </>
  );
}
