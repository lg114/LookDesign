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
import { useAutoDemo } from "@/hooks/usePrefersReducedMotion";
import { clamp, stepDt } from "@/lib/motion";
import type { SpecimenComponentProps } from "@/data/specimens";

const EXCERPT =
  "Good interfaces feel quiet before you touch them. Motion shouldn't perform for attention; it should clarify where space came from, carry real weight, and settle naturally.";

const LINE_H = 21;
const COLLAPSED_LINES = 2;
const COLLAPSED_H = LINE_H * COLLAPSED_LINES; // 42px

function stepSpring(
  value: number,
  velocity: number,
  target: number,
  stiffness: number,
  damping: number,
  dt: number
): [number, number] {
  const force = (target - value) * stiffness - velocity * damping;
  const nextVel = velocity + force * dt;
  return [value + nextVel * dt, nextVel];
}

export function FluidTextUnfold({
  interactive = false,
  playing = false,
}: SpecimenComponentProps) {
  const { reducedMotion, userTookControl, runAutoDemo, stopAutoDemo } = useAutoDemo(
    playing,
    interactive
  );

  const contentId = useId();

  // Imperative DOM refs (zero JSX inline style conflict with rAF)
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const textRef = useRef<HTMLParagraphElement | null>(null);
  const curtainRef = useRef<HTMLDivElement | null>(null);
  const mistRef = useRef<HTMLDivElement | null>(null);
  const chevronRef = useRef<HTMLSpanElement | null>(null);

  const [expanded, setExpanded] = useState(false);
  const [liveStatus, setLiveStatus] = useState("");

  // React 19 StrictMode-safe refs
  const interactiveRef = useRef(interactive);
  const reducedRef = useRef(reducedMotion);
  const expandedRef = useRef(expanded);
  const prevInteractiveRef = useRef(interactive);

  const demoTimerRef = useRef<number | null>(null);

  // Imperative spring physics state
  const animRef = useRef({
    rafId: 0,
    lastTime: 0,
    collapsedH: COLLAPSED_H,
    expandedH: LINE_H * 5,
    h: COLLAPSED_H,
    hVel: 0,
    targetH: COLLAPSED_H,
    // Curtain progress (0 collapsed veil covering line-2 end -> 1 swept away)
    veil: 0,
    veilVel: 0,
    targetVeil: 0,
  });

  useEffect(() => {
    interactiveRef.current = interactive;
  }, [interactive]);

  useEffect(() => {
    reducedRef.current = reducedMotion;
  }, [reducedMotion]);

  useEffect(() => {
    expandedRef.current = expanded;
  }, [expanded]);

  const paintAll = useCallback(() => {
    const a = animRef.current;
    const span = Math.max(1, a.expandedH - a.collapsedH);
    const heightProg = clamp((a.h - a.collapsedH) / span, 0, 1);
    const veilProg = clamp(a.veil, 0, 1);

    if (viewportRef.current) {
      viewportRef.current.style.height = `${Math.max(a.collapsedH, a.h).toFixed(2)}px`;
    }

    // Horizontal curtain veil sweeps rightward off the end of Line 2 as text unfolds
    if (curtainRef.current) {
      const shiftX = veilProg * 64;
      const op = clamp(1 - veilProg * 1.45, 0, 1);
      curtainRef.current.style.transform = `translate3d(${shiftX.toFixed(2)}px, 0, 0)`;
      curtainRef.current.style.opacity = op.toFixed(3);
    }

    // Subtle bottom-edge ink mist appears only during transit to soften newly revealed lines
    if (mistRef.current) {
      const transitMist = Math.sin(heightProg * Math.PI) * 0.85;
      mistRef.current.style.opacity = clamp(transitMist, 0, 0.85).toFixed(3);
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
      const dt = stepDt(now, a.lastTime);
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
    const fullH = Math.max(COLLAPSED_H, Math.ceil(textEl.scrollHeight));
    const a = animRef.current;
    a.expandedH = fullH;
    a.targetH = expandedRef.current ? fullH : a.collapsedH;
    if (a.rafId === 0) {
      a.h = a.targetH;
    }
    paintAll();
  }, [paintAll]);

  useLayoutEffect(() => {
    measureHeights();
  }, [measureHeights]);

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
      if (demoTimerRef.current !== null) {
        window.clearTimeout(demoTimerRef.current);
        demoTimerRef.current = null;
      }
      if (a.rafId !== 0) {
        window.cancelAnimationFrame(a.rafId);
        a.rafId = 0;
      }
    };
  }, []);

  const setUnfolded = useCallback(
    (next: boolean, announce = false) => {
      const a = animRef.current;
      // Re-measure defensively before unfolding in case fonts finished loading
      if (textRef.current) {
        a.expandedH = Math.max(COLLAPSED_H, Math.ceil(textRef.current.scrollHeight));
      }
      a.targetH = next ? a.expandedH : a.collapsedH;
      a.targetVeil = next ? 1 : 0;

      expandedRef.current = next;
      setExpanded(next);
      if (announce) {
        setLiveStatus(next ? "Expanded full text" : "Collapsed text");
      }
      kickLoop();
    },
    [kickLoop]
  );

  // Reset cleanly when interactivity turns off
  useEffect(() => {
    const wasInteractive = prevInteractiveRef.current;
    prevInteractiveRef.current = interactive;
    if (wasInteractive && !interactive) {
      setLiveStatus("");
      setUnfolded(false, false);
    }
  }, [interactive, setUnfolded]);

  // Autonomous showcase: collapsed 2-line excerpt -> smooth curtain unfold -> full read -> fold back
  useEffect(() => {
    if (!runAutoDemo) {
      if (demoTimerRef.current !== null) {
        window.clearTimeout(demoTimerRef.current);
        demoTimerRef.current = null;
      }
      if (!userTookControl) {
        setUnfolded(false, false);
      }
      return;
    }

    let active = true;
    const schedule = (nextOpen: boolean, waitMs: number) => {
      demoTimerRef.current = window.setTimeout(() => {
        demoTimerRef.current = null;
        if (!active) return;
        if (document.hidden) {
          schedule(nextOpen, 900);
          return;
        }
        setUnfolded(nextOpen, false);
        schedule(!nextOpen, nextOpen ? 2100 : 1250);
      }, waitMs);
    };

    schedule(true, 920);

    return () => {
      active = false;
      if (demoTimerRef.current !== null) {
        window.clearTimeout(demoTimerRef.current);
        demoTimerRef.current = null;
      }
    };
  }, [runAutoDemo, userTookControl, setUnfolded]);

  const handleToggle = useCallback(
    (e: React.MouseEvent | React.KeyboardEvent) => {
      e.stopPropagation();
      if (!interactiveRef.current) return;
      stopAutoDemo();
      setUnfolded(!expandedRef.current, true);
    },
    [stopAutoDemo, setUnfolded]
  );

  return (
    <div className="relative flex h-full w-full items-center justify-center overflow-hidden px-4 select-none">
      <div
        onClick={(e) => {
          if (!interactive) return;
          handleToggle(e);
        }}
        className={`group relative w-[268px] max-w-full rounded-[16px] bg-[#1B1B1B] px-[16px] py-[14px] ${
          interactive ? "cursor-pointer" : "pointer-events-none"
        }`}
      >
        {/* Spring-animated height clipping viewport */}
        <div
          ref={viewportRef}
          id={contentId}
          className="relative h-[42px] w-full overflow-hidden"
        >
          <p
            ref={textRef}
            className="text-[13px] leading-[21px] font-normal tracking-[-0.01em] text-[#D8D8D8] select-text"
          >
            {EXCERPT}
            {/* Inline trailing reserve so the riding "less" pill never collides with the final word */}
            <span className="inline-block w-[58px]" aria-hidden="true" />
          </p>

          {/* Bottom-edge transit mist softens newly emerging lines while spring height is moving */}
          <div
            ref={mistRef}
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-[26px] opacity-0"
            style={{
              background:
                "linear-gradient(180deg, rgba(27, 27, 27, 0) 0%, #1B1B1B 92%)",
            }}
          />

          {/* Line-2 horizontal fade curtain that sweeps smoothly rightward on unfold */}
          <div
            ref={curtainRef}
            aria-hidden="true"
            className="pointer-events-none absolute right-0 bottom-0 h-[22px] w-[124px] will-change-transform"
            style={{
              background:
                "linear-gradient(90deg, rgba(27, 27, 27, 0) 0%, #1B1B1B 46%, #1B1B1B 100%)",
            }}
          />

          {/* Single continuous riding toggle button anchored at bottom-right baseline */}
          <button
            type="button"
            disabled={!interactive}
            aria-expanded={expanded}
            aria-controls={contentId}
            onClick={handleToggle}
            className={`absolute right-0 bottom-0 z-10 inline-flex h-[21px] items-center gap-[3px] rounded-full pl-[8px] text-[12px] leading-none font-medium tracking-[-0.01em] text-[#FAFAFA] transition-opacity duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/75 motion-reduce:transition-none ${
              interactive
                ? "cursor-pointer [@media(hover:hover)]:hover:opacity-80"
                : "pointer-events-none"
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
    </div>
  );
}
