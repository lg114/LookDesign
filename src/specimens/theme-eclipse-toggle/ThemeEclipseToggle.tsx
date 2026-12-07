"use client";

import React, { useCallback, useEffect, useId, useState } from "react";
import { useAutoDemo } from "@/hooks/usePrefersReducedMotion";
import type { SpecimenComponentProps } from "@/data/specimens";

const RAY_ANGLES = [0, 45, 90, 135, 180, 225, 270, 315] as const;

interface ThemeState {
  isLight: boolean;
  prevLight: boolean;
  v: number;
}

export function ThemeEclipseToggle({
  interactive = false,
  playing = false,
  compact = false,
}: SpecimenComponentProps) {
  const [state, setState] = useState<ThemeState>({
    isLight: false,
    prevLight: false,
    v: 0,
  });
  const { reducedMotion, userTookControl, runAutoDemo, stopAutoDemo } = useAutoDemo(playing, interactive);
  const maskId = useId();
  const revealMaskId = useId();
  const { isLight, prevLight, v } = state;
  const isTransitioning = prevLight !== isLight;

  const setMode = useCallback(
    (nextLight: boolean) => {
      setState((prev) =>
        prev.isLight === nextLight
          ? prev
          : { isLight: nextLight, prevLight: reducedMotion ? nextLight : prev.isLight, v: prev.v + 1 }
      );
    },
    [reducedMotion]
  );

  const toggle = useCallback(() => {
    setState((prev) => ({
      isLight: !prev.isLight,
      prevLight: reducedMotion ? !prev.isLight : prev.isLight,
      v: prev.v + 1,
    }));
  }, [reducedMotion]);

  // Clear previous surface layer once the 540ms ripple finishes so light #EAEAEA never bleeds under dark rounded corners
  useEffect(() => {
    if (!isTransitioning) return;
    const id = window.setTimeout(() => {
      setState((prev) => (prev.v === v ? { ...prev, prevLight: prev.isLight } : prev));
    }, 560);
    return () => window.clearTimeout(id);
  }, [isTransitioning, v]);

  useEffect(() => {
    if (!runAutoDemo) {
      if (!userTookControl) setMode(false);
      return;
    }

    let intervalId: number | null = null;
    const startTimer = window.setTimeout(() => {
      if (!document.hidden) setMode(true);
      intervalId = window.setInterval(() => {
        if (!document.hidden) toggle();
      }, 2200);
    }, 360);

    return () => {
      window.clearTimeout(startTimer);
      if (intervalId !== null) window.clearInterval(intervalId);
    };
  }, [runAutoDemo, userTookControl, setMode, toggle]);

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
    <div className="relative isolate flex h-full w-full items-center justify-center overflow-hidden rounded-[inherit] select-none">
      {/* Single-Layer Outward Radial Surface (grows light circle on Dark→Light; erases light via circular hole mask on Light→Dark so white never sits under dark corners) */}
      {isLight || isTransitioning ? (
        <svg
          key={isTransitioning ? `t-${v}` : "settled-light"}
          viewBox="0 0 100 100"
          preserveAspectRatio="xMidYMid slice"
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full"
        >
          {isTransitioning && !isLight ? (
            <>
              <defs>
                <mask id={revealMaskId}>
                  <rect x="0" y="0" width="100" height="100" fill="white" />
                  <circle
                    cx="50"
                    cy="50"
                    r="76"
                    fill="black"
                    className="eclipse-circle-grow"
                    style={{ transformOrigin: "50px 50px" }}
                    onAnimationEnd={() =>
                      setState((prev) => (prev.v === v ? { ...prev, prevLight: prev.isLight } : prev))
                    }
                  />
                </mask>
              </defs>
              <rect x="0" y="0" width="100" height="100" fill="#EAEAEA" mask={`url(#${revealMaskId})`} />
            </>
          ) : isTransitioning && isLight ? (
            <circle
              cx="50"
              cy="50"
              r="76"
              fill="#EAEAEA"
              className="eclipse-circle-grow"
              style={{ transformOrigin: "50px 50px" }}
              onAnimationEnd={() =>
                setState((prev) => (prev.v === v ? { ...prev, prevLight: prev.isLight } : prev))
              }
            />
          ) : (
            <rect x="0" y="0" width="100" height="100" fill="#EAEAEA" />
          )}
        </svg>
      ) : null}

      {/* Flat Monochrome Eclipse Toggle Button (above clipped layers so focus outline is never clipped) */}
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
              ? "cursor-pointer hover:bg-[#F7F7F7] active:scale-[0.93]"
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
