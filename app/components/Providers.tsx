"use client";

import { Buffer } from "buffer";
import { ConnectionProvider, WalletProvider } from "@solana/wallet-adapter-react";
import { WalletModalProvider } from "@solana/wallet-adapter-react-ui";
import CssBaseline from "@mui/material/CssBaseline";
import { ThemeProvider } from "@mui/material/styles";
import type { ReactNode } from "react";

import { RPC_URL } from "@/lib/escrow";
import theme from "@/lib/theme";
import { AppStateProvider } from "./AppState";

import "@solana/wallet-adapter-react-ui/styles.css";

// web3.js / Anchor 브라우저 번들이 전역 Buffer 를 기대하는 경우 대비
if (typeof globalThis !== "undefined" && !(globalThis as { Buffer?: unknown }).Buffer) {
  (globalThis as { Buffer?: unknown }).Buffer = Buffer;
}

export default function Providers({ children }: { children: ReactNode }) {
  // wallets=[] → Wallet Standard 지갑(Phantom, Solflare, Backpack 등) 자동 감지
  // Android Chrome 에서는 Mobile Wallet Adapter 가 자동 추가됨
  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <ConnectionProvider endpoint={RPC_URL} config={{ commitment: "confirmed" }}>
        <WalletProvider wallets={[]} autoConnect>
          <WalletModalProvider>
            <AppStateProvider>{children}</AppStateProvider>
          </WalletModalProvider>
        </WalletProvider>
      </ConnectionProvider>
    </ThemeProvider>
  );
}
