"use client";

import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import ButtonBase from "@mui/material/ButtonBase";
import IconButton from "@mui/material/IconButton";
import Slider from "@mui/material/Slider";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import type { PublicKey } from "@solana/web3.js";
import { useState } from "react";

import {
  MAX_EXTRA_PARTIES,
  MAX_FEE_BPS,
  PARTY_LABEL,
  buildAssignIxs,
  formatUsdc,
  pctLabel,
  splitByParties,
  type ExtraParty,
  type JobWithKey,
  type PartyKindKey,
} from "@/lib/escrow";
import { C, DISPLAY_FONT, brutal } from "@/lib/theme";
import { useAppState } from "./AppState";
import { ProfilePicker } from "./ProfilePicker";
import { useEscrow } from "./useEscrow";

const ASSIGN = "배차 확정";
const KINDS: PartyKindKey[] = ["plate", "referral", "carrier"];
/** 분할 막대의 중간 단계 색 (나 → 추가 단계 순) */
const SEG = [C.sky, "#FFD166", "#C4B5FD"];

type Row = { id: number; wallet: PublicKey | null; kind: PartyKindKey; pct: string };

const toBps = (pct: string) => {
  const n = Number(pct);
  return pct.trim() !== "" && Number.isFinite(n) && n >= 0 ? Math.round(n * 100) : null;
};

function PctInput({ value, onChange, label, error }: { value: string; onChange: (v: string) => void; label: string; error?: boolean }) {
  return (
    <Stack direction="row" sx={{ alignItems: "baseline" }}>
      <TextField
        variant="standard"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        error={error}
        slotProps={{ htmlInput: { inputMode: "decimal", "aria-label": label, style: { fontFamily: DISPLAY_FONT, fontSize: "1.7rem", textAlign: "right", width: 60, padding: 0 } } }}
        sx={{ "& .MuiInput-underline:before": { borderBottomWidth: 3, borderColor: C.ink } }}
      />
      <Typography sx={{ fontFamily: DISPLAY_FONT, fontSize: "1.1rem", ml: 0.5 }}>%</Typography>
    </Stack>
  );
}

