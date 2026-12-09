import { DEV_TOOLS, MOCK_SECRETS } from "./devMock";

// 원청 브라우저에만 보관되는 QR 비밀값 (온체인에는 해시만 저장됨)
const KEY = "port-escrow:secrets";

function readAll(): Record<string, string> {
  try {
    return JSON.parse(localStorage.getItem(KEY) || "{}");
  } catch {
    return {};
  }
}

export function saveSecret(job: string, secret: string) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...readAll(), [job]: secret }));
  } catch {}
}

export function loadSecret(job: string): string | null {
  return readAll()[job] ?? (DEV_TOOLS ? (MOCK_SECRETS.get(job) ?? null) : null);
}

export function settleUrl(job: string, secret: string) {
  const base = process.env.NEXT_PUBLIC_APP_URL || window.location.origin;
  return `${base.replace(/\/$/, "")}/settle?jobId=${job}&secret=${secret}`;
}
