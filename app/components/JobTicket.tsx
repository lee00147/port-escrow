"use client";

import Box from "@mui/material/Box";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import type { ReactNode } from "react";

import { formatUsdc, statusOf, type JobEscrow, type JobStatusKey } from "@/lib/escrow";
import { C, DISPLAY_FONT, brutal } from "@/lib/theme";
import { RouteLine, STATUS_TONE, StageDots } from "./visual";

export const STATUS_TEXT: Record<JobStatusKey, string> = { deposited: "배차 대기", assigned: "운송 중", settled: "정산 완료", cancelled: "취소됨" };

const fmtTime = (t: { toNumber(): number }) =>
  new Date(t.toNumber() * 1000).toLocaleString("ko-KR", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" });

/** 운송장 카드: 상태 띠 · 경로선 · 절취선 · 금액 */
export function JobTicket({ account, amountLabel = "총 운임", amount, footerRight }: { account: JobEscrow; amountLabel?: string; amount?: ReactNode; footerRight?: ReactNode }) {
  const st = statusOf(account);
  return (
    <Box sx={{ ...brutal(C.paper), borderRadius: "22px", boxShadow: `6px 6px 0 ${C.ink}`, overflow: "hidden" }}>
      <Stack direction="row" sx={{ bgcolor: STATUS_TONE[st].bg, borderBottom: `3px solid ${C.ink}`, px: 2, py: 1.25, alignItems: "center" }}>
        <Stack direction="row" spacing={1} sx={{ alignItems: "center", flex: 1 }}>
          {STATUS_TONE[st].icon}
          <Typography sx={{ fontFamily: DISPLAY_FONT, fontSize: "1.05rem" }}>{STATUS_TEXT[st]}</Typography>
        </Stack>
        <StageDots status={st} fill={STATUS_TONE[st].bg === C.blue ? C.paper : C.blue} />
      </Stack>
      <Box sx={{ px: 2, pt: 2, pb: 1.75 }}>
        <RouteLine route={account.route} size="lg" />
      </Box>
      {/* 절취선 */}
      <Box sx={{ position: "relative", borderTop: `3px dashed ${C.ink}` }}>
        <Box sx={{ position: "absolute", left: -12, top: -12, width: 21, height: 21, borderRadius: "50%", bgcolor: C.page, border: `3px solid ${C.ink}` }} />
        <Box sx={{ position: "absolute", right: -12, top: -12, width: 21, height: 21, borderRadius: "50%", bgcolor: C.page, border: `3px solid ${C.ink}` }} />
      </Box>
      <Stack direction="row" sx={{ px: 2, py: 1.5, alignItems: "flex-end" }}>
        <Box sx={{ flex: 1 }}>
          <Typography sx={{ fontWeight: 700, fontSize: "0.8rem", opacity: 0.6 }}>{amountLabel}</Typography>
          <Typography sx={{ fontFamily: DISPLAY_FONT, fontSize: "2.1rem", lineHeight: 1.1 }}>
            {amount ?? formatUsdc(account.totalAmount)}
            <Typography component="span" sx={{ fontFamily: DISPLAY_FONT, fontSize: "0.9rem", ml: 0.5 }}>USDC</Typography>
          </Typography>
        </Box>
        {footerRight ?? (
          <Stack sx={{ alignItems: "flex-end" }}>
            <Typography sx={{ fontWeight: 700, fontSize: "0.75rem", opacity: 0.6 }}>등록 {fmtTime(account.createdAt)}</Typography>
            {account.settledAt.toNumber() > 0 && (
              <Typography sx={{ fontWeight: 700, fontSize: "0.75rem", opacity: 0.6 }}>
                {st === "cancelled" ? "취소" : "정산"} {fmtTime(account.settledAt)}
              </Typography>
            )}
          </Stack>
        )}
      </Stack>
    </Box>
  );
}
