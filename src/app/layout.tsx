import type { Metadata, Viewport } from "next";
import { IBM_Plex_Sans, JetBrains_Mono, Sora } from "next/font/google";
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
  title: "JEZT AI — Live Vision Demo",
  description:
    "See JEZT AI object detection and face detection running live on your webcam. On-device computer vision that turns ordinary cameras into intelligent sensors.",
  applicationName: "JEZT AI Vision Demo",
  keywords: [
    "JEZT AI",
    "JEZT Eye Pro",
    "object detection",
    "face detection",
    "computer vision",
    "video analytics",
  ],
  robots: { index: false, follow: false },
  openGraph: {
    title: "JEZT AI — Live Vision Demo",
    description:
      "Object detection and face detection, running live on your webcam. Powered by JEZT AI.",
    siteName: "JEZT AI",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "JEZT AI — Live Vision Demo",
    description:
      "Object detection and face detection, running live on your webcam. Powered by JEZT AI.",
  },
};

export const viewport: Viewport = {
  themeColor: "#f3f5f2",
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
      <body className="h-full bg-[#F3F5F2] font-sans text-[#1C1F1C]">
        {children}
      </body>
    </html>
  );
}
