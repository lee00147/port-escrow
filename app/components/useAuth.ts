"use client";

import { useWallet } from "@solana/wallet-adapter-react";

import { MOCK_ME } from "@/lib/devMock";
import { roleOf, type RoleKey, type UserProfile } from "@/lib/escrow";
import { useAppState } from "./AppState";

export type AuthState =
  | { status: "loading" }
  | { status: "disconnected" }
  | { status: "unregistered" }
  | { status: "ready"; profile: UserProfile; role: RoleKey };

/** 로그인 = 지갑 연결 + 온체인 프로필 조회 */
export function useAuth(): AuthState {
  const { publicKey, connecting } = useWallet();
  const { profiles, jobsLoading, devPreview } = useAppState();
  if (devPreview) {
    const profile = profiles.get(MOCK_ME[devPreview].toBase58());
    if (profile) return { status: "ready", profile, role: devPreview };
  }
  if (connecting) return { status: "loading" };
  if (!publicKey) return { status: "disconnected" };
  if (jobsLoading) return { status: "loading" };
  const profile = profiles.get(publicKey.toBase58());
  if (!profile) return { status: "unregistered" };
  return { status: "ready", profile, role: roleOf(profile) };
}

/** 주소 → "이름" (가입자면) */
export function useNameOf() {
  const { profiles } = useAppState();
  return (k: { toBase58(): string } | string) => profiles.get(typeof k === "string" ? k : k.toBase58())?.name ?? null;
}
