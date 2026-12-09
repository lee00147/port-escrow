import { Suspense } from "react";

import JobDetail, { JobDetailSkeleton } from "@/components/JobDetail";

export const metadata = { title: "진행상황 | 부산항 운임 에스크로" };

export default function Page() {
  // useSearchParams 는 요청 시점 값이므로 Suspense 경계 필요 (cacheComponents)
  return (
    <Suspense fallback={<JobDetailSkeleton />}>
      <JobDetail />
    </Suspense>
  );
}
