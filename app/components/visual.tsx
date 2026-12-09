"use client";

import CheckRoundedIcon from "@mui/icons-material/CheckRounded";
import LocalShippingRoundedIcon from "@mui/icons-material/LocalShippingRounded";
import LockRoundedIcon from "@mui/icons-material/LockRounded";
import UndoRoundedIcon from "@mui/icons-material/UndoRounded";
import Box from "@mui/material/Box";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import type { ReactNode } from "react";

import type { JobStatusKey } from "@/lib/escrow";
import { C, DISPLAY_FONT } from "@/lib/theme";

export const STATUS_TONE: Record<JobStatusKey, { bg: string; icon: ReactNode }> = {
  deposited: { bg: C.skyLight, icon: <LockRoundedIcon fontSize="small" /> },
  assigned: { bg: C.sky, icon: <LocalShippingRoundedIcon fontSize="small" /> },
  settled: { bg: C.blue, icon: <CheckRoundedIcon fontSize="small" /> },
  cancelled: { bg: "#E5E7EB", icon: <UndoRoundedIcon fontSize="small" /> },
};

/** 상태 아이콘 타일 */
export function StatusTile({ status, size = 44 }: { status: JobStatusKey; size?: number }) {
  const t = STATUS_TONE[status];
  return (
    <Box sx={{ width: size, height: size, flexShrink: 0, display: "grid", placeItems: "center", bgcolor: t.bg, border: `3px solid ${C.ink}`, borderRadius: "12px" }}>
      {t.icon}
    </Box>
  );
}

export function splitRoute(route: string): [string, string] {
  const i = route.indexOf("→");
  if (i < 0) return [route, ""];
  return [route.slice(0, i).trim(), route.slice(i + 1).trim()];
}

/** 출발(빈 원) ─ ─ 도착(채운 핀) 세로 경로선 */
export function RouteLine({ route, size = "sm", invert = false }: { route: string; size?: "sm" | "lg"; invert?: boolean }) {
  const [from, to] = splitRoute(route);
  const lg = size === "lg";
  const dot = lg ? 14 : 10;
  const ink = invert ? C.paper : C.ink;
  return (
    <Stack direction="row" spacing={lg ? 1.5 : 1.1} sx={{ minWidth: 0 }}>
      <Stack sx={{ alignItems: "center", py: lg ? 0.9 : 0.6, flexShrink: 0 }}>
        <Box sx={{ width: dot, height: dot, borderRadius: "50%", border: `${lg ? 3 : 2.5}px solid ${ink}`, bgcolor: invert ? C.blue : C.paper }} />
        <Box sx={{ flex: 1, minHeight: lg ? 18 : 8, borderLeft: `${lg ? 3 : 2}px dashed ${ink}`, my: 0.25 }} />
        <Box sx={{ width: dot, height: dot, borderRadius: "50%", border: `${lg ? 3 : 2.5}px solid ${ink}`, bgcolor: invert ? C.paper : C.blue }} />
      </Stack>
      <Stack sx={{ minWidth: 0, justifyContent: "space-between" }} spacing={lg ? 1 : 0.25}>
        <Typography noWrap sx={{ fontWeight: 600, fontSize: lg ? "0.95rem" : "0.8rem", opacity: 0.75 }}>
          {from}
        </Typography>
        <Typography noWrap sx={{ fontWeight: 800, fontSize: lg ? "1.15rem" : "0.95rem" }}>
          {to || "—"}
        </Typography>
      </Stack>
    </Stack>
  );
}

const STAGE_OF: Record<JobStatusKey, number> = { deposited: 1, assigned: 2, settled: 4, cancelled: 0 };
export const STAGES = ["예치", "배차", "도착", "정산"];

/** 4단계 진행 점 (예치·배차·도착·정산) */
export function StageDots({ status, labels = false, invert = false, fill }: { status: JobStatusKey; labels?: boolean; invert?: boolean; fill?: string }) {
  const n = STAGE_OF[status];
  const ink = invert ? C.paper : C.ink;
  if (status === "cancelled") {
    return <Typography sx={{ fontFamily: DISPLAY_FONT, fontSize: labels ? "0.9rem" : "0.75rem", opacity: 0.6, textDecoration: "line-through" }}>취소</Typography>;
  }
  return (
    <Stack direction="row" spacing={labels ? 0.75 : 0.5} sx={{ alignItems: "center" }}>
      {STAGES.map((s, i) => {
        const done = i < n;
        const current = i === n && n < 4;
        return (
          <Stack key={s} sx={{ alignItems: "center" }} spacing={0.5}>
            <Box
              sx={{
                width: labels ? 34 : 10,
                height: labels ? 10 : 10,
                borderRadius: labels ? "6px" : "50%",
                border: `2px solid ${ink}`,
                bgcolor: done ? (fill ?? (invert ? C.paper : C.blue)) : "transparent",
                outline: current ? `2px dashed ${ink}` : "none",
                outlineOffset: 2,
              }}
            />
            {labels && <Typography sx={{ fontFamily: DISPLAY_FONT, fontSize: "0.7rem", opacity: done || current ? 1 : 0.55 }}>{s}</Typography>}
          </Stack>
        );
      })}
    </Stack>
  );
}

