"use client";

import { AnchorProvider } from "@anchor-lang/core";
import { useAnchorWallet, useConnection, useWallet } from "@solana/wallet-adapter-react";
import {
  TransactionMessage,
  VersionedTransaction,
  type TransactionInstruction,
} from "@solana/web3.js";
import { useCallback, useMemo, useState } from "react";

import { MOCK_ME } from "@/lib/devMock";
import { explainError, getProgram, getReadonlyProgram } from "@/lib/escrow";
import { useAppState } from "./AppState";

/**
 * 지갑 연결 상태에 맞는 Program 과, "시뮬레이션 → 지갑 서명/전송 → 확인" 을
 * 한 번에 처리하는 send() 를 제공한다.
 */
export function useEscrow() {
  const { connection } = useConnection();
  const anchorWallet = useAnchorWallet();
  const { publicKey: walletKey, sendTransaction } = useWallet();
  const { refresh, toast, devPreview } = useAppState();
  const publicKey = devPreview ? MOCK_ME[devPreview] : walletKey;
  const [pending, setPending] = useState<string | null>(null);

  const program = useMemo(() => {
    if (!anchorWallet) return getReadonlyProgram(connection);
    return getProgram(new AnchorProvider(connection, anchorWallet, { commitment: "confirmed" }));
  }, [connection, anchorWallet]);

  const send = useCallback(
    async (label: string, buildIxs: () => Promise<TransactionInstruction[]>): Promise<string | null> => {
      if (devPreview) {
        toast({ kind: "info", text: `미리보기 모드라 '${label}' 트랜잭션은 보내지 않았습니다` });
        return null;
      }
      if (!publicKey) {
        toast({ kind: "err", text: "먼저 지갑을 연결하세요" });
        return null;
      }
      setPending(label);
      let logs: string[] | null = null;
      try {
        const ixs = await buildIxs();
        const { blockhash, lastValidBlockHeight } = await connection.getLatestBlockhash("confirmed");
        const tx = new VersionedTransaction(
          new TransactionMessage({ payerKey: publicKey, recentBlockhash: blockhash, instructions: ixs }).compileToV0Message(),
        );

        // 1) 서명 전 시뮬레이션: 컨트랙트 에러를 사람이 읽을 수 있게 미리 보여줌
        const sim = await connection.simulateTransaction(tx, { sigVerify: false, commitment: "confirmed" });
        if (sim.value.err) {
          logs = sim.value.logs ?? null;
          throw new Error(JSON.stringify(sim.value.err));
        }

        // 2) 지갑 서명 + 전송, 3) 확정 대기
        const sig = await sendTransaction(tx, connection, { skipPreflight: true });
        const res = await connection.confirmTransaction({ signature: sig, blockhash, lastValidBlockHeight }, "confirmed");
        if (res.value.err) throw new Error(JSON.stringify(res.value.err));

        toast({ kind: "ok", text: `${label} 완료`, sig });
        refresh();
        return sig;
      } catch (e) {
        console.error(label, e, logs);
        toast({ kind: "err", text: `${label} 실패: ${explainError(e, logs)}` });
        return null;
      } finally {
        setPending(null);
      }
    },
    [publicKey, devPreview, connection, sendTransaction, toast, refresh],
  );

  return { program, publicKey, connection, send, pending };
}
