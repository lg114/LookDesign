"use client";

import React, { useEffect, useRef } from "react";

export function LookDesignLogo({
  interactive = true,
  size = "md",
  collapsed = false,
  blinkTrigger = 0,
}: {
  interactive?: boolean;
  size?: "md" | "sm";
  collapsed?: boolean;
  blinkTrigger?: number;
}) {
  const eyesRef = useRef<SVGSVGElement | null>(null);
  const leftPupilRef = useRef<SVGCircleElement | null>(null);
  const rightPupilRef = useRef<SVGCircleElement | null>(null);

  useEffect(() => {
    if (!blinkTrigger || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const svg = eyesRef.current;
    if (!svg || typeof svg.animate !== "function") return;
    svg.animate(
      [
        { transform: "scaleY(1)" },
        { transform: "scaleY(0.12)", offset: 0.42 },
        { transform: "scaleY(1)" },
      ],
      { duration: 150, easing: "cubic-bezier(0.22, 1, 0.36, 1)" }
    );
  }, [blinkTrigger]);

  useEffect(() => {
    if (!interactive || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let rafId = 0, px = 0, py = 0;

    const update = () => {
      rafId = 0;
      const r = eyesRef.current?.getBoundingClientRect();
      if (!r) return;
      const dx = px - (r.left + r.width / 2), dy = py - (r.top + r.height / 2), dist = Math.hypot(dx, dy);
      if (dist < 1) return;
      const offset = 1.4 * Math.min(1, dist / 260), gx = (dx / dist) * offset, gy = (dy / dist) * offset;
      leftPupilRef.current?.setAttribute("cx", (5.4 + gx).toFixed(2));
      leftPupilRef.current?.setAttribute("cy", (5.5 + gy).toFixed(2));
      rightPupilRef.current?.setAttribute("cx", (17.1 + gx).toFixed(2));
      rightPupilRef.current?.setAttribute("cy", (5.5 + gy).toFixed(2));
    };

    const onMove = (e: PointerEvent) => { px = e.clientX; py = e.clientY; if (!rafId) rafId = requestAnimationFrame(update); };
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => { window.removeEventListener("pointermove", onMove); if (rafId) cancelAnimationFrame(rafId); };
  }, [interactive]);

  const sm = size === "sm";

  return (
    <span
      aria-hidden="true"
      className={`inline-flex items-center leading-none text-[var(--ink-primary)] select-none sm:items-baseline ${
        sm ? "text-[14px] font-bold tracking-[-0.025em]" : "text-[18px] font-bold tracking-[-0.03em]"
      }`}
    >
      {!collapsed ? <span className="hidden sm:inline">L</span> : null}
      <svg
        ref={eyesRef}
        viewBox="0 0 22.5 11"
        fill="none"
        aria-hidden="true"
        className={`inline-block overflow-visible ${
          collapsed
            ? "h-[14.7px] w-[30px]"
            : sm
              ? "h-[12.2px] w-[25px] sm:mx-[0.5px] sm:h-[8.6px] sm:w-[17.5px] sm:translate-y-[0.4px]"
              : "h-[14.7px] w-[30px] sm:mx-[0.5px] sm:h-[11px] sm:w-[22.5px] sm:translate-y-[0.5px]"
        }`}
      >
        <circle cx="5.4" cy="5.5" r="4.275" stroke="currentColor" strokeWidth="2.05" />
        <circle ref={leftPupilRef} cx="6.45" cy="5.5" r="1.55" fill="currentColor" />
        <circle cx="17.1" cy="5.5" r="4.275" stroke="currentColor" strokeWidth="2.05" />
        <circle ref={rightPupilRef} cx="18.15" cy="5.5" r="1.55" fill="var(--accent-cobalt)" />
      </svg>
      {!collapsed ? <span className="hidden sm:inline">kDesign</span> : null}
    </span>
  );
}
