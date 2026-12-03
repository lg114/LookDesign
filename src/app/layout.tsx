import type { Metadata, Viewport } from "next";
import { IBM_Plex_Mono, Noto_Sans_SC } from "next/font/google";
import "@fontsource-variable/google-sans-flex";
import "./globals.css";

const notoSansSC = Noto_Sans_SC({
  weight: ["400", "500", "600", "700"],
  subsets: ["latin"],
  variable: "--font-noto-sans-sc",
  display: "swap",
  preload: false,
});

const ibmPlexMono = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["400", "500"],
  variable: "--font-ibm-plex-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "LookDesign",
    template: "%s · LookDesign",
  },
  description:
    "Curated gallery of live UI interactions, motion demos, and align-first frontend Agent Skills.",
};

export const viewport: Viewport = {
  colorScheme: "dark",
  themeColor: "#070706",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="zh-CN"
      className={`${notoSansSC.variable} ${ibmPlexMono.variable}`}
      suppressHydrationWarning
    >
      <body>{children}</body>
    </html>
  );
}
