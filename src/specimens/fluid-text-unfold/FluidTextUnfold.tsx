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
  "Good interfaces feel quiet before you touch them. Motion shouldn't perform for attention; it should clarify where space came from, carry real weight, and settle naturally.";

const LINE_H = 21;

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
  const collapsedH = Math.max(1, collapsedLines) * LINE_H;

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const textRef = useRef<HTMLParagraphElement | null>(null);
  const curtainRef = useRef<HTMLDivElement | null>(null);
  const mistRef = useRef<HTMLDivElement | null>(null);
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
    collapsedH,
    expandedH: LINE_H * 5,
    h: collapsedH,
    hVel: 0,
    targetH: collapsedH,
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
    const span = Math.max(1, a.expandedH - a.collapsedH);
    const heightProg = clamp((a.h - a.collapsedH) / span, 0, 1);
    const veilProg = clamp(a.veil, 0, 1);

    if (viewportRef.current) {
      viewportRef.current.style.height = `${Math.max(a.collapsedH, a.h).toFixed(2)}px`;
    }
    if (curtainRef.current) {
      curtainRef.current.style.transform = `translate3d(${(veilProg * 64).toFixed(2)}px, 0, 0)`;
      curtainRef.current.style.opacity = clamp(1 - veilProg * 1.45, 0, 1).toFixed(3);
    }
    if (mistRef.current) {
      mistRef.current.style.opacity = clamp(Math.sin(heightProg * Math.PI) * 0.85, 0, 0.85).toFixed(3);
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
    const fullH = Math.max(collapsedH, Math.ceil(textEl.scrollHeight));
    const a = animRef.current;
    a.collapsedH = collapsedH;
    a.expandedH = fullH;
    a.targetH = expandedRef.current ? fullH : collapsedH;
    if (a.rafId === 0) a.h = a.targetH;
    paintAll();
  }, [collapsedH, paintAll]);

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
        a.expandedH = Math.max(collapsedH, Math.ceil(textRef.current.scrollHeight));
      }
      a.targetH = next ? a.expandedH : collapsedH;
      a.targetVeil = next ? 1 : 0;
      kickLoop();
    },
    [collapsedH, kickLoop]
  );

  useEffect(() => {
    if (expandedRef.current === expanded) return;
    expandedRef.current = expanded;
    syncUnfoldTargets(expanded);
  }, [expanded, syncUnfoldTargets]);

  const handleToggle = useCallback(
    (e: React.MouseEvent | React.KeyboardEvent) => {
      if (disabled) return;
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
      className={`group relative w-[268px] max-w-full rounded-[16px] bg-[#1B1B1B] px-[16px] py-[14px] select-none ${
        disabled ? "pointer-events-none" : "cursor-pointer"
      } ${className}`}
    >
      <div ref={viewportRef} id={contentId} className="relative h-[42px] w-full overflow-hidden">
        <p
          ref={textRef}
          className="text-[13px] leading-[21px] font-normal tracking-[-0.01em] text-[#D8D8D8] select-text"
        >
          {text}
          <span className="inline-block w-[58px]" aria-hidden="true" />
        </p>

        <div
          ref={mistRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-[26px] opacity-0"
          style={{
            background: "linear-gradient(180deg, rgba(27, 27, 27, 0) 0%, #1B1B1B 92%)",
          }}
        />

        <div
          ref={curtainRef}
          aria-hidden="true"
          className="pointer-events-none absolute right-0 bottom-0 h-[22px] w-[124px] will-change-transform"
          style={{
            background: "linear-gradient(90deg, rgba(27, 27, 27, 0) 0%, #1B1B1B 46%, #1B1B1B 100%)",
          }}
        />

        <button
          type="button"
          disabled={disabled}
          aria-expanded={expanded}
          aria-controls={contentId}
          onClick={handleToggle}
          className={`absolute right-0 bottom-0 z-10 inline-flex h-[21px] items-center gap-[3px] rounded-full pl-[8px] text-[12px] leading-none font-medium tracking-[-0.01em] text-[#FAFAFA] transition-opacity duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/75 motion-reduce:transition-none ${
            disabled ? "pointer-events-none" : "cursor-pointer [@media(hover:hover)]:hover:opacity-80"
          }`}
        >
          <span>{expanded ? "less" : "more"}</span>
          <span
            ref={chevronRef}
            aria-hidden="true"
            className="inline-flex h-[12px] w-[12px] items-center justify-center text-[#A3A3A3] will-change-transform"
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
