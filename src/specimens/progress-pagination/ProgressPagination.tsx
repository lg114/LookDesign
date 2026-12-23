"use client";

import React, {
  useCallback,
  useEffect,
  useId,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
} from "react";

export interface CarouselSlide {
  id: string;
  label: string;
  imageUrl?: string;
  /** Fallback CSS background if no imageUrl is provided. */
  background?: string;
}

export interface ProgressPaginationHandle {
  goTo: (index: number, instant?: boolean) => void;
  getTargetIndex: () => number;
  isDragging: () => boolean;
}

export interface ProgressPaginationProps {
  slides?: readonly CarouselSlide[];
  defaultIndex?: number;
  onChange?: (nextIndex: number) => void;
  onInteract?: () => void;
  ariaLabel?: string;
  disabled?: boolean;
  className?: string;
  ref?: React.Ref<ProgressPaginationHandle>;
}

const DEFAULT_SLIDES: readonly CarouselSlide[] = [
  {
    id: "iceland",
    label: "Iceland",
    background: "linear-gradient(160deg, #9AA1A6 0%, #52585E 52%, #1D2024 100%)",
  },
  {
    id: "dolomites",
    label: "Dolomites",
    background: "linear-gradient(165deg, #5F7085 0%, #344154 50%, #191F29 100%)",
  },
  {
    id: "faroe",
    label: "Faroe",
    background: "linear-gradient(160deg, #8B9396 0%, #444E4C 54%, #1C2324 100%)",
  },
  {
    id: "lofoten",
    label: "Lofoten",
    background: "linear-gradient(160deg, #2B4552 0%, #1A2B36 52%, #0F171F 100%)",
  },
  {
    id: "namibia",
    label: "Namibia",
    background: "linear-gradient(160deg, #6E7F99 0%, #4A4452 52%, #24242F 100%)",
  },
];

const SLIDE_GAP = 6;
const DOT_IDLE_W = 7;
const DOT_ACTIVE_W = 22;

// Silky iOS-style spring: crisp takeoff, zero overshoot wobble, velvety settle
const TRACK_STIFFNESS = 250;
const TRACK_DAMP = 2 * Math.sqrt(TRACK_STIFFNESS) * 0.92;

const clamp = (v: number, min: number, max: number) => (v < min ? min : v > max ? max : v);

function capturePointer(el: Element, pointerId: number) {
  try {
    el.setPointerCapture(pointerId);
  } catch {
    // Unsupported or already released pointer id
  }
}

function releasePointer(el: Element, pointerId: number) {
  try {
    if (el.hasPointerCapture(pointerId)) {
      el.releasePointerCapture(pointerId);
    }
  } catch {
    // Unsupported or already released pointer id
  }
}

