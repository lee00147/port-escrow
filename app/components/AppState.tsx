"use client";

import { useConnection } from "@solana/wallet-adapter-react";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

import { DEV_TOOLS, MOCK_JOBS, MOCK_PROFILES } from "@/lib/devMock";
import { JOB_ACCOUNT_SIZE, getReadonlyProgram, type JobWithKey, type RoleKey, type UserProfile } from "@/lib/escrow";
import { useMounted } from "@/lib/useMounted";

type Toast = { id: number; kind: "ok" | "err" | "info"; text: string; sig?: string };

type AppState = {
  jobs: JobWithKey[];
  jobsLoading: boolean;
  jobsError: string | null;
  /** 지갑 주소(base58) → 온체인 회원 프로필 */
  profiles: Map<string, UserProfile>;
  selectedJob: string | null;
  selectJob: (k: string | null) => void;
  /** 트랜잭션 직후 호출 → 일감 목록·잔액 즉시 갱신 */
  refresh: () => void;
  tick: number;
  /** 랜딩의 역할 선택 단계 열림 여부 (헤더 '대시보드'에서도 열 수 있도록 전역) */
  startOpen: boolean;
  setStartOpen: (v: boolean) => void;
  /** [개발자 도구] 지갑 없이 해당 역할 대시보드를 목업 데이터로 미리보기 */
  devPreview: RoleKey | null;
  setDevPreview: (r: RoleKey | null) => void;
  toasts: Toast[];
  toast: (t: Omit<Toast, "id">) => void;
  dismiss: (id: number) => void;
};

const Ctx = createContext<AppState | null>(null);
const SELECTED_KEY = "port-escrow:selected-job";
// 공용 Devnet RPC 는 getProgramAccounts 요청 한도가 낮아(429) 넉넉하게 폴링
const POLL_MS = 20000;

const PREVIEW_KEY = "port-escrow:dev-preview";

function readPreview(): RoleKey | null {
  if (!DEV_TOOLS) return null;
  try {
    const v = sessionStorage.getItem(PREVIEW_KEY);
    return v === "client" || v === "broker" || v === "driver" ? v : null;
  } catch {
    return null;
  }
}

function readSaved(): string | null {
  try {
    return localStorage.getItem(SELECTED_KEY);
  } catch {
    return null;
  }
}

export function AppStateProvider({ children }: { children: ReactNode }) {
  const { connection } = useConnection();
  const program = useMemo(() => getReadonlyProgram(connection), [connection]);

  const [jobs, setJobs] = useState<JobWithKey[]>([]);
  const [jobsLoading, setJobsLoading] = useState(true);
  const [jobsError, setJobsError] = useState<string | null>(null);
  const [profiles, setProfiles] = useState<Map<string, UserProfile>>(() => new Map());
  // undefined = 아직 사용자가 고르지 않음 → 저장된 값 사용
  const [chosenJob, setSelectedJob] = useState<string | null | undefined>(undefined);
  const mounted = useMounted();
  const selectedJob = chosenJob !== undefined ? chosenJob : mounted ? readSaved() : null;
  const [tick, setTick] = useState(0);
  const [startOpen, setStartOpen] = useState(false);
  // undefined = 저장된 값 사용 (새로고침해도 미리보기 유지)
  const [chosenPreview, setChosenPreview] = useState<RoleKey | null | undefined>(undefined);
  const devPreview = chosenPreview !== undefined ? chosenPreview : mounted ? readPreview() : null;
  const setDevPreview = useCallback((r: RoleKey | null) => {
    if (!DEV_TOOLS) return;
    setChosenPreview(r);
    try {
      if (r) sessionStorage.setItem(PREVIEW_KEY, r);
      else sessionStorage.removeItem(PREVIEW_KEY);
    } catch {}
  }, []);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const toastId = useRef(0);

  const selectJob = useCallback((k: string | null) => {
    setSelectedJob(k);
    try {
      if (k) localStorage.setItem(SELECTED_KEY, k);
      else localStorage.removeItem(SELECTED_KEY);
    } catch {}
  }, []);

  const refresh = useCallback(() => setTick((t) => t + 1), []);

  // 전체 일감 목록: program.account.jobEscrow.all()  (미리보기 중에는 조회하지 않음)
  useEffect(() => {
    if (devPreview) return;
    let cancelled = false;
    const load = async () => {
      try {
        const [all, profs] = await Promise.all([
          program.account.jobEscrow.all([{ dataSize: JOB_ACCOUNT_SIZE }]) as Promise<JobWithKey[]>,
          program.account.userProfile.all(),
        ]);
        all.sort((a, b) => b.account.createdAt.cmp(a.account.createdAt));
        if (!cancelled) {
          setJobs(all);
          setProfiles(new Map(profs.map((p) => [p.account.wallet.toBase58(), p.account])));
          setJobsError(null);
        }
      } catch (e) {
        if (!cancelled) setJobsError(String((e as Error).message ?? e));
      } finally {
        if (!cancelled) setJobsLoading(false);
      }
    };
    load();
    const t = setInterval(() => !document.hidden && load(), POLL_MS);
    return () => {
      cancelled = true;
      clearInterval(t);
    };
  }, [program, tick, devPreview]);

  const dismiss = useCallback((id: number) => setToasts((ts) => ts.filter((t) => t.id !== id)), []);
  const toast = useCallback(
    (t: Omit<Toast, "id">) => {
      const id = ++toastId.current;
      setToasts((ts) => [...ts.slice(-3), { ...t, id }]);
      setTimeout(() => dismiss(id), t.kind === "err" ? 12000 : 8000);
    },
    [dismiss],
  );

  const value = useMemo(
    () =>
      devPreview
        ? { jobs: MOCK_JOBS, jobsLoading: false, jobsError: null, profiles: MOCK_PROFILES, selectedJob, selectJob, refresh, tick, startOpen, setStartOpen, devPreview, setDevPreview, toasts, toast, dismiss }
        : { jobs, jobsLoading, jobsError, profiles, selectedJob, selectJob, refresh, tick, startOpen, setStartOpen, devPreview, setDevPreview, toasts, toast, dismiss },
    [jobs, jobsLoading, jobsError, profiles, selectedJob, selectJob, refresh, tick, startOpen, devPreview, setDevPreview, toasts, toast, dismiss],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAppState() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useAppState must be used inside AppStateProvider");
  return v;
}