/** 배차 확정 폼 (진행상황 페이지에서 배차 중간업체에게 표시) */
export function AssignForm({ job }: { job: JobWithKey }) {
  const { program, publicKey, send, pending } = useEscrow();
  const { selectJob, profiles } = useAppState();
  const [driver, setDriver] = useState<PublicKey | null>(null);
  const [feePct, setFeePct] = useState("10");
  const [rows, setRows] = useState<Row[]>([]);
  const [nextId, setNextId] = useState(1);

  const myBps = toBps(feePct);
  const rowBps = rows.map((r) => toBps(r.pct));
  const extrasBps = rowBps.reduce<number>((s, b) => s + (b ?? 0), 0);
  const totalBps = (myBps ?? 0) + extrasBps;
  const overCap = totalBps > MAX_FEE_BPS;
  const wallets = rows.map((r) => r.wallet?.toBase58() ?? "");
  const dupe = wallets.some((w, i) => w && (wallets.indexOf(w) !== i || w === driver?.toBase58()));
  const rowsValid = rows.every((r, i) => r.wallet && rowBps[i] !== null);
  const valid = !!driver && myBps !== null && rowsValid && !overCap && !dupe;

  const split = splitByParties(job.account.totalAmount, myBps ?? 0, rowBps.map((b) => ({ feeBps: b ?? 0 })));
  const segs = [
    { label: "나", bps: myBps ?? 0, amount: split.broker, color: SEG[0] },
    ...rows.map((r, i) => ({
      label: r.wallet ? (profiles.get(r.wallet.toBase58())?.name ?? PARTY_LABEL[r.kind]) : PARTY_LABEL[r.kind],
      sub: PARTY_LABEL[r.kind],
      bps: rowBps[i] ?? 0,
      amount: split.others[i],
      color: SEG[i + 1],
    })),
  ];
  const update = (id: number, patch: Partial<Row>) => setRows((rs) => rs.map((r) => (r.id === id ? { ...r, ...patch } : r)));

  return (
    <Box sx={{ ...brutal(C.paper), borderRadius: "22px", boxShadow: `6px 6px 0 ${C.ink}`, p: 2 }}>
      <Stack spacing={2.25}>
        <ProfilePicker role="driver" label="기사" exclude={publicKey} onChange={setDriver} />

        {/* 내 수수료 */}
        <Box>
          <Stack direction="row" sx={{ alignItems: "flex-end", justifyContent: "space-between", mb: 0.5 }}>
            <Typography sx={{ fontWeight: 800 }}>내 수수료</Typography>
            <PctInput value={feePct} onChange={setFeePct} label="내 수수료율" error={myBps === null} />
          </Stack>
          <Box sx={{ px: 1.25 }}>
            <Slider
              aria-label="내 수수료율 슬라이더"
              value={Math.min((myBps ?? 0) / 100, (MAX_FEE_BPS - extrasBps) / 100)}
              min={0}
              max={Math.max(0, (MAX_FEE_BPS - extrasBps) / 100)}
              step={0.5}
              onChange={(_, v) => setFeePct(String(v))}
            />
          </Box>
        </Box>

        {/* 다른 중간 단계 */}
        <Box>
          <Stack direction="row" sx={{ alignItems: "center", justifyContent: "space-between" }}>
            <Typography sx={{ fontWeight: 800 }}>다른 중간 단계</Typography>
            <Typography sx={{ fontSize: "0.8rem", fontWeight: 700, color: C.muted }}>번호판·일감 소개 등 최대 {MAX_EXTRA_PARTIES}곳</Typography>
          </Stack>
          <Stack spacing={1.25} sx={{ mt: 1 }}>
            {rows.map((r, i) => (
              <Box key={r.id} sx={{ border: `3px solid ${C.ink}`, borderRadius: "16px", p: 1.25, bgcolor: C.page }}>
                <Stack direction="row" spacing={0.75} sx={{ mb: 1, alignItems: "center" }}>
                  <Box sx={{ width: 14, height: 14, borderRadius: "4px", border: `2px solid ${C.ink}`, bgcolor: SEG[i + 1], flexShrink: 0 }} />
                  {KINDS.map((k) => (
                    <ButtonBase
                      key={k}
                      onClick={() => update(r.id, { kind: k })}
                      sx={{ px: 1, py: 0.4, borderRadius: "999px", border: `2px solid ${C.ink}`, fontWeight: 800, fontSize: "0.78rem", bgcolor: r.kind === k ? C.ink : C.paper, color: r.kind === k ? C.paper : C.ink }}
                    >
                      {PARTY_LABEL[k]}
                    </ButtonBase>
                  ))}
                  <Box sx={{ flex: 1 }} />
                  <IconButton aria-label="이 단계 빼기" size="small" onClick={() => setRows((rs) => rs.filter((x) => x.id !== r.id))} sx={{ fontWeight: 900 }}>
                    ✕
                  </IconButton>
                </Stack>
                <Stack direction="row" spacing={1.5} sx={{ alignItems: "flex-start" }}>
                  <Box sx={{ flex: 1, minWidth: 0 }}>
                    <ProfilePicker role="broker" label={PARTY_LABEL[r.kind]} exclude={publicKey} onChange={(k) => update(r.id, { wallet: k })} />
                  </Box>
                  <Box sx={{ pt: 1 }}>
                    <PctInput value={r.pct} onChange={(v) => update(r.id, { pct: v })} label={`${PARTY_LABEL[r.kind]} 수수료율`} error={rowBps[i] === null} />
                  </Box>
                </Stack>
              </Box>
            ))}
            {rows.length < MAX_EXTRA_PARTIES && (
              <ButtonBase
                onClick={() => {
                  setRows((rs) => [...rs, { id: nextId, wallet: null, kind: rs.some((x) => x.kind === "plate") ? "referral" : "plate", pct: "0" }]);
                  setNextId((n) => n + 1);
                }}
                sx={{ height: 48, borderRadius: "14px", border: `3px dashed ${C.ink}`, fontWeight: 800, fontSize: "0.95rem" }}
              >
                + 중간 단계 추가
              </ButtonBase>
            )}
          </Stack>
        </Box>

        {/* 합계와 분할 */}
        <Box>
          <Stack direction="row" sx={{ alignItems: "baseline", justifyContent: "space-between", mb: 0.75 }}>
            <Typography sx={{ fontWeight: 800 }}>중간 단계 합계</Typography>
            <Typography sx={{ fontFamily: DISPLAY_FONT, fontSize: "1.3rem", color: overCap ? "error.main" : C.ink }}>
              {pctLabel(totalBps)} <Typography component="span" sx={{ fontWeight: 700, fontSize: "0.85rem", color: C.muted }}>/ 최대 {pctLabel(MAX_FEE_BPS)}</Typography>
            </Typography>
          </Stack>
          <Stack direction="row" sx={{ height: 34, border: `3px solid ${C.ink}`, borderRadius: "10px", overflow: "hidden" }}>
            {segs.map((s, i) =>
              s.bps > 0 ? <Box key={i} sx={{ width: `${Math.min(s.bps / 100, 100)}%`, bgcolor: s.color, borderRight: `3px solid ${C.ink}`, transition: "width .2s" }} /> : null,
            )}
            <Box sx={{ flex: 1, minWidth: 0, bgcolor: C.blue, display: "grid", placeItems: "center", fontFamily: DISPLAY_FONT, fontSize: "0.85rem" }}>
              기사 {Math.max(0, 100 - totalBps / 100).toFixed(1)}%
            </Box>
          </Stack>
          {overCap && <Typography sx={{ color: "error.main", fontWeight: 700, fontSize: "0.85rem", mt: 0.75 }}>몇 곳이 끼든 합계는 {pctLabel(MAX_FEE_BPS)}까지예요</Typography>}
          {dupe && <Typography sx={{ color: "error.main", fontWeight: 700, fontSize: "0.85rem", mt: 0.75 }}>같은 업체를 두 번 넣거나 기사를 넣을 수 없어요</Typography>}
          <Stack spacing={0.5} sx={{ mt: 1.25 }}>
            {segs.map((s, i) => (
              <Stack key={i} direction="row" sx={{ alignItems: "center", justifyContent: "space-between" }}>
                <Stack direction="row" spacing={0.75} sx={{ alignItems: "center", minWidth: 0 }}>
                  <Box sx={{ width: 12, height: 12, borderRadius: "3px", border: `2px solid ${C.ink}`, bgcolor: s.color, flexShrink: 0 }} />
                  <Typography noWrap sx={{ fontWeight: 700, fontSize: "0.88rem" }}>
                    {s.label} <Typography component="span" sx={{ color: C.muted, fontSize: "0.8rem", fontWeight: 700 }}>{"sub" in s ? `${s.sub} · ` : "배차 · "}{pctLabel(s.bps)}</Typography>
                  </Typography>
                </Stack>
                <Typography sx={{ fontFamily: DISPLAY_FONT, fontSize: "1rem", flexShrink: 0 }}>{formatUsdc(s.amount)} USDC</Typography>
              </Stack>
            ))}
            <Stack direction="row" sx={{ alignItems: "center", justifyContent: "space-between", pt: 0.5, borderTop: `2px solid ${C.ink}` }}>
              <Typography sx={{ fontWeight: 800 }}>기사님 받는 돈</Typography>
              <Typography sx={{ fontFamily: DISPLAY_FONT, fontSize: "1.25rem" }}>{formatUsdc(split.driver)} USDC</Typography>
            </Stack>
          </Stack>
        </Box>

        <Button
          fullWidth
          size="large"
          sx={{ height: 56 }}
          disabled={!valid}
          loading={pending === ASSIGN}
          onClick={async () => {
            const extras: ExtraParty[] = rows.map((r, i) => ({ wallet: r.wallet!, kind: r.kind, feeBps: rowBps[i]! }));
            const sig = await send(ASSIGN, () => buildAssignIxs(program, job.publicKey, publicKey!, driver!, myBps!, extras));
            if (sig) selectJob(job.publicKey.toBase58());
          }}
        >
          배차 확정 · 이후 변경 불가
        </Button>
      </Stack>
    </Box>
  );
}
