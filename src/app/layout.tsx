import type { Metadata, Viewport } from "next";
import { IBM_Plex_Mono } from "next/font/google";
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
    "Curated gallery of live UI interactions and motion demos.",
};

export const viewport: Viewport = {
  colorScheme: "dark light",
  themeColor: "#0a0a0a",
};

const THEME_INIT_SCRIPT = `(function(){try{var t=localStorage.getItem("lookdesign_theme_v1");var isLight=t==="light";document.documentElement.classList.toggle("dark",!isLight);var m=document.querySelector('meta[name="theme-color"]');if(m)m.setAttribute("content",isLight?"#f5f5f5":"#0a0a0a");}catch(e){}})();`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`dark ${ibmPlexMono.variable}`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
