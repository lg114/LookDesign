"use client";

import React, { useEffect, useRef, useState } from "react";

interface LookDesignLogoProps {
  /** Subtle pointer-following pupil tracking in top header */
  interactive?: boolean;
  /** Compact variant for minimal footer */
  size?: "md" | "sm";
}

/**
 * 02 · Optical Wordmark calibrated 1:1 to Google Sans Flex Variable (700):
 * - At 18px: lowercase x-height ~10.1px + ~0.25px round overshoot => 10.6px outer ring diameter
 * - Stem stroke weight: 2.05px (r = 4.275, 2*r + stroke = 10.6px)
 * - Inter-ring gap: 1.1px (cx 5.4 & 17.1 inside 22.5x11 viewBox) matching L-o and o-k kerning
 * - Pupil r = 1.55px, max orbital travel = 1.4px (stays cleanly inside 3.25px inner counter)
 */
export function LookDesignLogo({
  interactive = true,
  size = "md",
}: LookDesignLogoProps) {
  const eyesRef = useRef<SVGSVGElement | null>(null);
  // Default classic rightward optical gaze matching the identity sheet
  const [gaze, setGaze] = useState<{ x: number; y: number }>({ x: 1.05, y: 0 });

  useEffect(() => {
    if (!interactive) return;

    const motionMq = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (motionMq.matches) return;

    let rafId = 0;
    let pointerX = 0;
    let pointerY = 0;
    let pending = false;

    const updateGaze = () => {
      pending = false;
      const svg = eyesRef.current;
      if (!svg) return;
      const rect = svg.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const dx = pointerX - cx;
      const dy = pointerY - cy;
      const dist = Math.hypot(dx, dy);
      if (dist < 1) return;

      const maxOffset = 1.4;
      const strength = Math.min(1, dist / 260);
      const nx = (dx / dist) * maxOffset * strength;
      const ny = (dy / dist) * maxOffset * strength;
      setGaze({
        x: Math.round(nx * 100) / 100,
        y: Math.round(ny * 100) / 100,
      });
    };

    const onPointerMove = (e: PointerEvent) => {
      pointerX = e.clientX;
      pointerY = e.clientY;
      if (!pending) {
        pending = true;
        rafId = requestAnimationFrame(updateGaze);
      }
    };

    window.addEventListener("pointermove", onPointerMove, { passive: true });
    return () => {
      window.removeEventListener("pointermove", onPointerMove);
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [interactive]);

  const isSmall = size === "sm";
  const textClass = isSmall
    ? "text-[14px] font-bold tracking-[-0.025em]"
    : "text-[18px] font-bold tracking-[-0.03em]";
  const svgWidth = isSmall ? 17.5 : 22.5;
  const svgHeight = isSmall ? 8.6 : 11;

  return (
    <span
      className={`inline-flex items-baseline leading-none text-[var(--ink-primary)] select-none ${textClass}`}
      aria-label="LookDesign"
    >
      <span aria-hidden="true">L</span>
      <svg
        ref={eyesRef}
        width={svgWidth}
        height={svgHeight}
        viewBox="0 0 22.5 11"
        fill="none"
        aria-hidden="true"
        className={`mx-[0.5px] inline-block overflow-visible ${
          isSmall ? "translate-y-[0.4px]" : "translate-y-[0.5px]"
        }`}
      >
        {/* Left "o" ring + soft optical white pupil */}
        <circle
          cx="5.4"
          cy="5.5"
          r="4.275"
          stroke="currentColor"
          strokeWidth="2.05"
        />
        <circle
          cx={5.4 + gaze.x}
          cy={5.5 + gaze.y}
          r="1.55"
          fill="currentColor"
        />

        {/* Right "o" ring + signature darkroom cobalt pupil */}
        <circle
          cx="17.1"
          cy="5.5"
          r="4.275"
          stroke="currentColor"
          strokeWidth="2.05"
        />
        <circle
          cx={17.1 + gaze.x}
          cy={5.5 + gaze.y}
          r="1.55"
          fill="var(--accent-cobalt)"
        />
      </svg>
      <span aria-hidden="true">kDesign</span>
    </span>
  );
}
