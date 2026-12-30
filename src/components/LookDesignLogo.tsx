"use client";

import React, { memo, useEffect, useRef } from "react";
import { prefersReducedMotion } from "@/lib/motion";

export const LookDesignLogo = memo(function LookDesignLogo({
  interactive = true,
  blinkTrigger = 0,
  compact = false,
  alwaysFull = false,
}: {
  interactive?: boolean;
  blinkTrigger?: number;
  compact?: boolean;
  alwaysFull?: boolean;
}) {
  const eyesRef = useRef<SVGSVGElement | null>(null);
  const leftPupilRef = useRef<SVGCircleElement | null>(null);
  const rightPupilRef = useRef<SVGCircleElement | null>(null);

  useEffect(() => {
    if (!blinkTrigger || prefersReducedMotion()) return;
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

  // Cache eye center coordinates across pointer moves so tracking never triggers per-frame layout reflows.
  useEffect(() => {
    if (!interactive || prefersReducedMotion()) return;
    const svg = eyesRef.current;
    if (!svg) return;

    let rafId = 0;
    let px = 0;
    let py = 0;
    let cx = 0;
    let cy = 0;
    let rectDirty = true;

    const measure = () => {
      const r = svg.getBoundingClientRect();
      if (r.width === 0 && r.height === 0) return false;
      cx = r.left + r.width * 0.5;
      cy = r.top + r.height * 0.5;
      rectDirty = false;
      return true;
    };

    const markDirty = () => {
      rectDirty = true;
    };

    const update = () => {
      rafId = 0;
      if (rectDirty && !measure()) return;
      const dx = px - cx;
      const dy = py - cy;
      const dist = Math.hypot(dx, dy);
      if (dist < 1) return;
      const offset = 1.4 * Math.min(1, dist / 260);
      const gx = (dx / dist) * offset;
      const gy = (dy / dist) * offset;
      leftPupilRef.current?.setAttribute("cx", (5.4 + gx).toFixed(2));
      leftPupilRef.current?.setAttribute("cy", (5.5 + gy).toFixed(2));
      rightPupilRef.current?.setAttribute("cx", (17.1 + gx).toFixed(2));
      rightPupilRef.current?.setAttribute("cy", (5.5 + gy).toFixed(2));
    };

    const onMove = (e: PointerEvent) => {
      px = e.clientX;
      py = e.clientY;
      if (!rafId) rafId = requestAnimationFrame(update);
    };

    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(markDirty) : null;
    ro?.observe(svg);
    window.addEventListener("resize", markDirty, { passive: true });
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => {
      ro?.disconnect();
      window.removeEventListener("resize", markDirty);
      window.removeEventListener("pointermove", onMove);
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [interactive]);

  const showWordmark = !compact;
  const wordmarkClass = alwaysFull ? "inline" : "hidden min-[380px]:inline";

  return (
    <span
      aria-hidden="true"
      className={`inline-flex items-center text-[17.5px] leading-none font-bold tracking-[-0.03em] text-ink select-none ${
        showWordmark ? (alwaysFull ? "items-baseline" : "min-[380px]:items-baseline") : ""
      }`}
    >
      {showWordmark ? <span className={wordmarkClass}>L</span> : null}
      <svg
        ref={eyesRef}
        viewBox="0 0 22.5 11"
        fill="none"
        aria-hidden="true"
        className={
          compact
            ? "inline-block h-[13px] w-[26.5px] overflow-visible"
            : alwaysFull
              ? "mx-[0.5px] inline-block h-[11px] w-[22.5px] translate-y-[0.5px] overflow-visible"
              : "inline-block h-[13.5px] w-[27.5px] overflow-visible min-[380px]:mx-[0.5px] min-[380px]:h-[11px] min-[380px]:w-[22.5px] min-[380px]:translate-y-[0.5px]"
        }
      >
        <circle cx="5.4" cy="5.5" r="4.275" stroke="currentColor" strokeWidth="2.05" />
        <circle ref={leftPupilRef} cx="6.45" cy="5.5" r="1.55" fill="currentColor" />
        <circle cx="17.1" cy="5.5" r="4.275" stroke="currentColor" strokeWidth="2.05" />
        <circle ref={rightPupilRef} cx="18.15" cy="5.5" r="1.55" fill="var(--accent-brand)" />
      </svg>
      {showWordmark ? <span className={wordmarkClass}>kDesign</span> : null}
    </span>
  );
});
