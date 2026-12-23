"use client";

import React, {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { ChevronDown } from "lucide-react";

export interface FluidTextUnfoldProps {
  text?: string;
  collapsedLines?: number;
  /** Controlled expanded state (uncontrolled when omitted). */
  expanded?: boolean;
  defaultExpanded?: boolean;
  onToggle?: (expanded: boolean) => void;
  disabled?: boolean;
  className?: string;
}

const DEFAULT_TEXT =
  "Good interfaces feel quiet before you touch them. Great motion clarifies space, carries real weight, and settles naturally without asking for attention.";

const DEFAULT_LINE_H = 22;

function measureLineHeight(el: HTMLElement): number {
  const cs = window.getComputedStyle(el);
  const lh = parseFloat(cs.lineHeight);
  if (Number.isFinite(lh) && lh > 0) return lh;
  const fs = parseFloat(cs.fontSize);
  return Number.isFinite(fs) && fs > 0 ? fs * 1.6 : DEFAULT_LINE_H;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function stepSpring(
  value: number,
  velocity: number,
  target: number,
  stiffness: number,
  damping: number,
  dt: number
): [number, number] {
  const nextVel = velocity + ((target - value) * stiffness - velocity * damping) * dt;
  return [value + nextVel * dt, nextVel];
}

export function FluidTextUnfold({
  text = DEFAULT_TEXT,
  collapsedLines = 2,
  expanded: controlledExpanded,
  defaultExpanded = false,
  onToggle,
  disabled = false,
  className = "",
}: FluidTextUnfoldProps) {
  const contentId = useId();
  const initialCollapsedH = Math.max(1, collapsedLines) * DEFAULT_LINE_H;

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const maskWrapRef = useRef<HTMLDivElement | null>(null);
  const textRef = useRef<HTMLParagraphElement | null>(null);
  const chevronRef = useRef<HTMLSpanElement | null>(null);

  const [reducedMotion, setReducedMotion] = useState(false);
  const [internalExpanded, setInternalExpanded] = useState(defaultExpanded);
  const expanded = controlledExpanded !== undefined ? controlledExpanded : internalExpanded;
  const [liveStatus, setLiveStatus] = useState("");

  const reducedRef = useRef(false);
  const expandedRef = useRef(expanded);

  const animRef = useRef({
    rafId: 0,
    lastTime: 0,
    lineH: DEFAULT_LINE_H,
    collapsedH: initialCollapsedH,
    expandedH: initialCollapsedH * 2,
    h: initialCollapsedH,
    hVel: 0,
    targetH: initialCollapsedH,
    veil: expanded ? 1 : 0,
    veilVel: 0,
    targetVeil: expanded ? 1 : 0,
  });

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReducedMotion(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    reducedRef.current = reducedMotion;
  }, [reducedMotion]);

  useEffect(() => {
    if (disabled) setLiveStatus("");
  }, [disabled]);

  const paintAll = useCallback(() => {
    const a = animRef.current;
    const veilProg = clamp(a.veil, 0, 1);
    const span = Math.max(1, a.expandedH - a.collapsedH);
    const heightProg = clamp((a.h - a.collapsedH) / span, 0, 1);
    const mistAlpha = clamp(1 - Math.sin(heightProg * Math.PI) * 0.55, 0.45, 1);

    if (viewportRef.current) {
      viewportRef.current.style.height = `${Math.max(a.collapsedH, a.h).toFixed(2)}px`;
    }

    if (maskWrapRef.current) {
      // Surface-agnostic alpha mask on the clipped viewport wrapper so the fade always tracks the visible bottom line
      if (veilProg >= 0.995 && mistAlpha >= 0.99) {
        maskWrapRef.current.style.maskImage = "none";
        maskWrapRef.current.style.webkitMaskImage = "none";
      } else {
        const lh = a.lineH;
        const shiftPx = veilProg * lh * 4.91;
        const fadeStart = (shiftPx - lh * 4.36).toFixed(1);
        const fadeEnd = (shiftPx - lh * 2.64).toFixed(1);
        const bottomAlpha = mistAlpha.toFixed(3);
        const mask =
          `linear-gradient(#000, #000), ` +
          `linear-gradient(to right, rgba(0,0,0,${bottomAlpha}) 0%, rgba(0,0,0,${bottomAlpha}) calc(100% + ${fadeStart}px), rgba(0,0,0,0) calc(100% + ${fadeEnd}px), rgba(0,0,0,0) 100%)`;
        maskWrapRef.current.style.maskImage = mask;
        maskWrapRef.current.style.webkitMaskImage = mask;
        maskWrapRef.current.style.maskSize = `100% calc(100% - ${lh}px), 100% ${lh}px`;
        maskWrapRef.current.style.webkitMaskSize = `100% calc(100% - ${lh}px), 100% ${lh}px`;
        maskWrapRef.current.style.maskPosition = "0 0, 0 100%";
        maskWrapRef.current.style.webkitMaskPosition = "0 0, 0 100%";
        maskWrapRef.current.style.maskRepeat = "no-repeat, no-repeat";
        maskWrapRef.current.style.webkitMaskRepeat = "no-repeat, no-repeat";
      }
    }

    if (chevronRef.current) {
      chevronRef.current.style.transform = `rotate(${(veilProg * 180).toFixed(2)}deg)`;
    }
  }, []);

  const kickLoop = useCallback(() => {
    const a = animRef.current;
    if (a.rafId !== 0) return;
    a.lastTime = 0;

    const tick = (now: number) => {
      const dt = a.lastTime ? Math.min(0.032, (now - a.lastTime) / 1000) : 0.016;
      a.lastTime = now;

      if (reducedRef.current) {
        a.h = a.targetH;
        a.hVel = 0;
        a.veil = a.targetVeil;
        a.veilVel = 0;
        paintAll();
        a.rafId = 0;
        return;
      }

      const nh = stepSpring(a.h, a.hVel, a.targetH, 240, 25, dt);
      a.h = nh[0];
      a.hVel = nh[1];

      const nv = stepSpring(a.veil, a.veilVel, a.targetVeil, 280, 26, dt);
      a.veil = nv[0];
      a.veilVel = nv[1];

      paintAll();

      const settled =
        Math.abs(a.h - a.targetH) < 0.12 &&
        Math.abs(a.hVel) < 0.5 &&
        Math.abs(a.veil - a.targetVeil) < 0.005 &&
        Math.abs(a.veilVel) < 0.03;

      if (settled) {
        a.h = a.targetH;
        a.hVel = 0;
        a.veil = a.targetVeil;
        a.veilVel = 0;
        paintAll();
        a.rafId = 0;
        return;
      }

      a.rafId = window.requestAnimationFrame(tick);
    };

    a.rafId = window.requestAnimationFrame(tick);
  }, [paintAll]);

  const measureHeights = useCallback(() => {
    const textEl = textRef.current;
    if (!textEl) return;
    const lh = measureLineHeight(textEl);
    const nextCollapsedH = Math.max(1, collapsedLines) * lh;
    const fullH = Math.max(nextCollapsedH, Math.ceil(textEl.scrollHeight));
    const a = animRef.current;
    a.lineH = lh;
    a.collapsedH = nextCollapsedH;
    a.expandedH = fullH;
    a.targetH = expandedRef.current ? fullH : nextCollapsedH;
    if (a.rafId === 0) a.h = a.targetH;
    paintAll();
  }, [collapsedLines, paintAll]);

  useLayoutEffect(() => {
    measureHeights();
  }, [measureHeights, text]);

  useEffect(() => {
    const textEl = textRef.current;
    if (!textEl || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => measureHeights());
    ro.observe(textEl);
    return () => ro.disconnect();
  }, [measureHeights]);

  useEffect(() => {
    const a = animRef.current;
    return () => {
      if (a.rafId !== 0) {
        window.cancelAnimationFrame(a.rafId);
        a.rafId = 0;
      }
    };
  }, []);

  const syncUnfoldTargets = useCallback(
    (next: boolean) => {
      const a = animRef.current;
      if (textRef.current) {
        const lh = measureLineHeight(textRef.current);
        a.lineH = lh;
        a.collapsedH = Math.max(1, collapsedLines) * lh;
        a.expandedH = Math.max(a.collapsedH, Math.ceil(textRef.current.scrollHeight));
      }
      a.targetH = next ? a.expandedH : a.collapsedH;
      a.targetVeil = next ? 1 : 0;
      kickLoop();
    },
    [collapsedLines, kickLoop]
  );

  useEffect(() => {
    if (expandedRef.current === expanded) return;
    expandedRef.current = expanded;
    syncUnfoldTargets(expanded);
  }, [expanded, syncUnfoldTargets]);

  const handleToggle = useCallback(
    (e: React.MouseEvent | React.KeyboardEvent) => {
      if (disabled) return;
      if (e.type === "click" && window.getSelection?.()?.toString()) return;
      e.stopPropagation();
      const next = !expandedRef.current;
      if (controlledExpanded === undefined) {
        expandedRef.current = next;
        setInternalExpanded(next);
        syncUnfoldTargets(next);
      }
      setLiveStatus(next ? "Expanded full text" : "Collapsed text");
      onToggle?.(next);
    },
    [disabled, controlledExpanded, onToggle, syncUnfoldTargets]
  );

  return (
    <div
      onClick={handleToggle}
      className={`group relative w-[258px] max-w-full select-none ${
        disabled ? "pointer-events-none" : "cursor-pointer"
      } ${className}`}
    >
      <div
        ref={viewportRef}
        id={contentId}
        className="relative w-full overflow-hidden"
        style={{ height: `${initialCollapsedH}px` }}
      >
        <div ref={maskWrapRef} className="h-full w-full overflow-hidden">
          <p
            ref={textRef}
            className="m-0 text-[13.5px] leading-[22px] font-normal tracking-[-0.012em] text-[#333333] select-text dark:text-[#DEDEDE]"
          >
            {text}
            <span className="inline-block w-[56px]" aria-hidden="true" />
          </p>
        </div>

        <button
          type="button"
          disabled={disabled}
          aria-expanded={expanded}
          aria-controls={contentId}
          onClick={handleToggle}
          className={`absolute right-0 bottom-0 z-10 inline-flex h-[22px] items-center gap-[3px] rounded-full bg-transparent pl-[8px] text-[12.5px] leading-none font-medium tracking-[-0.01em] text-[#141414] transition-opacity duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black/35 motion-reduce:transition-none dark:text-[#FAFAFA] dark:focus-visible:outline-white/75 ${
            disabled ? "pointer-events-none" : "cursor-pointer [@media(hover:hover)]:hover:opacity-75"
          }`}
        >
          <span>{expanded ? "less" : "more"}</span>
          <span
            ref={chevronRef}
            aria-hidden="true"
            className="inline-flex h-[12px] w-[12px] items-center justify-center text-[#666666] dark:text-[#9E9E9E]"
          >
            <ChevronDown className="h-[11.5px] w-[11.5px]" strokeWidth={2.2} />
          </span>
        </button>
      </div>

      <span role="status" aria-live="polite" className="sr-only">
        {liveStatus}
      </span>
    </div>
  );
}
