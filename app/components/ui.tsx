"use client";

import CheckRoundedIcon from "@mui/icons-material/CheckRounded";
import ContentCopyRoundedIcon from "@mui/icons-material/ContentCopyRounded";
import NorthEastRoundedIcon from "@mui/icons-material/NorthEastRounded";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import Collapse from "@mui/material/Collapse";
import Link from "@mui/material/Link";
import Stack from "@mui/material/Stack";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import { useWalletModal } from "@solana/wallet-adapter-react-ui";
import { useWallet } from "@solana/wallet-adapter-react";
import type { PublicKey } from "@solana/web3.js";
import { useState, type ReactNode } from "react";
import { TransitionGroup } from "react-transition-group";

import { STATUS_LABEL, shortKey, solscanAccount, solscanTx, type JobStatusKey } from "@/lib/escrow";
import { C, DISPLAY_FONT, MONO_FONT, brutal } from "@/lib/theme";
import { useAppState } from "./AppState";

// ───────── 지갑 연결 버튼 (가입/로그인 화면용) ─────────
export function ConnectButton({ fullWidth, label = "지갑 연결" }: { fullWidth?: boolean; label?: string }) {
  const { setVisible } = useWalletModal();
  const { connecting } = useWallet();
  return (
    <Button size="large" fullWidth={fullWidth} onClick={() => setVisible(true)} loading={connecting}>
      {label}
    </Button>
  );
}

// ───────── 상태 칩: 파랑/하늘 계열 ─────────
const STATUS_STYLE: Record<JobStatusKey, { bg: string; fg: string }> = {
  deposited: { bg: C.skyLight, fg: C.ink },
  assigned: { bg: C.sky, fg: C.ink },
  settled: { bg: C.blue, fg: C.ink },
  cancelled: { bg: "#E5E7EB", fg: "#374151" },
};

export function StatusChip({ status }: { status: JobStatusKey }) {
  const c = STATUS_STYLE[status];
  return <Chip size="small" label={STATUS_LABEL[status]} sx={{ bgcolor: c.bg, color: c.fg }} />;
}

// ───────── 주소: 가입자면 이름을 함께 표시 ─────────
export function Addr({ k, name }: { k: PublicKey | string; name?: string | null }) {
  const s = k.toString();
  return (
    <Tooltip title={s}>
      <Link href={solscanAccount(s)} target="_blank" rel="noreferrer" underline="hover" sx={{ fontSize: "0.85rem" }}>
        {name ? (
          <>
            {name} <Box component="span" sx={{ fontFamily: MONO_FONT, fontWeight: 500, opacity: 0.75, fontSize: "0.75rem" }}>{shortKey(s)}</Box>
          </>
        ) : (
          <Box component="span" sx={{ fontFamily: MONO_FONT }}>{shortKey(s)}</Box>
        )}
      </Link>
    </Tooltip>
  );
}

export function TxLink({ sig }: { sig: string }) {
  return (
    <Link href={solscanTx(sig)} target="_blank" rel="noreferrer" underline="always" sx={{ display: "inline-flex", alignItems: "center", gap: 0.5 }}>
      Solscan 트랜잭션 <NorthEastRoundedIcon sx={{ fontSize: 16 }} />
    </Link>
  );
}

// ───────── 섹션 박스 ─────────
export function Section({ title, action, children, bg = C.paper }: { title?: ReactNode; action?: ReactNode; children: ReactNode; bg?: string }) {
  return (
    <Box sx={{ ...brutal(bg), borderRadius: "18px", boxShadow: `5px 5px 0 ${C.ink}`, p: 2 }}>
      {(title || action) && (
        <Stack direction="row" spacing={1.5} useFlexGap sx={{ mb: 2, alignItems: "center", justifyContent: "space-between", flexWrap: "wrap" }}>
          {title && <Typography variant="h5" component="h2">{title}</Typography>}
          {action}
        </Stack>
      )}
      {children}
    </Box>
  );
}

/** 금액 (Gugi 숫자) */
export function Amount({ value, unit = "USDC", size = "1.6rem" }: { value: ReactNode; unit?: string; size?: string }) {
  return (
    <Typography component="span" sx={{ fontFamily: DISPLAY_FONT, fontSize: size, lineHeight: 1.15, fontVariantNumeric: "tabular-nums" }}>
      {value}
      <Typography component="span" sx={{ ml: 0.75, fontSize: "0.85rem", fontWeight: 700 }}>
        {unit}
      </Typography>
    </Typography>
  );
}

export function CopyButton({ text, label = "링크 복사" }: { text: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <Button
      variant="outlined"
      startIcon={done ? <CheckRoundedIcon /> : <ContentCopyRoundedIcon />}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
        } catch {
          // http LAN 환경 등 clipboard API 미지원 시 fallback
          const ta = document.createElement("textarea");
          ta.value = text;
          document.body.appendChild(ta);
          ta.select();
          document.execCommand("copy");
          ta.remove();
        }
        setDone(true);
        setTimeout(() => setDone(false), 1500);
      }}
    >
      {done ? "복사됨" : label}
    </Button>
  );
}

// ───────── 토스트 ─────────
export function Toasts() {
  const { toasts, dismiss } = useAppState();
  return (
    <Box sx={{ position: "fixed", left: 0, right: 0, bottom: 16, zIndex: 1400, px: 2, pointerEvents: "none" }}>
      <Stack sx={{ alignItems: "center" }}>
        <TransitionGroup component={null}>
          {toasts.map((t) => (
            <Collapse key={t.id} sx={{ width: "100%", maxWidth: 480 }}>
              <Alert
                severity={t.kind === "ok" ? "success" : t.kind === "err" ? "error" : "info"}
                onClose={() => dismiss(t.id)}
                sx={{ mt: 1.5, pointerEvents: "auto", boxShadow: `4px 4px 0 ${C.ink}`, bgcolor: t.kind === "err" ? "#FFD6DD" : C.skyLight }}
              >
                <Typography variant="body2" sx={{ fontWeight: 700 }}>{t.text}</Typography>
                {t.sig && <TxLink sig={t.sig} />}
              </Alert>
            </Collapse>
          ))}
        </TransitionGroup>
      </Stack>
    </Box>
  );
}