export function ProgressPagination({
  slides = DEFAULT_SLIDES,
  defaultIndex = 1,
  onChange,
  onInteract,
  ariaLabel = "Image carousel",
  disabled = false,
  className = "w-[268px] max-w-full",
  ref,
}: ProgressPaginationProps) {
  const safeSlides = slides.length > 0 ? slides : DEFAULT_SLIDES;
  const initialIdx = clamp(defaultIndex, 0, safeSlides.length - 1);
  const baseId = useId();

  const [activeIndex, setActiveIndex] = useState(initialIdx);
  const [isDragging, setIsDragging] = useState(false);

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const slideRefs = useRef<(HTMLDivElement | null)[]>([]);
  const dotPillRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const dotBtnRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const activeIndexRef = useRef(initialIdx);
  const onChangeRef = useRef(onChange);
  const onInteractRef = useRef(onInteract);
  const disabledRef = useRef(disabled);
  const reducedRef = useRef(false);
  const wheelTimerRef = useRef<number | null>(null);
  const dragPointerIdRef = useRef<number | null>(null);
  const wakeRef = useRef<() => void>(() => {});

  const phys = useRef({
    slideW: 268 + SLIDE_GAP,
    pos: initialIdx * (268 + SLIDE_GAP),
    vel: 0,
    targetIndex: initialIdx,
    dragging: false,
    startX: 0,
    startPos: 0,
    lastX: 0,
    lastTs: 0,
    emaVx: 0,
  });

  // Paint GPU track translate (%) + gutter + offscreen slide hide + dots in the exact same frame
  const paintFrame = useCallback(
    (pos: number, slideW: number) => {
      if (slideW <= 0) return;

      const progress = clamp(pos / slideW, 0, safeSlides.length - 1);
      if (trackRef.current) {
        // Combine percentage translate with exact gap offset so slides never drift or bleed at fractional DPRs
        trackRef.current.style.transform = `translate(calc(${(-progress * 100).toFixed(4)}% - ${(progress * SLIDE_GAP).toFixed(2)}px), 0)`;
      }
      for (let i = 0; i < safeSlides.length; i++) {
        const slideEl = slideRefs.current[i];
        if (slideEl) {
          slideEl.style.visibility = Math.abs(progress - i) >= 0.999 ? "hidden" : "visible";
        }
        const dot = dotPillRefs.current[i];
        if (!dot) continue;
        const lin = clamp(1 - Math.abs(progress - i), 0, 1);
        const t = lin * lin * (3 - 2 * lin);
        const w = DOT_IDLE_W + (DOT_ACTIVE_W - DOT_IDLE_W) * t;
        dot.style.width = `${w.toFixed(2)}px`;
        dot.style.backgroundColor = `color-mix(in srgb, var(--ld-dot-active) ${(t * 100).toFixed(1)}%, var(--ld-dot-idle))`;
      }
    },
    [safeSlides.length]
  );

  const goToSlide = useCallback(
    (index: number, instant = false, notify = true) => {
      const clamped = clamp(index, 0, safeSlides.length - 1);
      const p = phys.current;
      p.targetIndex = clamped;
      if (clamped !== activeIndexRef.current) {
        activeIndexRef.current = clamped;
        setActiveIndex(clamped);
        if (notify) onChangeRef.current?.(clamped);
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

  // Measure viewport & paint initial track/dot styles imperatively before first paint
  useLayoutEffect(() => {
    const vp = viewportRef.current;
    if (!vp) return;

    const syncWidth = () => {
      const w = vp.getBoundingClientRect().width;
      const p = phys.current;
      if (w <= 0) {
        paintFrame(p.pos, p.slideW);
        return;
      }
      const step = w + SLIDE_GAP;
      const ratio = p.slideW > 0 ? p.pos / p.slideW : p.targetIndex;
      p.slideW = step;
      p.pos = p.dragging ? ratio * step : p.targetIndex * step;
      if (!p.dragging) p.vel = 0;
      paintFrame(p.pos, step);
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
    onInteractRef.current = onInteract;
  }, [onInteract]);

  useEffect(() => {
    disabledRef.current = disabled;
  }, [disabled]);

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

  // Clean up active drag or pending wheel settle whenever interactivity turns off
  useEffect(() => {
    if (!disabled) return;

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
      goToSlide(p.targetIndex, false, false);
    }
  }, [disabled, goToSlide]);

  // Unified demand-driven GPU spring loop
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

  // Native non-passive horizontal wheel listener (avoids passive preventDefault warning)
  useEffect(() => {
    const vp = viewportRef.current;
    if (!vp || disabled) return;

    const onWheel = (e: WheelEvent) => {
      const dx = Math.abs(e.deltaX) >= Math.abs(e.deltaY) ? e.deltaX : e.shiftKey ? e.deltaY : 0;
      if (Math.abs(dx) < 1) return;
      const p = phys.current;
      const maxPos = (safeSlides.length - 1) * p.slideW;
      if ((p.pos <= 0 && dx < 0) || (p.pos >= maxPos && dx > 0)) return;
      e.preventDefault();
      e.stopPropagation();
      onInteractRef.current?.();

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
  }, [disabled, paintFrame, goToSlide, safeSlides.length]);

  useImperativeHandle(
    ref,
    () => ({
      goTo: (index: number, instant = false) => {
        goToSlide(index, instant, false);
      },
      getTargetIndex: () => phys.current.targetIndex,
      isDragging: () => phys.current.dragging,
    }),
    [goToSlide]
  );

  const finishDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    const p = phys.current;
    if (!p.dragging) return;
    p.dragging = false;
    dragPointerIdRef.current = null;
    setIsDragging(false);
    releasePointer(e.currentTarget, e.pointerId);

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
    <div
      className={`flex max-w-full flex-col items-center gap-[14px] select-none [--ld-dot-active:#141414] [--ld-dot-idle:rgba(0,0,0,0.22)] dark:[--ld-dot-active:#FAFAFA] dark:[--ld-dot-idle:#686868] ${className}`}
    >
      <div
        ref={viewportRef}
        role="region"
        aria-roledescription="carousel"
        aria-label={ariaLabel}
        data-testid="pagination-carousel"
        tabIndex={disabled ? -1 : 0}
        onPointerDown={(e) => {
          if (disabled || (e.pointerType === "mouse" && e.button !== 0)) return;
          e.stopPropagation();
          onInteractRef.current?.();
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
          if (disabled) return;
          if (e.key === "ArrowRight") {
            e.preventDefault();
            onInteractRef.current?.();
            goToSlide(phys.current.targetIndex + 1);
          } else if (e.key === "ArrowLeft") {
            e.preventDefault();
            onInteractRef.current?.();
            goToSlide(phys.current.targetIndex - 1);
          } else if (e.key === "Home") {
            e.preventDefault();
            onInteractRef.current?.();
            goToSlide(0);
          } else if (e.key === "End") {
            e.preventDefault();
            onInteractRef.current?.();
            goToSlide(safeSlides.length - 1);
          }
        }}
        className={`relative aspect-[4/3] w-full overflow-hidden rounded-[20px] bg-[#ECECEC] dark:bg-[#141414] focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-black/35 dark:focus-visible:outline-white/45 ${
          disabled ? "pointer-events-none" : isDragging ? "cursor-grabbing" : "cursor-grab"
        }`}
        style={{ touchAction: "pan-y" }}
      >
        <div ref={trackRef} className="flex h-full w-full gap-[6px]">
          {safeSlides.map((slide, i) => (
            <div
              key={slide.id}
              ref={(el) => {
                slideRefs.current[i] = el;
              }}
              id={`${baseId}-panel-${slide.id}`}
              role="tabpanel"
              aria-roledescription="slide"
              aria-labelledby={`${baseId}-tab-${slide.id}`}
              aria-hidden={i !== activeIndex ? true : undefined}
              data-testid={`carousel-slide-${slide.id}`}
              className="relative h-full w-full shrink-0 overflow-hidden"
              style={!slide.imageUrl ? { background: slide.background } : undefined}
            >
              {slide.imageUrl ? (
                /* eslint-disable-next-line @next/next/no-img-element */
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
                  background:
                    "linear-gradient(to top, rgba(0,0,0,0.42) 0%, rgba(0,0,0,0.12) 45%, transparent 100%)",
                }}
              />
              <span className="pointer-events-none absolute bottom-[13px] left-[15px] text-[15px] leading-none font-semibold tracking-[-0.02em] text-white">
                {slide.label}
              </span>
            </div>
          ))}
        </div>
      </div>

      <div
        role="tablist"
        aria-label="Slide pagination"
        data-testid="progress-pagination-dots"
        data-active-index={activeIndex}
        className="inline-flex items-center gap-[3px]"
      >
        {safeSlides.map((slide, i) => {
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
              aria-label={`Go to ${slide.label} (slide ${i + 1} of ${safeSlides.length})`}
              tabIndex={disabled ? -1 : isSelected ? 0 : -1}
              disabled={disabled}
              onClick={(e) => {
                if (disabled) return;
                e.stopPropagation();
                onInteractRef.current?.();
                goToSlide(i);
              }}
              onKeyDown={(e) => {
                if (disabled) return;
                let next: number | null = null;
                if (e.key === "ArrowRight") next = (activeIndex + 1) % safeSlides.length;
                else if (e.key === "ArrowLeft")
                  next = (activeIndex - 1 + safeSlides.length) % safeSlides.length;
                else if (e.key === "Home") next = 0;
                else if (e.key === "End") next = safeSlides.length - 1;
                if (next !== null) {
                  e.preventDefault();
                  onInteractRef.current?.();
                  dotBtnRefs.current[next]?.focus();
                  goToSlide(next);
                }
              }}
              className={`inline-flex h-[22px] items-center justify-center rounded-full px-[2.5px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black/35 dark:focus-visible:outline-white/45 ${
                disabled ? "pointer-events-none" : "cursor-pointer"
              }`}
            >
              <span
                ref={(el) => {
                  dotPillRefs.current[i] = el;
                }}
                aria-hidden="true"
                className="block h-[7px] rounded-full"
              />
            </button>
          );
        })}
      </div>
    </div>
  );
}
