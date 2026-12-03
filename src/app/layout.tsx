import type { Metadata, Viewport } from "next";
import { IBM_Plex_Mono } from "next/font/google";
import "@fontsource-variable/google-sans-flex";
import "@fontsource-variable/noto-sans-sc";
import "./globals.css";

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
    "Curated darkroom gallery of high-craft UI interactions, motion demos, and align-first frontend Agent Skills.",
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
    <html lang="zh-CN" className={ibmPlexMono.variable} suppressHydrationWarning>
      <body>{children}</body>
    </html>
  );
}
