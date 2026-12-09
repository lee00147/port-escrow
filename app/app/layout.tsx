import { AppRouterCacheProvider } from "@mui/material-nextjs/v16-appRouter";
import type { Metadata, Viewport } from "next";
import { Gugi, IBM_Plex_Sans_KR } from "next/font/google";

import Providers from "@/components/Providers";
import { SiteHeader } from "@/components/SiteHeader";
import { DevTools } from "@/components/DevTools";
import { StartDialog } from "@/components/StartDialog";
import { Toasts } from "@/components/ui";
import "./globals.css";

// 제목·버튼·금액: Gugi (Figma 기준) / 본문·입력: IBM Plex Sans KR
const gugi = Gugi({ weight: "400", subsets: ["latin"], display: "swap", variable: "--font-gugi" });
const plex = IBM_Plex_Sans_KR({
  weight: ["300", "400", "500", "600", "700"],
  subsets: ["latin"],
  display: "swap",
  variable: "--font-plex",
});

export const metadata: Metadata = {
  title: "부산항 운임 에스크로",
  description: "부산항 배후단지 화물기사 임금체불 방지용 Solana 에스크로 정산 MVP",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#0088FF" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko" className={`${gugi.variable} ${plex.variable}`}>
      <body>
        <AppRouterCacheProvider>
          <Providers>
            <SiteHeader />
            {children}
            <StartDialog />
            <DevTools />
            <Toasts />
          </Providers>
        </AppRouterCacheProvider>
      </body>
    </html>
  );
}
