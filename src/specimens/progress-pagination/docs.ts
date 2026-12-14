import type { SpecimenDocs } from "@/specimens/types";

export const docs: SpecimenDocs = {
  prompt: `Build a standalone GPU-composited image carousel with bare, spring-linked Pagination Dots underneath: a clean borderless rounded 4:3 card driven by a 2nd-order velocity-inheriting spring on translate3d (zero native scroll-snap hitch), supporting 1:1 mouse/touch dragging strictly clamped at the first and last slides (zero overscroll past edges), flick velocity projection, horizontal trackpad wheel, keyboard arrows, and interruptible dot clicks — with pagination dots smoothly morphing (7px #686868 ↔ 22px #FAFAFA) in the exact same rAF frame. Zero outer dot pill frame, zero play/pause button, zero external CSS required.

0. Start from what exists
- Inspect my project's stack (framework, styling setup, image component/assets, and reduced-motion utilities) and summarize briefly what you found.
- Before editing, ask me one at a time (marking the recommended option): (a) the slides array (image URLs + bottom-left labels) and aspect ratio (4:3 recommended), (b) the initial active slide index (default 1), and (c) whether to keep the exact darkroom monochrome dot tokens (#686868 idle → #FAFAFA active pill, 7px → 22px) or bind to my theme tokens. Wait for my go-ahead.

1. Visual & Spatial Tokens (pure borderless card + bare dots)
- Wrapper: flex flex-col items-center gap-[14px], zero borders or drop shadows.
- Carousel viewport: relative aspect-[4/3] w-full overflow-hidden rounded-[20px] bg-[#1C1C1C] with touchAction: "pan-y" so vertical page scrolling stays natural while horizontal drags glide smoothly.
- Slide track: flex h-full w-full will-change-transform translated strictly via translate3d(-pos px, 0, 0). Each slide is relative h-full w-full shrink-0 overflow-hidden with full-bleed object-cover image (decoding="async", loading="eager" only on the initial slide and immediate neighbors |i - initialIndex| <= 1, and loading="lazy" on distant slides), subtle bottom scrim linear-gradient(to top, rgba(0,0,0,0.42) 0%, rgba(0,0,0,0.12) 45%, transparent 100%), and bottom-left label (bottom-[13px] left-[15px] text-[15px] font-semibold tracking-[-0.02em] text-white).
- Bare pagination dots row (directly below card, zero outer capsule): inline-flex items-center gap-[3px], each dot inside an accessible 22px-tall button; visual dot is h-[7px] rounded-full smoothly interpolating width 7px ↔ 22px and color #686868 ↔ #FAFAFA.

2. Velocity-Inheriting 2nd-Order GPU Spring & Same-Frame Dot Morph
- Drive track position pos via a single demand-driven requestAnimationFrame loop (dt clamped <= 0.032s) with stiffness = 250 and damping = 2 * sqrt(250) * 0.92 (~29.1, silky iOS deceleration with zero overshoot wobble).
- During mouse/touch drag, track pointer 1:1 strictly clamped within [0, maxPos] (no overscroll past the first or last slide) with EMA velocity smoothing (0.55 prev + 0.45 inst; zeroed when pinned at a boundary). On release, inject releaseVel directly into the spring velocity and project landing slide via pos + releaseVel * 0.14 (with light flick threshold 220px/s) for a zero-hitch handoff.
- Paint both track translate3d and smoothstep-eased dot widths/luminance (t = lin * lin * (3 - 2 * lin)) inside the exact same frame; omit JSX inline style={{ transform }} on the track and style={{ width, backgroundColor }} on dot pills, initializing both imperatively in useLayoutEffect before first paint so React re-renders or StrictMode remounts never overwrite live rAF values.
- Support horizontal trackpad wheel with 110ms spring-snap settle, ResizeObserver alignment, StrictMode-safe ref syncing in useEffect (immediately snapping to the target slide when prefers-reduced-motion: reduce activates), and clean drag/wheel-timer teardown to the target slide if interactivity turns off mid-gesture.

3. Accessibility & Keyboard Navigation
- Carousel viewport exposes role="region" aria-roledescription="carousel" tabIndex={0} with ArrowLeft/ArrowRight/Home/End navigation.
- Dots row uses WAI-ARIA Carousel with Tabbed Slide Picker: generate a unique prefix via useId(), link each role="tab" dot (id + aria-selected + aria-controls) to its slide panel (id + role="tabpanel" + aria-roledescription="slide" + aria-labelledby + aria-hidden on inactive slides), with roving tabIndex and Arrow/Home/End navigation.

4. Check
- Dragging, flicking, trackpad swiping, or rapidly clicking dots feels liquid-smooth at 120fps with zero hitch on release, firm zero-overscroll stops on the first and last slides, and dots morphing in exact same-frame sync with the slides.`,
  code: `"use client";

import React, { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";

export interface CarouselSlide {
  id: string;
  label: string;
  imageUrl?: string;
  /** Fallback CSS background if no imageUrl is provided */
  background?: string;
}

export interface PaginationCarouselProps {
  slides?: readonly CarouselSlide[];
  defaultIndex?: number;
  onChange?: (nextIndex: number) => void;
  ariaLabel?: string;
  className?: string;
}

const DEFAULT_SLIDES: readonly CarouselSlide[] = [
  { id: "tokyo", label: "Tokyo", background: "linear-gradient(160deg, #C7C9C4 0%, #8E8C84 52%, #474642 100%)" },
  { id: "paris", label: "Paris", background: "linear-gradient(165deg, #B9CDE0 0%, #8C9BA8 45%, #B8AC96 100%)" },
  { id: "new-york", label: "New York", background: "linear-gradient(160deg, #D9C3A8 0%, #9E866D 52%, #4A3E33 100%)" },
  { id: "seoul", label: "Seoul", background: "linear-gradient(160deg, #7C8CA8 0%, #4A5A70 52%, #242E3D 100%)" },
  { id: "london", label: "London", background: "linear-gradient(160deg, #272E3D 0%, #1B202C 55%, #11141C 100%)" },
];

const DOT_IDLE_W = 7;
const DOT_ACTIVE_W = 22;
const DOT_IDLE_LUM = 104;
const DOT_ACTIVE_LUM = 250;

const TRACK_STIFFNESS = 250;
const TRACK_DAMP = 2 * Math.sqrt(TRACK_STIFFNESS) * 0.92;

const clamp = (v: number, min: number, max: number) => (v < min ? min : v > max ? max : v);

export function PaginationCarousel({
  slides = DEFAULT_SLIDES,
  defaultIndex = 1,
  onChange,
  ariaLabel = "Image carousel",
  className = "",
}: PaginationCarouselProps) {
  const safeSlides = slides.length > 0 ? slides : DEFAULT_SLIDES;
  const initialIdx = clamp(defaultIndex, 0, safeSlides.length - 1);
  const baseId = useId();

  const [activeIndex, setActiveIndex] = useState(initialIdx);
  const [isDragging, setIsDragging] = useState(false);

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const dotPillRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const dotBtnRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const activeIndexRef = useRef(initialIdx);
  const onChangeRef = useRef(onChange);
  const reducedRef = useRef(false);
  const wheelTimerRef = useRef<number | null>(null);
  const wakeRef = useRef<() => void>(() => {});

  const phys = useRef({
    slideW: 268,
    pos: initialIdx * 268,
    vel: 0,
    targetIndex: initialIdx,
    dragging: false,
    startX: 0,
    startPos: 0,
    lastX: 0,
    lastTs: 0,
    emaVx: 0,
  });

  const paintFrame = useCallback(
    (pos: number, slideW: number) => {
      if (trackRef.current) {
        trackRef.current.style.transform = \`translate3d(\${(-pos).toFixed(3)}px, 0, 0)\`;
      }
      if (slideW <= 0) return;

      const progress = clamp(pos / slideW, 0, safeSlides.length - 1);
      for (let i = 0; i < safeSlides.length; i++) {
        const dot = dotPillRefs.current[i];
        if (!dot) continue;
        const lin = clamp(1 - Math.abs(progress - i), 0, 1);
        const t = lin * lin * (3 - 2 * lin);
        const w = DOT_IDLE_W + (DOT_ACTIVE_W - DOT_IDLE_W) * t;
        const lum = Math.round(DOT_IDLE_LUM + (DOT_ACTIVE_LUM - DOT_IDLE_LUM) * t);
        dot.style.width = \`\${w.toFixed(2)}px\`;
        dot.style.backgroundColor = \`rgb(\${lum}, \${lum}, \${lum})\`;
      }
    },
    [safeSlides.length]
  );

  const goToSlide = useCallback(
    (index: number, instant = false) => {
      const clamped = clamp(index, 0, safeSlides.length - 1);
      const p = phys.current;
      p.targetIndex = clamped;
      if (clamped !== activeIndexRef.current) {
        activeIndexRef.current = clamped;
        setActiveIndex(clamped);
        onChangeRef.current?.(clamped);
      }

      if (instant || reducedRef.current) {
        p.pos = clamped * p.slideW;
        p.vel = 0;
        paintFrame(p.pos, p.slideW);
        return;
      }
      wakeRef.current();
    },
    [paintFrame, safeSlides.length]
  );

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

  useEffect(() => {
    activeIndexRef.current = activeIndex;
  }, [activeIndex]);

  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => {
      reducedRef.current = mq.matches;
      if (mq.matches) {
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
    };
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, [paintFrame]);

  useEffect(() => {
    let rafId = 0;
    let lastTs = 0;

    const tick = (now: number) => {
      rafId = 0;
      const dt = lastTs ? Math.min(0.032, (now - lastTs) / 1000) : 0.016;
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

      const maxPos = (safeSlides.length - 1) * p.slideW;
      if (p.pos < 0) { p.pos = 0; p.vel = 0; }
      else if (p.pos > maxPos) { p.pos = maxPos; p.vel = 0; }

      const settled = Math.abs(targetPos - p.pos) < 0.08 && Math.abs(p.vel) < 0.4;
      if (settled) {
        p.pos = targetPos;
        p.vel = 0;
      }

      paintFrame(p.pos, p.slideW);
      if (!settled) rafId = requestAnimationFrame(tick);
      else lastTs = 0;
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
  }, [paintFrame, safeSlides.length]);

  useEffect(() => {
    const vp = viewportRef.current;
    if (!vp) return;

    const onWheel = (e: WheelEvent) => {
      const dx = Math.abs(e.deltaX) >= Math.abs(e.deltaY) ? e.deltaX : e.shiftKey ? e.deltaY : 0;
      if (Math.abs(dx) < 1) return;
      const p = phys.current;
      const maxPos = (safeSlides.length - 1) * p.slideW;
      if ((p.pos <= 0 && dx < 0) || (p.pos >= maxPos && dx > 0)) return;
      e.preventDefault();
      p.pos = clamp(p.pos + dx * 0.85, 0, maxPos);
      p.vel = 0;
      paintFrame(p.pos, p.slideW);

      const nearest = clamp(Math.round(p.pos / p.slideW), 0, safeSlides.length - 1);
      if (nearest !== activeIndexRef.current) {
        activeIndexRef.current = nearest;
        setActiveIndex(nearest);
        onChangeRef.current?.(nearest);
      }

      if (wheelTimerRef.current !== null) {
        window.clearTimeout(wheelTimerRef.current);
        wheelTimerRef.current = null;
      }
      wheelTimerRef.current = window.setTimeout(() => {
        wheelTimerRef.current = null;
        goToSlide(clamp(Math.round(phys.current.pos / phys.current.slideW), 0, safeSlides.length - 1));
      }, 110);
    };

    vp.addEventListener("wheel", onWheel, { passive: false });
    return () => vp.removeEventListener("wheel", onWheel);
  }, [paintFrame, goToSlide, safeSlides.length]);

  const finishDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    const p = phys.current;
    if (!p.dragging) return;
    p.dragging = false;
    setIsDragging(false);
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {}

    const w = p.slideW || 1;
    const releaseVel = clamp(-p.emaVx, -2600, 2600);
    const projectedPos = p.pos + releaseVel * 0.14;
    let nextIdx = clamp(Math.round(projectedPos / w), 0, safeSlides.length - 1);
    if (nextIdx === p.targetIndex && Math.abs(releaseVel) > 220) {
      nextIdx = clamp(p.targetIndex + (releaseVel > 0 ? 1 : -1), 0, safeSlides.length - 1);
    }
    p.vel = releaseVel;
    goToSlide(nextIdx);
  };

  return (
    <div className={\`flex w-[268px] max-w-full flex-col items-center gap-[14px] select-none \${className}\`}>
      <div
        ref={viewportRef}
        role="region"
        aria-roledescription="carousel"
        aria-label={ariaLabel}
        tabIndex={0}
        onPointerDown={(e) => {
          if (e.pointerType === "mouse" && e.button !== 0) return;
          try { e.currentTarget.setPointerCapture(e.pointerId); } catch {}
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
          const instVx = (e.clientX - p.lastX) / Math.max(0.004, (now - p.lastTs) / 1000);
          p.emaVx = p.emaVx * 0.55 + instVx * 0.45;
          p.lastX = e.clientX;
          p.lastTs = now;
          const maxPos = (safeSlides.length - 1) * p.slideW;
          const rawPos = p.startPos - (e.clientX - p.startX);
          const clampedPos = clamp(rawPos, 0, maxPos);
          if (clampedPos !== rawPos) p.emaVx = 0;
          p.pos = clampedPos;
          paintFrame(p.pos, p.slideW);

          const nearest = clamp(Math.round(p.pos / p.slideW), 0, safeSlides.length - 1);
          if (nearest !== activeIndexRef.current) {
            activeIndexRef.current = nearest;
            setActiveIndex(nearest);
            onChangeRef.current?.(nearest);
          }
        }}
        onPointerUp={finishDrag}
        onPointerCancel={finishDrag}
        onKeyDown={(e) => {
          if (e.key === "ArrowRight") { e.preventDefault(); goToSlide(phys.current.targetIndex + 1); }
          else if (e.key === "ArrowLeft") { e.preventDefault(); goToSlide(phys.current.targetIndex - 1); }
          else if (e.key === "Home") { e.preventDefault(); goToSlide(0); }
          else if (e.key === "End") { e.preventDefault(); goToSlide(safeSlides.length - 1); }
        }}
        className={\`relative aspect-[4/3] w-full overflow-hidden rounded-[20px] bg-[#1C1C1C] focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-white/45 \${
          isDragging ? "cursor-grabbing" : "cursor-grab"
        }\`}
        style={{ touchAction: "pan-y" }}
      >
        <div
          ref={trackRef}
          className="flex h-full w-full will-change-transform"
        >
          {safeSlides.map((slide, i) => (
            <div
              key={slide.id}
              id={\`\${baseId}-panel-\${slide.id}\`}
              role="tabpanel"
              aria-roledescription="slide"
              aria-labelledby={\`\${baseId}-tab-\${slide.id}\`}
              aria-hidden={i !== activeIndex ? true : undefined}
              className="relative h-full w-full shrink-0 overflow-hidden"
              style={!slide.imageUrl ? { background: slide.background } : undefined}
            >
              {slide.imageUrl ? (
                <img
                  src={slide.imageUrl}
                  alt={slide.label}
                  draggable={false}
                  decoding="async"
                  loading={Math.abs(i - initialIdx) <= 1 ? "eager" : "lazy"}
                  className="pointer-events-none h-full w-full object-cover select-none"
                />
              ) : null}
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

      <div role="tablist" aria-label="Slide pagination" className="inline-flex items-center gap-[3px]">
        {safeSlides.map((slide, i) => {
          const isSelected = i === activeIndex;
          return (
            <button
              key={slide.id}
              ref={(el) => {
                dotBtnRefs.current[i] = el;
              }}
              type="button"
              id={\`\${baseId}-tab-\${slide.id}\`}
              role="tab"
              aria-selected={isSelected}
              aria-controls={\`\${baseId}-panel-\${slide.id}\`}
              aria-label={\`Go to \${slide.label} (slide \${i + 1} of \${safeSlides.length})\`}
              tabIndex={isSelected ? 0 : -1}
              onClick={() => goToSlide(i)}
              onKeyDown={(e) => {
                let next: number | null = null;
                if (e.key === "ArrowRight") next = (activeIndex + 1) % safeSlides.length;
                else if (e.key === "ArrowLeft") next = (activeIndex - 1 + safeSlides.length) % safeSlides.length;
                else if (e.key === "Home") next = 0;
                else if (e.key === "End") next = safeSlides.length - 1;
                if (next !== null) {
                  e.preventDefault();
                  dotBtnRefs.current[next]?.focus();
                  goToSlide(next);
                }
              }}
              className="inline-flex h-[22px] cursor-pointer items-center justify-center rounded-full px-[2.5px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/45"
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
  );
}`,
};
