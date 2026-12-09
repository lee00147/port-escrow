"use client";

import Button from "@mui/material/Button";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { MONO_FONT } from "@/lib/theme";

/** QR 스캔이 어려울 때 정산 링크를 붙여넣어 여는 입력 */
export function DriverLinkOpener() {
  const router = useRouter();
  const [link, setLink] = useState("");
  const openLink = () => {
    try {
      router.push(`/settle${new URL(link.trim()).search}`);
    } catch {
      /* noop */
    }
  };
  return (
    <Stack direction="row" spacing={1}>
      <TextField size="small" placeholder="https://…/settle?jobId=…" value={link} onChange={(e) => setLink(e.target.value)} slotProps={{ htmlInput: { style: { fontFamily: MONO_FONT, fontSize: 13 } } }} />
      <Button onClick={openLink} disabled={!link.includes("jobId=")} sx={{ flexShrink: 0 }}>
        열기
      </Button>
    </Stack>
  );
}
