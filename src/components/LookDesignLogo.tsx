"use client";

import React, { useEffect, useRef, useState } from "react";

interface LookDesignLogoProps {
  /** Subtle pointer-following pupil tracking in top header */
  interactive?: boolean;
  /** Compact variant for minimal footer */
  size?: "md" | "sm";
}

export function LookDesignLogo({
  interactive = true,
  size = "md",
}: LookDesignLogoProps) {
  const eyesRef = useRef<SVGSVGElement | null>(null);
  // Default classic rightward optical gaze matching the identity sheet
  const [gaze, setGaze] = useState<{ x: number; y: number }>({ x: 1.35, y: 0 });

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

      // Softly map pointer vector onto a max 1.85-unit pupil radius
      const maxOffset = 1.85;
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
    ? "text-[14px] font-bold tracking-[-0.03em]"
    : "text-[18px] font-bold tracking-[-0.035em]";
  const svgWidth = isSmall ? 20 : 25;
  const svgHeight = isSmall ? 11 : 14;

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
        viewBox="0 0 28 15"
        fill="none"
        aria-hidden="true"
        className="mx-[0.5px] inline-block translate-y-[1.2px] overflow-visible"
      >
        {/* Left "o" ring + soft optical white pupil */}
        <circle
          cx="7.2"
          cy="7.5"
          r="5.3"
          stroke="currentColor"
          strokeWidth="2.6"
        />
        <circle
          cx={7.2 + gaze.x}
          cy={7.5 + gaze.y}
          r="1.9"
          fill="currentColor"
        />

        {/* Right "o" ring + signature darkroom cobalt pupil */}
        <circle
          cx="20.8"
          cy="7.5"
          r="5.3"
          stroke="currentColor"
          strokeWidth="2.6"
        />
        <circle
          cx={20.8 + gaze.x}
          cy={7.5 + gaze.y}
          r="1.9"
          fill="var(--accent-cobalt)"
        />
      </svg>
      <span aria-hidden="true">kDesign</span>
    </span>
  );
}
