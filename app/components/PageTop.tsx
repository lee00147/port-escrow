"use client";

import ArrowBackRoundedIcon from "@mui/icons-material/ArrowBackRounded";
import ButtonBase from "@mui/material/ButtonBase";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { useRouter } from "next/navigation";
import type { ReactNode } from "react";

import { C, brutal } from "@/lib/theme";

/** 하위 페이지 상단: ← 뒤로 + 제목 */
export function PageTop({ title, fallback, right }: { title: string; fallback: string; right?: ReactNode }) {
  const router = useRouter();
  return (
    <Stack direction="row" spacing={1.5} sx={{ alignItems: "center" }}>
      <ButtonBase
        aria-label="뒤로"
        onClick={() => (window.history.length > 1 ? router.back() : router.push(fallback))}
        sx={{ ...brutal(C.paper, true), width: 44, height: 44, borderRadius: "12px", flexShrink: 0 }}
      >
        <ArrowBackRoundedIcon />
      </ButtonBase>
      <Typography variant="h4" component="h1" sx={{ fontSize: "1.8rem", flex: 1 }}>
        {title}
      </Typography>
      {right}
    </Stack>
  );
}
