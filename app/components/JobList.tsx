"use client";

import AddRoundedIcon from "@mui/icons-material/AddRounded";
import Box from "@mui/material/Box";
import ButtonBase from "@mui/material/ButtonBase";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import NextLink from "next/link";

import { formatUsdc, statusOf, type JobWithKey } from "@/lib/escrow";
import { C, DISPLAY_FONT, brutal } from "@/lib/theme";
import { RouteLine, StageDots, StatusTile } from "./visual";

/** 일감 추가 + 버튼 */
export function PlusButton({ href, label }: { href: string; label: string }) {
  return (
    <ButtonBase component={NextLink} href={href} aria-label={label} sx={{ ...brutal(C.blue, true), height: 44, px: 1.5, gap: 0.5, borderRadius: "12px", fontFamily: DISPLAY_FONT, fontSize: "1rem" }}>
      <AddRoundedIcon sx={{ fontSize: 26 }} />
      새 일감
    </ButtonBase>
  );
}

/** 운송장 스타일 리스트: [상태 타일] 출발→도착 경로선 | 금액 + 진행 점 */
export function JobList({ jobs, empty }: { jobs: JobWithKey[]; empty: string }) {
  if (jobs.length === 0) {
    return (
      <Box sx={{ ...brutal(C.paper), boxShadow: "none", borderStyle: "dashed", borderRadius: "16px", p: 3, textAlign: "center" }}>
        <Typography sx={{ fontWeight: 700 }}>{empty}</Typography>
      </Box>
    );
  }
  return (
    <Box sx={{ ...brutal(C.paper), borderRadius: "18px", overflow: "hidden" }}>
      {jobs.map((j, i) => {
        const a = j.account;
        const st = statusOf(a);
        return (
          <ButtonBase
            key={j.publicKey.toBase58()}
            component={NextLink}
            href={`/job?id=${j.publicKey.toBase58()}`}
            sx={{
              display: "flex",
              width: "100%",
              alignItems: "center",
              gap: 1.5,
              px: 1.5,
              py: 1.5,
              textAlign: "left",
              borderTop: i ? `2px solid ${C.ink}` : "none",
              opacity: st === "cancelled" ? 0.6 : 1,
              transition: "box-shadow .1s, background-color .1s",
              "&:hover": { boxShadow: `inset 0 0 0 3px ${C.ink}`, bgcolor: C.skyLight },
            }}
          >
            <StatusTile status={st} />
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <RouteLine route={a.route} />
            </Box>
            <Stack sx={{ alignItems: "flex-end", flexShrink: 0 }} spacing={0.75}>
              <Typography sx={{ fontFamily: DISPLAY_FONT, fontSize: "1.2rem", lineHeight: 1 }}>
                {formatUsdc(a.totalAmount)}
                <Typography component="span" sx={{ fontSize: "0.65rem", fontWeight: 800, ml: 0.4 }}>USDC</Typography>
              </Typography>
              <StageDots status={st} />
            </Stack>
          </ButtonBase>
        );
      })}
    </Box>
  );
}
