import type { Metadata, Viewport } from "next";
import "./globals.css";
import { ToastProvider } from "@/components/Toast";

const BASE = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
const SITE = process.env.NEXT_PUBLIC_SITE_URL ?? "https://codn0125-prog.github.io/lazyz-online/";
const DESC = "매일 10:30, 같은 책상에 앉아 두 시간. 게으른 사람들이 서로를 붙잡아 주는 온라인 작업실.";

export const metadata: Metadata = {
  metadataBase: new URL(SITE),
  title: "게으른즈 온라인 작업실",
  description: DESC,
  icons: {
    icon: `${BASE}/favicon.png`,
    apple: `${BASE}/apple-icon.png`,
  },
  openGraph: {
    title: "게으른즈 온라인 작업실",
    description: "10:30 출석 · 50분 × 2교시 · 지각비 정산 · 완주 인증",
    type: "website",
    url: SITE,
    images: [{ url: new URL("og.png", SITE).toString(), width: 1200, height: 630, alt: "게으른즈 온라인 작업실" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "게으른즈 온라인 작업실",
    description: DESC,
    images: [new URL("og.png", SITE).toString()],
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#F3EFE6",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Gowun+Batang:wght@400;700&family=IBM+Plex+Mono:wght@500;600&display=swap"
          rel="stylesheet"
        />
        <link
          rel="stylesheet"
          href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css"
        />
      </head>
      <body>
        <ToastProvider>{children}</ToastProvider>
      </body>
    </html>
  );
}
