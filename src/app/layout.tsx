/**
 * Proprietary and confidential — © 2026 JEZT Technologies.
 * Do not copy, modify or redistribute without permission.
 */

import type { Metadata, Viewport } from "next";
import { IBM_Plex_Sans, JetBrains_Mono, Sora } from "next/font/google";
import { ContentGuard } from "@/components/ContentGuard";
import "./globals.css";

const sora = Sora({
  subsets: ["latin"],
  variable: "--font-sora",
  display: "swap",
});

const plexSans = IBM_Plex_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-plex",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains",
  display: "swap",
});

export const metadata: Metadata = {
  title: "JEZT.IN — Live Vision Demo",
  description:
    "See JEZT.IN object detection and face detection running live on your webcam. On-device computer vision that turns ordinary cameras into intelligent sensors.",
  applicationName: "JEZT.IN Vision Demo",
  keywords: [
    "JEZT.IN",
    "JEZT Eye Pro",
    "object detection",
    "face detection",
    "computer vision",
    "video analytics",
  ],
  robots: { index: false, follow: false },
  openGraph: {
    title: "JEZT.IN — Live Vision Demo",
    description:
      "Object detection and face detection, running live on your webcam. Powered by JEZT.IN.",
    siteName: "JEZT.IN",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "JEZT.IN — Live Vision Demo",
    description:
      "Object detection and face detection, running live on your webcam. Powered by JEZT.IN.",
  },
};

export const viewport: Viewport = {
  themeColor: "#dcdce0",
  colorScheme: "light",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang="en"
      className={`${sora.variable} ${plexSans.variable} ${jetbrainsMono.variable} h-full antialiased`}
    >
      <head>
        <link
          rel="preconnect"
          href="https://cdn.jsdelivr.net"
          crossOrigin="anonymous"
        />
        <link
          rel="preconnect"
          href="https://storage.googleapis.com"
          crossOrigin="anonymous"
        />
      </head>
      <body className="h-full bg-[#dcdce0] font-sans text-[#0E0E11]">
        {children}
        <ContentGuard />
      </body>
    </html>
  );
}
