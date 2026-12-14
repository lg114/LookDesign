"use client";

import React, { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { useAutoDemo } from "@/hooks/usePrefersReducedMotion";
import type { SpecimenComponentProps } from "@/data/specimens";
import { capturePointer, clamp, releasePointer, springDamp, stepDt } from "@/lib/motion";

interface SlideItem {
  id: string;
  label: string;
  src: string;
}

const SLIDES: readonly SlideItem[] = [
  { id: "tokyo", label: "Tokyo", src: "/slides/tokyo.jpg" },
  { id: "paris", label: "Paris", src: "/slides/paris.jpg" },
  { id: "new-york", label: "New York", src: "/slides/new-york.jpg" },
  { id: "seoul", label: "Seoul", src: "/slides/seoul.jpg" },
  { id: "london", label: "London", src: "/slides/london.jpg" },
] as const;

const INITIAL_INDEX = 1; // Opens on "Paris" (2nd dot active)
const DOT_IDLE_W = 7;
const DOT_ACTIVE_W = 22;
const DOT_IDLE_LUM = 104;   // #686868
const DOT_ACTIVE_LUM = 250; // #FAFAFA

// Silky iOS-style spring: crisp takeoff, zero overshoot wobble, velvety settle
const TRACK_STIFFNESS = 250;
const TRACK_DAMP = springDamp(TRACK_STIFFNESS, 0.92);

export function ProgressPagination({
  interactive = false,
  playing = false,
}: SpecimenComponentProps) {
  const { reducedMotion, userTookControl, runAutoDemo, stopAutoDemo } = useAutoDemo(playing, interactive);
  const baseId = useId();

  const [activeIndex, setActiveIndex] = useState(INITIAL_INDEX);
  const [isDragging, setIsDragging] = useState(false);

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const dotPillRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const dotBtnRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const activeIndexRef = useRef(INITIAL_INDEX);
  const reducedRef = useRef(reducedMotion);
  const wheelTimerRef = useRef<number | null>(null);
  const dragPointerIdRef = useRef<number | null>(null);
  const wakeRef = useRef<() => void>(() => {});

  const phys = useRef({
    slideW: 268,
    pos: INITIAL_INDEX * 268,
    vel: 0,
    targetIndex: INITIAL_INDEX,
    dragging: false,
    startX: 0,
    startPos: 0,
    lastX: 0,
    lastTs: 0,
    emaVx: 0, // smoothed pointer velocity (px/s)
  });

  // Paint GPU track translate3d + smoothstep-morphed dots in the exact same frame
  const paintFrame = useCallback((pos: number, slideW: number) => {
    if (trackRef.current) {
      trackRef.current.style.transform = `translate3d(${(-pos).toFixed(3)}px, 0, 0)`;
    }
    if (slideW <= 0) return;

    const progress = clamp(pos / slideW, 0, SLIDES.length - 1);
    for (let i = 0; i < SLIDES.length; i++) {
      const dot = dotPillRefs.current[i];
      if (!dot) continue;
      const lin = clamp(1 - Math.abs(progress - i), 0, 1);
      // Smoothstep softens dot expansion entry/exit without lag
      const t = lin * lin * (3 - 2 * lin);
      const w = DOT_IDLE_W + (DOT_ACTIVE_W - DOT_IDLE_W) * t;
      const lum = Math.round(DOT_IDLE_LUM + (DOT_ACTIVE_LUM - DOT_IDLE_LUM) * t);
      dot.style.width = `${w.toFixed(2)}px`;
      dot.style.backgroundColor = `rgb(${lum}, ${lum}, ${lum})`;
    }
  }, []);

  const goToSlide = useCallback(
    (index: number, instant = false) => {
      const clamped = clamp(index, 0, SLIDES.length - 1);
      const p = phys.current;
      p.targetIndex = clamped;
      activeIndexRef.current = clamped;
      setActiveIndex(clamped);

      if (instant || reducedRef.current) {
        p.pos = clamped * p.slideW;
        p.vel = 0;
        paintFrame(p.pos, p.slideW);
        return;
      }
      wakeRef.current();
    },
    [paintFrame]
  );

  // Measure viewport & paint initial track/dot styles imperatively before first paint
  useLayoutEffect(() => {
    const vp = viewportRef.current;
    if (!vp) return;

    const syncWidth = () => {
      const w = vp.clientWidth;
      const p = phys.current;
      if (w <= 0) {
        paintFrame(p.pos, p.slideW);
        return;
      }
      const ratio = p.slideW > 0 ? p.pos / p.slideW : p.targetIndex;
      p.slideW = w;
      p.pos = p.dragging ? ratio * w : p.targetIndex * w;
      if (!p.dragging) p.vel = 0;
      paintFrame(p.pos, w);
    };

    syncWidth();
    const ro = new ResizeObserver(syncWidth);
    ro.observe(vp);
    return () => ro.disconnect();
  }, [paintFrame]);

  // Sync refs inside effects for React 19 StrictMode safety; snap immediately when reduced motion activates
  useEffect(() => {
    activeIndexRef.current = activeIndex;
  }, [activeIndex]);

  useEffect(() => {
    reducedRef.current = reducedMotion;
    if (reducedMotion) {
      if (wheelTimerRef.current !== null) {
        window.clearTimeout(wheelTimerRef.current);
        wheelTimerRef.current = null;
      }
      const p = phys.current;
      if (!p.dragging) {
        p.pos = p.targetIndex * p.slideW;
        p.vel = 0;
        paintFrame(p.pos, p.slideW);
      }
    }
  }, [reducedMotion, paintFrame]);

  // Clean up active drag or pending wheel settle whenever interactivity turns off
  useEffect(() => {
    if (interactive) return;

    const hadWheelTimer = wheelTimerRef.current !== null;
    if (wheelTimerRef.current !== null) {
      window.clearTimeout(wheelTimerRef.current);
      wheelTimerRef.current = null;
    }

    const p = phys.current;
    const wasDragging = p.dragging;
    if (wasDragging) {
      p.dragging = false;
      p.emaVx = 0;
      if (dragPointerIdRef.current !== null && viewportRef.current) {
        releasePointer(viewportRef.current, dragPointerIdRef.current);
        dragPointerIdRef.current = null;
      }
      setIsDragging(false);
    }

    if (wasDragging || hadWheelTimer) {
      p.vel = 0;
      goToSlide(p.targetIndex);
    }
  }, [interactive, goToSlide]);

  // Unified demand-driven 120fps GPU spring loop
  useEffect(() => {
    let rafId = 0;
    let lastTs = 0;

    const tick = (now: number) => {
      rafId = 0;
      const dt = stepDt(now, lastTs);
      lastTs = now;
      const p = phys.current;

      if (p.dragging) {
        paintFrame(p.pos, p.slideW);
        lastTs = 0;
        return;
      }

      const targetPos = p.targetIndex * p.slideW;
      if (reducedRef.current) {
        p.pos = targetPos;
        p.vel = 0;
        paintFrame(p.pos, p.slideW);
        lastTs = 0;
        return;
      }

      p.vel += ((targetPos - p.pos) * TRACK_STIFFNESS - p.vel * TRACK_DAMP) * dt;
      p.pos += p.vel * dt;

      const maxPos = (SLIDES.length - 1) * p.slideW;
      if (p.pos < 0) {
        p.pos = 0;
        p.vel = 0;
      } else if (p.pos > maxPos) {
        p.pos = maxPos;
        p.vel = 0;
      }

      const settled = Math.abs(targetPos - p.pos) < 0.08 && Math.abs(p.vel) < 0.4;
      if (settled) {
        p.pos = targetPos;
        p.vel = 0;
      }

      paintFrame(p.pos, p.slideW);

      if (!settled) {
        rafId = requestAnimationFrame(tick);
      } else {
        lastTs = 0;
      }
    };

    wakeRef.current = () => {
      if (!rafId) {
        lastTs = performance.now();
        rafId = requestAnimationFrame(tick);
      }
    };

    return () => {
      wakeRef.current = () => {};
      if (rafId) cancelAnimationFrame(rafId);
      if (wheelTimerRef.current !== null) {
        window.clearTimeout(wheelTimerRef.current);
        wheelTimerRef.current = null;
      }
    };
  }, [paintFrame]);

  // Native non-passive horizontal wheel listener (avoids passive preventDefault warning)
  useEffect(() => {
    const vp = viewportRef.current;
    if (!vp || !interactive) return;

    const onWheel = (e: WheelEvent) => {
      const dx = Math.abs(e.deltaX) >= Math.abs(e.deltaY) ? e.deltaX : e.shiftKey ? e.deltaY : 0;
      if (Math.abs(dx) < 1) return;

      const p = phys.current;
      const maxPos = (SLIDES.length - 1) * p.slideW;
      if ((p.pos <= 0 && dx < 0) || (p.pos >= maxPos && dx > 0)) return;

      e.preventDefault();
      e.stopPropagation();
      stopAutoDemo();

      p.pos = clamp(p.pos + dx * 0.85, 0, maxPos);
      p.vel = 0;
      paintFrame(p.pos, p.slideW);

      const nearest = clamp(Math.round(p.pos / p.slideW), 0, SLIDES.length - 1);
      if (nearest !== activeIndexRef.current) {
        activeIndexRef.current = nearest;
        setActiveIndex(nearest);
      }

      if (wheelTimerRef.current !== null) {
        window.clearTimeout(wheelTimerRef.current);
        wheelTimerRef.current = null;
      }
      wheelTimerRef.current = window.setTimeout(() => {
        wheelTimerRef.current = null;
        goToSlide(clamp(Math.round(phys.current.pos / phys.current.slideW), 0, SLIDES.length - 1));
      }, 110);
    };

    vp.addEventListener("wheel", onWheel, { passive: false });
    return () => vp.removeEventListener("wheel", onWheel);
  }, [interactive, stopAutoDemo, paintFrame, goToSlide]);

  // Autonomous gallery choreography: glide serenely through cities when idle
  useEffect(() => {
    if (!runAutoDemo) {
      if (!userTookControl) goToSlide(INITIAL_INDEX, true);
      return;
    }

    let timerId: number | null = null;
    const schedule = (delayMs: number) => {
      timerId = window.setTimeout(() => {
        if (!document.hidden && !phys.current.dragging) {
          goToSlide((phys.current.targetIndex + 1) % SLIDES.length);
        }
        schedule(2400);
      }, delayMs);
    };

    schedule(950);
    return () => {
      if (timerId !== null) window.clearTimeout(timerId);
    };
  }, [runAutoDemo, userTookControl, goToSlide]);

  const finishDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    const p = phys.current;
    if (!p.dragging) return;
    p.dragging = false;
    dragPointerIdRef.current = null;
    setIsDragging(false);
    releasePointer(e.currentTarget, e.pointerId);

    const w = p.slideW || 1;
    // Inherit real finger/mouse release velocity straight into the 2nd-order spring (zero hitch!)
    const releaseVel = clamp(-p.emaVx, -2600, 2600);
    const projectedPos = p.pos + releaseVel * 0.14;
    let nextIdx = clamp(Math.round(projectedPos / w), 0, SLIDES.length - 1);

    // Light quick flick always advances cleanly by 1 slide
    if (nextIdx === p.targetIndex && Math.abs(releaseVel) > 220) {
      nextIdx = clamp(p.targetIndex + (releaseVel > 0 ? 1 : -1), 0, SLIDES.length - 1);
    }

    p.vel = releaseVel;
    goToSlide(nextIdx);
  };

  return (
    <div className="relative flex h-full w-full items-center justify-center overflow-hidden px-4 select-none">
      <div className="flex w-[clamp(216px,66cqi,268px)] max-w-full flex-col items-center gap-[14px]">
        {/* Pure GPU Spring Carousel Viewport */}
        <div
          ref={viewportRef}
          role="region"
          aria-roledescription="carousel"
          aria-label="City photography carousel"
          data-testid="pagination-carousel"
          tabIndex={interactive ? 0 : -1}
          onPointerDown={(e) => {
            if (!interactive || (e.pointerType === "mouse" && e.button !== 0)) return;
            e.stopPropagation();
            stopAutoDemo();
            capturePointer(e.currentTarget, e.pointerId);
            dragPointerIdRef.current = e.pointerId;
            if (wheelTimerRef.current !== null) {
              window.clearTimeout(wheelTimerRef.current);
              wheelTimerRef.current = null;
            }

            const p = phys.current;
            p.dragging = true;
            p.startX = e.clientX;
            p.startPos = p.pos;
            p.lastX = e.clientX;
            p.lastTs = performance.now();
            p.emaVx = 0;
            p.vel = 0;
            setIsDragging(true);
          }}
          onPointerMove={(e) => {
            const p = phys.current;
            if (!p.dragging) return;
            const now = performance.now();
            const dtSec = Math.max(0.004, (now - p.lastTs) / 1000);
            const instVx = (e.clientX - p.lastX) / dtSec;
            p.emaVx = p.emaVx * 0.55 + instVx * 0.45;
            p.lastX = e.clientX;
            p.lastTs = now;

            const maxPos = (SLIDES.length - 1) * p.slideW;
            const rawPos = p.startPos - (e.clientX - p.startX);
            const clampedPos = clamp(rawPos, 0, maxPos);
            if (clampedPos !== rawPos) p.emaVx = 0;
            p.pos = clampedPos;
            paintFrame(p.pos, p.slideW);

            const nearest = clamp(Math.round(p.pos / p.slideW), 0, SLIDES.length - 1);
            if (nearest !== activeIndexRef.current) {
              activeIndexRef.current = nearest;
              setActiveIndex(nearest);
            }
          }}
          onPointerUp={finishDrag}
          onPointerCancel={finishDrag}
          onKeyDown={(e) => {
            if (!interactive) return;
            if (e.key === "ArrowRight") {
              e.preventDefault();
              stopAutoDemo();
              goToSlide(phys.current.targetIndex + 1);
            } else if (e.key === "ArrowLeft") {
              e.preventDefault();
              stopAutoDemo();
              goToSlide(phys.current.targetIndex - 1);
            } else if (e.key === "Home") {
              e.preventDefault();
              stopAutoDemo();
              goToSlide(0);
            } else if (e.key === "End") {
              e.preventDefault();
              stopAutoDemo();
              goToSlide(SLIDES.length - 1);
            }
          }}
          className={`relative aspect-[4/3] w-full overflow-hidden rounded-[20px] bg-[#1C1C1C] focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-white/45 ${
            interactive ? (isDragging ? "cursor-grabbing" : "cursor-grab") : "pointer-events-none"
          }`}
          style={{ touchAction: "pan-y" }}
        >
          <div
            ref={trackRef}
            className="flex h-full w-full will-change-transform"
          >
            {SLIDES.map((slide, i) => (
              <div
                key={slide.id}
                id={`${baseId}-panel-${slide.id}`}
                role="tabpanel"
                aria-roledescription="slide"
                aria-labelledby={`${baseId}-tab-${slide.id}`}
                aria-hidden={i !== activeIndex ? true : undefined}
                data-testid={`carousel-slide-${slide.id}`}
                className="relative h-full w-full shrink-0 overflow-hidden"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={slide.src}
                  alt={slide.label}
                  draggable={false}
                  decoding="async"
                  loading={Math.abs(i - INITIAL_INDEX) <= 1 ? "eager" : "lazy"}
                  className="pointer-events-none h-full w-full object-cover select-none"
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 bottom-0 h-[44%]"
                  style={{
                    background: "linear-gradient(to top, rgba(0,0,0,0.42) 0%, rgba(0,0,0,0.12) 45%, transparent 100%)",
                  }}
                />
                <span className="pointer-events-none absolute bottom-[13px] left-[15px] text-[15px] leading-none font-semibold tracking-[-0.02em] text-white">
                  {slide.label}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Bare Same-Frame Spring-Linked Morphing Pagination Dots */}
        <div
          role="tablist"
          aria-label="Slide pagination"
          data-testid="progress-pagination-dots"
          data-active-index={activeIndex}
          className="inline-flex items-center gap-[3px]"
        >
          {SLIDES.map((slide, i) => {
            const isSelected = i === activeIndex;
            return (
              <button
                key={slide.id}
                ref={(el) => {
                  dotBtnRefs.current[i] = el;
                }}
                type="button"
                id={`${baseId}-tab-${slide.id}`}
                role="tab"
                data-testid={`pagination-dot-${i}`}
                aria-selected={isSelected}
                aria-controls={`${baseId}-panel-${slide.id}`}
                aria-label={`Go to ${slide.label} (slide ${i + 1} of ${SLIDES.length})`}
                tabIndex={interactive ? (isSelected ? 0 : -1) : -1}
                disabled={!interactive}
                onClick={(e) => {
                  if (!interactive) return;
                  e.stopPropagation();
                  stopAutoDemo();
                  goToSlide(i);
                }}
                onKeyDown={(e) => {
                  if (!interactive) return;
                  let next: number | null = null;
                  if (e.key === "ArrowRight") next = (activeIndex + 1) % SLIDES.length;
                  else if (e.key === "ArrowLeft") next = (activeIndex - 1 + SLIDES.length) % SLIDES.length;
                  else if (e.key === "Home") next = 0;
                  else if (e.key === "End") next = SLIDES.length - 1;
                  if (next !== null) {
                    e.preventDefault();
                    stopAutoDemo();
                    dotBtnRefs.current[next]?.focus();
                    goToSlide(next);
                  }
                }}
                className={`inline-flex h-[22px] items-center justify-center rounded-full px-[2.5px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/45 ${
                  interactive ? "cursor-pointer" : "pointer-events-none"
                }`}
              >
                <span
                  ref={(el) => {
                    dotPillRefs.current[i] = el;
                  }}
                  aria-hidden="true"
                  className="block h-[7px] rounded-full will-change-[width]"
                />
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
