"use client";

import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import { LAMPORTS_PER_SOL } from "@solana/web3.js";
import { useState } from "react";

import { useAppState } from "./AppState";

export function useAirdrop() {
  const { connection } = useConnection();
  const { publicKey } = useWallet();
  const { toast, refresh } = useAppState();
  const [loading, setLoading] = useState(false);
  const airdrop = async () => {
    if (!publicKey) return;
    setLoading(true);
    try {
      const sig = await connection.requestAirdrop(publicKey, LAMPORTS_PER_SOL);
      await connection.confirmTransaction(sig, "confirmed");
      toast({ kind: "ok", text: "1 SOL 받기 완료", sig });
      refresh();
    } catch {
      toast({ kind: "err", text: "에어드롭 한도 초과 — faucet.solana.com 에서 받아주세요" });
    } finally {
      setLoading(false);
    }
  };
  return { airdrop, loading };
}
