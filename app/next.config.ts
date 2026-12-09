import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  // 시연 시 휴대폰(같은 Wi-Fi)에서 LAN IP 로 dev 서버에 접속할 수 있도록 허용
  allowedDevOrigins: ["192.168.*.*", "10.*.*.*", "172.16.*.*", "*.local"],
  turbopack: {
    // @anchor-lang/core 브라우저 번들의 NodeWallet 경로가 require("fs") 를 참조함 → 브라우저에서는 빈 모듈로 대체
    resolveAlias: {
      fs: { browser: "./lib/shims/empty.js" },
    },
  },
};

export default nextConfig;
