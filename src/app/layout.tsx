import type { Metadata, Viewport } from "next";
import { IBM_Plex_Mono } from "next/font/google";
import "@fontsource-variable/google-sans-flex";
import "./globals.css";

const ibmPlexMono = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["400", "500"],
  variable: "--font-ibm-plex-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "LookDesign — Darkroom UI & Agent Skill Archive",
  description:
    "Curated darkroom gallery of high-craft UI interactions, motion demos, and installable frontend Agent Skills.",
};

export const viewport: Viewport = {
  colorScheme: "dark",
  themeColor: "#000000",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-CN" className={ibmPlexMono.variable}>
      <body>{children}</body>
    </html>
  );
}
