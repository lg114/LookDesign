"use client";

import React from "react";

interface IPhoneFrameProps {
  children: React.ReactNode;
  /** Optional full-bleed layer rendered behind status bar, content, and home indicator */
  backgroundLayer?: React.ReactNode;
  /** Light or dark iOS status bar ink */
  statusTone?: "dark" | "light";
  /** Background color behind status bar & home indicator inside screen */
  screenBg?: string;
  /** Optional className applied to outer device shell */
  className?: string;
  /** Whether the frame is displayed in the large interactive modal */
  large?: boolean;
  onClick?: React.MouseEventHandler<HTMLDivElement>;
  onPointerDown?: React.PointerEventHandler<HTMLDivElement>;
}

/**
 * 1:1 matte-black minimal iPhone frame matching reference proportions:
 * 328 × 691 aspect ratio (9:18.96), uniform 2.75cqi solid black bezel,
 * smooth concentric corners, zero side buttons, zero outer fog shadow,
 * and centered solid black Dynamic Island (27.5cqi × 7.95cqi).
 */
export function IPhoneFrame({
  children,
  backgroundLayer,
  statusTone = "dark",
  screenBg = "#F5F6F8",
  className = "",
  large = false,
  onClick,
  onPointerDown,
}: IPhoneFrameProps) {
  const inkCls = statusTone === "dark" ? "text-[#111111]" : "text-white";
  const indicatorCls = statusTone === "dark" ? "bg-[#111111]" : "bg-white/90";

  return (
    <div
      onClick={onClick}
      onPointerDown={onPointerDown}
      className={`iphone-chassis relative select-none ${large ? "iphone-chassis-lg" : ""} ${className}`}
    >
      {/* Live iOS Screen inside the uniform matte-black bezel */}
      <div
        className="iphone-screen relative flex h-full w-full flex-col overflow-hidden"
        style={{ backgroundColor: screenBg }}
      >
        {backgroundLayer ? (
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-0 overflow-hidden">
            {backgroundLayer}
          </div>
        ) : null}

        {/* iOS Status Bar + Pure Matte-Black Dynamic Island (1:1 reference geometry) */}
        <div
          aria-hidden="true"
          className={`iphone-statusbar relative z-20 grid shrink-0 grid-cols-[1fr_auto_1fr] items-center ${inkCls}`}
        >
          <div className="flex items-center justify-center">
            <span className="iphone-status-time font-semibold tracking-[-0.02em] tabular-nums">
              9:41
            </span>
          </div>

          <div className="iphone-island rounded-full bg-[#0A0A0B]" />

          <div className="flex items-center justify-center">
            <div className="iphone-status-icons flex items-center">
              <svg viewBox="0 0 18 12" className="iphone-icon-signal" fill="currentColor">
                <rect x="0.5" y="7.5" width="2.8" height="4" rx="0.9" />
                <rect x="5" y="5.5" width="2.8" height="6" rx="0.9" />
                <rect x="9.5" y="3" width="2.8" height="8.5" rx="0.9" />
                <rect x="14" y="0.5" width="2.8" height="11" rx="0.9" />
              </svg>
              <svg viewBox="0 0 16 12" className="iphone-icon-wifi" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round">
                <path d="M1.8 4.4a9.2 9.2 0 0 1 12.4 0" />
                <path d="M4.4 7.1a5.4 5.4 0 0 1 7.2 0" />
                <circle cx="8" cy="10" r="1.25" fill="currentColor" stroke="none" />
              </svg>
              <svg viewBox="0 0 26 12" className="iphone-icon-battery" fill="none">
                <rect x="0.75" y="0.75" width="21.5" height="10.5" rx="3.2" stroke="currentColor" strokeOpacity="0.4" strokeWidth="1.25" />
                <rect x="2.5" y="2.5" width="17.2" height="7" rx="1.6" fill="currentColor" />
                <path d="M23.6 4.2v3.6a1.4 1.4 0 0 0 0-3.6Z" fill="currentColor" fillOpacity="0.45" />
              </svg>
            </div>
          </div>
        </div>

        {/* Screen Content */}
        <div className="relative z-10 flex min-h-0 flex-1 flex-col overflow-hidden">
          {children}
        </div>

        {/* Bottom Home Indicator */}
        <div
          aria-hidden="true"
          className="iphone-home-wrap pointer-events-none relative z-20 flex shrink-0 items-center justify-center"
        >
          <span className={`iphone-home-bar rounded-full ${indicatorCls}`} />
        </div>
      </div>
    </div>
  );
}

interface BrowserWindowFrameProps {
  children: React.ReactNode;
  url?: string;
  toolbarRight?: React.ReactNode;
  className?: string;
  large?: boolean;
  onClick?: React.MouseEventHandler<HTMLDivElement>;
  onPointerDown?: React.PointerEventHandler<HTMLDivElement>;
}

/**
 * Clean, edge-to-edge macOS browser/web application frame with zero wasted
 * backdrop padding. The operating page fills the entire frame cleanly.
 */
export function BrowserWindowFrame({
  children,
  url = "app.kinetix.dev",
  toolbarRight,
  className = "",
  large = false,
  onClick,
  onPointerDown,
}: BrowserWindowFrameProps) {
  return (
    <div
      onClick={onClick}
      onPointerDown={onPointerDown}
      className={`browser-window-frame relative flex h-full w-full flex-col overflow-hidden bg-[#FCFDFF] select-none ${large ? "browser-window-lg" : ""} ${className}`}
    >
      {/* Crisp macOS Browser Titlebar */}
      <div className="browser-chrome-bar flex shrink-0 items-center justify-between border-b border-black/[0.07] bg-[#F2F5F9]">
        <div className="flex shrink-0 items-center gap-[6px]" aria-hidden="true">
          <span className="browser-dot bg-[#FF5F57] ring-1 ring-black/[0.08]" />
          <span className="browser-dot bg-[#FEBC2E] ring-1 ring-black/[0.08]" />
          <span className="browser-dot bg-[#28C840] ring-1 ring-black/[0.08]" />
        </div>

        {/* Address Pill */}
        <div className="browser-url-pill mx-2 flex min-w-0 items-center justify-center gap-1.5 rounded-full border border-black/[0.06] bg-white/90 text-[#64748B]">
          <svg viewBox="0 0 12 12" className="h-[0.85em] w-[0.85em] shrink-0 text-[#94A3B8]" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden="true">
            <rect x="2.5" y="5.5" width="7" height="5" rx="1.2" />
            <path d="M4.2 5.5V4a1.8 1.8 0 0 1 3.6 0v1.5" />
          </svg>
          <span className="truncate font-medium tracking-[-0.01em]">{url}</span>
        </div>

        <div className="flex shrink-0 items-center justify-end">
          {toolbarRight ?? <span className="w-[42px]" aria-hidden="true" />}
        </div>
      </div>

      {/* Full-Bleed Operating Page Viewport */}
      <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden">
        {children}
      </div>
    </div>
  );
}
