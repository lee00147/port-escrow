"use client";

import { AccountLayout } from "@solana/spl-token";
import { useConnection } from "@solana/wallet-adapter-react";
import { PublicKey } from "@solana/web3.js";
import { useEffect, useMemo, useState } from "react";

import { MOCK_BALANCES } from "@/lib/devMock";

import { useAppState } from "./AppState";

/**
 * 토큰 계좌 목록의 잔액을 실시간 조회한다.
 * - WebSocket onAccountChange 구독(실시간) + 15초 폴링 fallback + 트랜잭션 직후 refresh
 * - 계좌가 없거나(미생성/닫힘) 하면 0n
 */
export function useTokenBalances(accounts: (PublicKey | null)[]) {
  const { connection } = useConnection();
  const { tick, devPreview } = useAppState();
  const keyStr = accounts.map((a) => a?.toBase58() ?? "-").join(",");
  const keys = useMemo(
    () => keyStr.split(",").map((s) => (s === "-" ? null : new PublicKey(s))),
    [keyStr],
  );
  const [balances, setBalances] = useState<(bigint | null)[]>(() => keys.map(() => null));
  const [bump, setBump] = useState(0);

  useEffect(() => {
    if (devPreview) return;
    let cancelled = false;
    const real = keys.filter((k): k is PublicKey => !!k);
    const load = async () => {
      if (real.length === 0) {
        setBalances(keys.map(() => null));
        return;
      }
      try {
        const infos = await connection.getMultipleAccountsInfo(real, "confirmed");
        if (cancelled) return;
        let i = 0;
        setBalances(
          keys.map((k) => {
            if (!k) return null;
            const info = infos[i++];
            if (!info || info.data.length < AccountLayout.span) return 0n;
            return AccountLayout.decode(info.data).amount;
          }),
        );
      } catch {
        /* 일시적 RPC 오류는 다음 폴링에서 회복 */
      }
    };
    load();
    const poll = setInterval(() => !document.hidden && load(), 15000);
    const subs = real.map((k) => connection.onAccountChange(k, () => setBump((b) => b + 1), { commitment: "confirmed" }));
    return () => {
      cancelled = true;
      clearInterval(poll);
      subs.forEach((s) => connection.removeAccountChangeListener(s).catch(() => {}));
    };
  }, [connection, keys, tick, bump, devPreview]);

  if (devPreview) return keys.map((k) => (k ? (MOCK_BALANCES.get(k.toBase58()) ?? 0n) : null));
  return balances;
}

export function useSolBalance(owner: PublicKey | null) {
  const { connection } = useConnection();
  const { tick, devPreview } = useAppState();
  const [lamports, setLamports] = useState<number | null>(null);
  useEffect(() => {
    if (!owner || devPreview) return;
    let cancelled = false;
    const load = () =>
      connection
        .getBalance(owner, "confirmed")
        .then((v) => !cancelled && setLamports(v))
        .catch(() => {});
    load();
    const t = setInterval(() => !document.hidden && load(), 20000);
    return () => {
      cancelled = true;
      clearInterval(t);
    };
  }, [connection, owner, tick, devPreview]);
  if (devPreview) return owner ? 1_500_000_000 : null;
  return owner ? lamports : null;
}
