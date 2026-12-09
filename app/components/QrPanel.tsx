"use client";

import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import OpenInNewRoundedIcon from "@mui/icons-material/OpenInNewRounded";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import IconButton from "@mui/material/IconButton";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { QRCodeSVG } from "qrcode.react";

import { settleUrl } from "@/lib/secrets";
import { C, DISPLAY_FONT, brutal } from "@/lib/theme";
import { useMounted } from "@/lib/useMounted";
import { CopyButton } from "./ui";

export function QrPanel({ job, secret, onClose }: { job: string; secret: string; onClose?: () => void }) {
  const mounted = useMounted();
  if (!mounted) return null;
  const url = settleUrl(job, secret);
  const isLocal = !process.env.NEXT_PUBLIC_APP_URL && /^(localhost|127\.0\.0\.1|\[::1\])$/.test(window.location.hostname);

  return (
    <Box sx={{ ...brutal(C.sky), borderRadius: "24px", boxShadow: `6px 6px 0 ${C.ink}`, p: 2.25 }}>
      <Stack direction="row" sx={{ alignItems: "center", mb: 0.5 }}>
        <Typography sx={{ fontFamily: DISPLAY_FONT, fontSize: "1.4rem", flex: 1 }}>도착 확인 QR</Typography>
        {onClose && (
          <IconButton aria-label="닫기" onClick={onClose} sx={{ ...brutal(C.paper, true), borderRadius: "12px", width: 40, height: 40 }}>
            <CloseRoundedIcon fontSize="small" />
          </IconButton>
        )}
      </Stack>
      <Typography sx={{ fontWeight: 700, fontSize: "0.9rem", mb: 2 }}>도착 현장에서 기사에게 보여주세요. 스캔하면 바로 정산돼요.</Typography>

      <Box sx={{ ...brutal(C.paper), boxShadow: "none", borderRadius: "18px", p: 2, display: "grid", placeItems: "center" }}>
        <Box sx={{ width: "min(240px, 64vw)", aspectRatio: "1", "& svg": { width: "100%", height: "100%" } }}>
          <QRCodeSVG value={url} size={240} level="M" marginSize={0} fgColor={C.ink} />
        </Box>
      </Box>

      <Stack direction="row" spacing={1.25} sx={{ mt: 2 }}>
        <Box sx={{ flex: 1, "& > button": { width: "100%", height: 48, whiteSpace: "nowrap" } }}>
          <CopyButton text={url} />
        </Box>
        <Button variant="outlined" href={url} target="_blank" rel="noreferrer" aria-label="새 창에서 열기" sx={{ height: 48, minWidth: 0, px: 1.75 }}>
          <OpenInNewRoundedIcon />
        </Button>
      </Stack>
      {isLocal && (
        <Typography sx={{ mt: 1.5, fontSize: "0.78rem", fontWeight: 700, opacity: 0.75 }}>
          ※ localhost 주소는 휴대폰에서 열리지 않아요. LAN IP나 배포 주소로 접속하세요.
        </Typography>
      )}
    </Box>
  );
}
