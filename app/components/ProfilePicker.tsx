"use client";

import Autocomplete from "@mui/material/Autocomplete";
import Box from "@mui/material/Box";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { PublicKey } from "@solana/web3.js";
import { useMemo, useState } from "react";

import { ROLE_LABEL, parseKey, roleOf, shortKey, type RoleKey } from "@/lib/escrow";
import { C, MONO_FONT } from "@/lib/theme";
import { useAppState } from "./AppState";

type Opt = { wallet: string; name: string; org: string };

/**
 * 가입한 {role} 목록에서 이름으로 고르거나 지갑 주소를 직접 붙여넣는 입력.
 * onChange 로 "가입된 해당 역할의 지갑"일 때만 PublicKey 를, 아니면 null 을 전달한다.
 */
export function ProfilePicker({ role, label, exclude, onChange }: { role: RoleKey; label: string; exclude?: PublicKey | null; onChange: (k: PublicKey | null) => void }) {
  const { profiles } = useAppState();
  const [input, setInput] = useState("");

  const options = useMemo<Opt[]>(
    () =>
      [...profiles.values()]
        .filter((p) => roleOf(p) === role && !(exclude && p.wallet.equals(exclude)))
        .map((p) => ({ wallet: p.wallet.toBase58(), name: p.name, org: p.org })),
    [profiles, role, exclude],
  );

  const resolve = (text: string) => {
    const k = parseKey(text);
    const p = k ? profiles.get(k.toBase58()) : null;
    const ok = !!(k && p && roleOf(p) === role && !(exclude && k.equals(exclude)));
    onChange(ok ? k : null);
    return { k, p };
  };

  const { k, p } = useMemo(() => {
    const key = parseKey(input);
    return { k: key, p: key ? profiles.get(key.toBase58()) : null };
  }, [input, profiles]);

  const helper = !input
    ? `가입한 ${ROLE_LABEL[role]} ${options.length}${role === "driver" ? "명" : "곳"}`
    : !k
      ? "목록에서 고르거나 지갑 주소를 붙여넣으세요"
      : !p
        ? `가입하지 않은 지갑입니다`
        : roleOf(p) !== role
          ? `${ROLE_LABEL[roleOf(p)]}(으)로 가입된 지갑입니다`
          : exclude && k.equals(exclude)
            ? "본인 지갑은 지정할 수 없습니다"
            : `✓ ${p.name}${p.org ? ` · ${p.org}` : ""}`;
  const isError = !!input && !(k && p && roleOf(p) === role && !(exclude && k.equals(exclude)));

  return (
    <Autocomplete<Opt, false, false, true>
      freeSolo
      options={options}
      filterOptions={(opts, state) => {
        const q = state.inputValue.trim().toLowerCase();
        return q ? opts.filter((o) => o.name.toLowerCase().includes(q) || o.org.toLowerCase().includes(q) || o.wallet.toLowerCase().startsWith(q)) : opts;
      }}
      getOptionLabel={(o) => (typeof o === "string" ? o : o.wallet)}
      inputValue={input}
      onInputChange={(_, v) => {
        setInput(v);
        resolve(v);
      }}
      renderOption={(props, o) => {
        const { key, ...rest } = props as typeof props & { key: string };
        return (
          <Box component="li" key={key} {...rest} sx={{ display: "flex", flexDirection: "column", alignItems: "flex-start !important" }}>
            <Typography sx={{ fontWeight: 700 }}>
              {o.name} {o.org && <Typography component="span" variant="body2" sx={{ color: C.muted }}>· {o.org}</Typography>}
            </Typography>
            <Typography sx={{ fontFamily: MONO_FONT, fontSize: 12, color: C.muted }}>{shortKey(o.wallet, 6)}</Typography>
          </Box>
        );
      }}
      renderInput={(params) => (
        <TextField
          {...params}
          label={label}
          placeholder="이름 검색 또는 주소 붙여넣기"
          error={isError}
          helperText={helper}
          slotProps={{ ...params.slotProps, htmlInput: { ...params.slotProps.htmlInput, style: { fontFamily: MONO_FONT, fontSize: 14 } } }}
        />
      )}
    />
  );
}
