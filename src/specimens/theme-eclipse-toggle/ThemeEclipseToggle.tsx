"use client";

import React, { useCallback, useEffect, useId, useState } from "react";
import { useAutoDemo } from "@/hooks/usePrefersReducedMotion";
import type { SpecimenComponentProps } from "@/data/specimens";

const RAY_ANGLES = [0, 45, 90, 135, 180, 225, 270, 315] as const;

export function ThemeEclipseToggle({
  interactive = false,
  playing = false,
  compact = false,
}: SpecimenComponentProps) {
  const [isLight, setIsLight] = useState(false);
  const { userTookControl, runAutoDemo, stopAutoDemo } = useAutoDemo(playing, interactive);
  const maskId = useId();

  const toggle = useCallback(() => {
    setIsLight((prev) => !prev);
  }, []);

  useEffect(() => {
    if (!runAutoDemo) {
      if (!userTookControl) setIsLight(false);
      return;
    }

    let intervalId: number | null = null;
    const startTimer = window.setTimeout(() => {
      if (!document.hidden) setIsLight(true);
      intervalId = window.setInterval(() => {
        if (!document.hidden) setIsLight((prev) => !prev);
      }, 2200);
    }, 360);

    return () => {
      window.clearTimeout(startTimer);
      if (intervalId !== null) window.clearInterval(intervalId);
    };
  }, [runAutoDemo, userTookControl]);

  const iconSvg = (sizeClass: string) => (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={`${sizeClass} overflow-visible`}
      style={{
        transform: isLight ? "rotate(0deg)" : "rotate(-16deg)",
        transition: "transform 520ms cubic-bezier(0.22, 1, 0.36, 1)",
      }}
    >
      <defs>
        <mask id={maskId}>
          <rect x="0" y="0" width="24" height="24" fill="white" />
          <circle
            cx="16.8"
            cy="7.2"
            r="6.2"
            fill="black"
            className="eclipse-anim"
            style={{
              transform: isLight ? "translate3d(10px, -10px, 0)" : "translate3d(0px, 0px, 0)",
              transition: "transform 520ms cubic-bezier(0.22, 1, 0.36, 1)",
            }}
          />
        </mask>
      </defs>

      {/* Central Eclipse Disc */}
      <circle
        cx="12"
        cy="12"
        r="7.4"
        fill="currentColor"
        mask={`url(#${maskId})`}
        className="eclipse-anim"
        style={{
          transformOrigin: "12px 12px",
          transform: isLight ? "scale(0.58)" : "scale(1)",
          transition: "transform 520ms cubic-bezier(0.22, 1, 0.36, 1)",
        }}
      />

      {/* 8 Precision Sun Rays */}
      <g
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        className="eclipse-anim"
        style={{
          transformOrigin: "12px 12px",
          opacity: isLight ? 1 : 0,
          transform: isLight ? "scale(1) rotate(0deg)" : "scale(0.45) rotate(-45deg)",
          transition: isLight
            ? "opacity 320ms cubic-bezier(0.22, 1, 0.36, 1) 100ms, transform 520ms cubic-bezier(0.22, 1, 0.36, 1) 60ms"
            : "opacity 180ms ease-out, transform 340ms cubic-bezier(0.32, 0.72, 0, 1)",
        }}
      >
        {RAY_ANGLES.map((deg) => (
          <line key={deg} x1="12" y1="2.2" x2="12" y2="4.1" transform={`rotate(${deg} 12 12)`} />
        ))}
      </g>
    </svg>
  );

  if (compact) {
    return (
      <div className="relative flex h-full w-full items-center justify-center overflow-hidden select-none">
        <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-[#0C0C0C] text-[#FAFAFA] ring-1 ring-white/10">
          {iconSvg("h-4 w-4")}
        </span>
      </div>
    );
  }

  return (
    <div className="relative flex h-full w-full items-center justify-center overflow-hidden select-none">
      {/* Light-Mode Circular Reveal Layer (strictly neutral #F2F2F2, zero color tint) */}
      <div
        aria-hidden="true"
        className="eclipse-reveal pointer-events-none absolute inset-0 rounded-[inherit] bg-[#F2F2F2]"
        style={{
          clipPath: isLight ? "circle(100% at 50% 50%)" : "circle(0% at 50% 50%)",
        }}
      />

      {/* Flat Monochrome Eclipse Toggle Button (above clipped layer so focus outline is never clipped) */}
      <button
        type="button"
        data-testid="theme-eclipse-toggle"
        disabled={!interactive}
        aria-pressed={isLight}
        aria-label={isLight ? "Switch to dark mode" : "Switch to light mode"}
        onClick={(e) => {
          if (!interactive) return;
          e.stopPropagation();
          stopAutoDemo();
          toggle();
        }}
        className={`relative z-10 inline-flex h-[56px] w-[56px] shrink-0 items-center justify-center rounded-full transition-[background-color,color,box-shadow,transform] duration-220 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          isLight
            ? "bg-[#FFFFFF] text-[#111111] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-black/40"
            : "bg-[#0C0C0C] text-[#FAFAFA] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white/40"
        } ${
          interactive
            ? isLight
              ? "cursor-pointer hover:bg-[#FAFAFA] active:scale-[0.93]"
              : "cursor-pointer hover:bg-[#191919] active:scale-[0.93]"
            : "pointer-events-none"
        }`}
        style={{
          boxShadow: isLight
            ? "0 0 0 1px rgba(0, 0, 0, 0.08)"
            : "0 0 0 1px rgba(255, 255, 255, 0.10)",
        }}
      >
        {iconSvg("h-[22px] w-[22px]")}
      </button>
    </div>
  );
}