/** 살짝 기울어진 스티커 라벨 */
export function Sticker({ children, bg = C.paper, rotate = -3, sx }: { children: ReactNode; bg?: string; rotate?: number; sx?: object }) {
  return (
    <Box
      component="span"
      sx={{
        display: "inline-flex",
        alignItems: "center",
        gap: 0.5,
        px: 1.1,
        py: 0.3,
        bgcolor: bg,
        border: `2.5px solid ${C.ink}`,
        borderRadius: "8px",
        boxShadow: `2px 2px 0 ${C.ink}`,
        fontFamily: DISPLAY_FONT,
        fontSize: "0.85rem",
        color: C.ink,
        transform: `rotate(${rotate}deg)`,
        whiteSpace: "nowrap",
        ...sx,
      }}
    >
      {children}
    </Box>
  );
}

/** 컨테이너 3단 적재 + 크레인 후크 일러스트 (네오 브루탈 선화) */
export function ContainerArt({ width = 132 }: { width?: number }) {
  const ribs = (x: number, y: number) =>
    Array.from({ length: 5 }, (_, i) => <line key={`${x}-${i}`} x1={x + 10 + i * 10} y1={y + 7} x2={x + 10 + i * 10} y2={y + 27} />);
  return (
    <svg width={width} height={(width * 104) / 132} viewBox="0 0 132 104" fill="none" aria-hidden="true">
      <g stroke={C.ink} strokeWidth={3} strokeLinejoin="round" strokeLinecap="round">
        <line x1={66} y1={2} x2={66} y2={16} />
        <path d="M58 16h16v6H58z" fill={C.paper} />
        <rect x={36} y={30} width={60} height={34} rx={3} fill={C.paper} />
        <rect x={4} y={66} width={60} height={34} rx={3} fill={C.sky} />
        <rect x={68} y={66} width={60} height={34} rx={3} fill={C.skyLight} />
        <line x1={58} y1={22} x2={46} y2={30} />
        <line x1={74} y1={22} x2={86} y2={30} />
      </g>
      <g stroke={C.ink} strokeWidth={2} strokeLinecap="round">
        {ribs(36, 30)}
        {ribs(4, 66)}
        {ribs(68, 66)}
      </g>
    </svg>
  );
}

/** USDC 코인 아이콘 */
export function Coin({ size = 22 }: { size?: number }) {
  return (
    <Box
      component="span"
      sx={{
        width: size,
        height: size,
        borderRadius: "50%",
        bgcolor: C.paper,
        border: `2.5px solid ${C.ink}`,
        display: "inline-grid",
        placeItems: "center",
        fontFamily: DISPLAY_FONT,
        fontSize: size * 0.55,
        lineHeight: 1,
        color: C.blue,
        flexShrink: 0,
      }}
    >
      $
    </Box>
  );
}

/** 박스 트럭 일러스트 (기사용) */
export function TruckArt({ width = 140 }: { width?: number }) {
  return (
    <svg width={width} height={(width * 92) / 140} viewBox="0 0 140 92" fill="none" aria-hidden="true">
      <g stroke={C.ink} strokeWidth={3} strokeLinejoin="round" strokeLinecap="round">
        <rect x={4} y={12} width={86} height={56} rx={4} fill={C.sky} />
        <path d="M90 68V30h24l20 20v18z" fill={C.paper} />
        <path d="M97 36h14l13 13H97z" fill={C.skyLight} />
        <line x1={4} y1={68} x2={134} y2={68} />
        <circle cx={28} cy={72} r={11} fill={C.paper} />
        <circle cx={112} cy={72} r={11} fill={C.paper} />
      </g>
      <g stroke={C.ink} strokeWidth={2} strokeLinecap="round">
        {Array.from({ length: 6 }, (_, i) => (
          <line key={i} x1={18 + i * 12} y1={22} x2={18 + i * 12} y2={58} />
        ))}
      </g>
      <circle cx={28} cy={72} r={3.5} fill={C.ink} />
      <circle cx={112} cy={72} r={3.5} fill={C.ink} />
    </svg>
  );
}

/** 파란 히어로 블록: 스티커 + 제목 + 설명 + 일러스트 */
export function HeroBlock({ sticker, title, children, art }: { sticker?: ReactNode; title: ReactNode; children?: ReactNode; art?: ReactNode }) {
  return (
    <Box sx={{ bgcolor: C.blue, border: `3px solid ${C.ink}`, borderRadius: "22px", boxShadow: `6px 6px 0 ${C.ink}`, p: 2.25, position: "relative", overflow: "hidden", minHeight: 150 }}>
      {art && <Box sx={{ position: "absolute", right: -10, bottom: -10 }}>{art}</Box>}
      <Stack spacing={1.25} sx={{ position: "relative", pr: art ? { xs: 11, sm: 15 } : 0 }}>
        {sticker && <Box>{sticker}</Box>}
        <Typography component="h1" sx={{ fontFamily: DISPLAY_FONT, fontSize: "1.9rem", lineHeight: 1.2 }}>{title}</Typography>
        {children}
      </Stack>
    </Box>
  );
}
