import Container from "@mui/material/Container";
import { Suspense } from "react";

import SettleView, { SettleSkeleton } from "@/components/SettleView";

export const metadata = { title: "도착 인증 · 즉시 정산 | 부산항 운임 에스크로" };

export default function SettlePage() {
  return (
    <Container maxWidth="sm" sx={{ pt: 1 }}>
      {/* useSearchParams 는 요청 시점 값이므로 Suspense 경계 필요 (cacheComponents) */}
      <Suspense fallback={<SettleSkeleton />}>
        <SettleView />
      </Suspense>
    </Container>
  );
}
