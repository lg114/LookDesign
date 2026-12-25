"use client";

import React, { useCallback, useEffect, useId, useImperativeHandle, useLayoutEffect, useRef, useState } from "react";

export interface CarouselSlide {
  id: string;
  label: string;
  imageUrl?: string;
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
  { id: "iceland", label: "Iceland", background: "linear-gradient(160deg, #9AA1A6 0%, #52585E 52%, #1D2024 100%)" },
  { id: "dolomites", label: "Dolomites", background: "linear-gradient(165deg, #5F7085 0%, #344154 50%, #191F29 100%)" },
  { id: "faroe", label: "Faroe", background: "linear-gradient(160deg, #8B9396 0%, #444E4C 54%, #1C2324 100%)" },
  { id: "lofoten", label: "Lofoten", background: "linear-gradient(160deg, #2B4552 0%, #1A2B36 52%, #0F171F 100%)" },
  { id: "namibia", label: "Namibia", background: "linear-gradient(160deg, #6E7F99 0%, #4A4452 52%, #24242F 100%)" },
];

const SLIDE_GAP = 6, DOT_IDLE_W = 7, DOT_ACTIVE_W = 22;
const TRACK_STIFFNESS = 250;
const TRACK_DAMP = 2 * Math.sqrt(TRACK_STIFFNESS) * 0.92;
const clamp = (v: number, min: number, max: number) => (v < min ? min : v > max ? max : v);

function releasePointer(el: Element, pointerId: number) {
  try { if (el.hasPointerCapture(pointerId)) el.releasePointerCapture(pointerId); } catch {}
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
  const count = safeSlides.length;
  const initialIdx = clamp(defaultIndex, 0, count - 1);
  const baseId = useId();

  const [activeIndex, setActiveIndex] = useState(initialIdx);
  const [isDragging, setIsDragging] = useState(false);

  const domRef = useRef({
    viewport: null as HTMLDivElement | null,
    track: null as HTMLDivElement | null,
    slides: [] as Array<HTMLDivElement | null>,
    dotPills: [] as Array<HTMLSpanElement | null>,
    dotBtns: [] as Array<HTMLButtonElement | null>,
  });

  const propsRef = useRef({ onChange, onInteract, disabled });
  const stateRef = useRef({ activeIndex: initialIdx, reduced: false, wheelTimer: null as number | null, dragPointerId: null as number | null, wake: () => {} });
  const physRef = useRef({
    slideW: 268 + SLIDE_GAP, pos: initialIdx * (268 + SLIDE_GAP), vel: 0, targetIndex: initialIdx,
    dragging: false, startX: 0, startPos: 0, lastX: 0, lastTs: 0, emaVx: 0,
  });

  useEffect(() => { propsRef.current = { onChange, onInteract, disabled }; }, [onChange, onInteract, disabled]);
  useEffect(() => { stateRef.current.activeIndex = activeIndex; }, [activeIndex]);

  const commitActive = useCallback((idx: number, notify: boolean) => {
    if (idx === stateRef.current.activeIndex) return;
    stateRef.current.activeIndex = idx;
    setActiveIndex(idx);
    if (notify) propsRef.current.onChange?.(idx);
  }, []);

  const paintFrame = useCallback((pos: number, slideW: number) => {
    if (slideW <= 0) return;
    const progress = clamp(pos / slideW, 0, count - 1);
    const d = domRef.current;
    if (d.track) d.track.style.transform = `translate(calc(${(-progress * 100).toFixed(4)}% - ${(progress * SLIDE_GAP).toFixed(2)}px), 0)`;
    for (let i = 0; i < count; i++) {
      const slideEl = d.slides[i];
      if (slideEl) slideEl.style.visibility = Math.abs(progress - i) >= 0.999 ? "hidden" : "visible";
      const dot = d.dotPills[i];
      if (!dot) continue;
      const lin = clamp(1 - Math.abs(progress - i), 0, 1);
      const t = lin * lin * (3 - 2 * lin);
      dot.style.width = `${(DOT_IDLE_W + (DOT_ACTIVE_W - DOT_IDLE_W) * t).toFixed(2)}px`;
      dot.style.backgroundColor = `color-mix(in srgb, var(--ld-dot-active) ${(t * 100).toFixed(1)}%, var(--ld-dot-idle))`;
    }
  }, [count]);

  const goToSlide = useCallback((index: number, instant = false, notify = true) => {
    const clamped = clamp(index, 0, count - 1);
    const p = physRef.current;
    p.targetIndex = clamped;
    commitActive(clamped, notify);
    if (instant || stateRef.current.reduced) { p.pos = clamped * p.slideW; p.vel = 0; paintFrame(p.pos, p.slideW); return; }
    stateRef.current.wake();
  }, [commitActive, count, paintFrame]);

  useLayoutEffect(() => {
    const vp = domRef.current.viewport;
    if (!vp) return;
    const syncWidth = () => {
      const w = vp.getBoundingClientRect().width;
      const p = physRef.current;
      if (w <= 0) { paintFrame(p.pos, p.slideW); return; }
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
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => {
      stateRef.current.reduced = mq.matches;
      if (!mq.matches) return;
      if (stateRef.current.wheelTimer !== null) { window.clearTimeout(stateRef.current.wheelTimer); stateRef.current.wheelTimer = null; }
      const p = physRef.current;
      if (!p.dragging) { p.pos = p.targetIndex * p.slideW; p.vel = 0; paintFrame(p.pos, p.slideW); }
    };
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, [paintFrame]);

  useEffect(() => {
    if (!disabled) return;
    const st = stateRef.current, p = physRef.current;
    const hadWheel = st.wheelTimer !== null;
    if (st.wheelTimer !== null) { window.clearTimeout(st.wheelTimer); st.wheelTimer = null; }
    const wasDragging = p.dragging;
    if (wasDragging) {
      p.dragging = false; p.emaVx = 0;
      if (st.dragPointerId !== null && domRef.current.viewport) { releasePointer(domRef.current.viewport, st.dragPointerId); st.dragPointerId = null; }
      setIsDragging(false);
    }
    if (wasDragging || hadWheel) { p.vel = 0; goToSlide(p.targetIndex, false, false); }
  }, [disabled, goToSlide]);

  useEffect(() => {
    let rafId = 0, lastTs = 0;
    const tick = (now: number) => {
      rafId = 0;
      const dt = lastTs ? Math.min(0.032, (now - lastTs) / 1000) : 0.016;
      lastTs = now;
      const p = physRef.current;
      if (p.dragging) { paintFrame(p.pos, p.slideW); lastTs = 0; return; }
      const targetPos = p.targetIndex * p.slideW;
      if (stateRef.current.reduced) { p.pos = targetPos; p.vel = 0; paintFrame(p.pos, p.slideW); lastTs = 0; return; }

      p.vel += ((targetPos - p.pos) * TRACK_STIFFNESS - p.vel * TRACK_DAMP) * dt;
      p.pos += p.vel * dt;
      const maxPos = (count - 1) * p.slideW;
      if (p.pos < 0) { p.pos = 0; p.vel = 0; } else if (p.pos > maxPos) { p.pos = maxPos; p.vel = 0; }

      const settled = Math.abs(targetPos - p.pos) < 0.08 && Math.abs(p.vel) < 0.4;
      if (settled) { p.pos = targetPos; p.vel = 0; }
      paintFrame(p.pos, p.slideW);
      if (!settled) rafId = requestAnimationFrame(tick); else lastTs = 0;
    };

    const st = stateRef.current;
    st.wake = () => { if (!rafId) { lastTs = performance.now(); rafId = requestAnimationFrame(tick); } };
    return () => {
      st.wake = () => {};
      if (rafId) cancelAnimationFrame(rafId);
      if (st.wheelTimer !== null) { window.clearTimeout(st.wheelTimer); st.wheelTimer = null; }
    };
  }, [count, paintFrame]);

  useEffect(() => {
    const vp = domRef.current.viewport;
    if (!vp || disabled) return;
    const onWheel = (e: WheelEvent) => {
      const dx = Math.abs(e.deltaX) >= Math.abs(e.deltaY) ? e.deltaX : e.shiftKey ? e.deltaY : 0;
      if (Math.abs(dx) < 1) return;
      const p = physRef.current, maxPos = (count - 1) * p.slideW;
      if ((p.pos <= 0 && dx < 0) || (p.pos >= maxPos && dx > 0)) return;
      e.preventDefault(); e.stopPropagation();
      propsRef.current.onInteract?.();
      p.pos = clamp(p.pos + dx * 0.85, 0, maxPos); p.vel = 0;
      paintFrame(p.pos, p.slideW);
      commitActive(clamp(Math.round(p.pos / p.slideW), 0, count - 1), true);

      const st = stateRef.current;
      if (st.wheelTimer !== null) window.clearTimeout(st.wheelTimer);
      st.wheelTimer = window.setTimeout(() => {
        st.wheelTimer = null;
        goToSlide(clamp(Math.round(physRef.current.pos / physRef.current.slideW), 0, count - 1));
      }, 110);
    };
    vp.addEventListener("wheel", onWheel, { passive: false });
    return () => vp.removeEventListener("wheel", onWheel);
  }, [commitActive, count, disabled, goToSlide, paintFrame]);

  useImperativeHandle(ref, () => ({
    goTo: (index, instant = false) => goToSlide(index, instant, false),
    getTargetIndex: () => physRef.current.targetIndex,
    isDragging: () => physRef.current.dragging,
  }), [goToSlide]);

  const finishDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    const p = physRef.current;
    if (!p.dragging) return;
    p.dragging = false; stateRef.current.dragPointerId = null; setIsDragging(false);
    releasePointer(e.currentTarget, e.pointerId);

    const releaseVel = clamp(-p.emaVx, -2600, 2600);
    let nextIdx = clamp(Math.round((p.pos + releaseVel * 0.14) / (p.slideW || 1)), 0, count - 1);
    if (nextIdx === p.targetIndex && Math.abs(releaseVel) > 220) nextIdx = clamp(p.targetIndex + (releaseVel > 0 ? 1 : -1), 0, count - 1);
    p.vel = releaseVel;
    goToSlide(nextIdx);
  };

  return (
    <div className={`flex max-w-full flex-col items-center gap-[14px] select-none [--ld-dot-active:#141414] [--ld-dot-idle:rgba(0,0,0,0.22)] dark:[--ld-dot-active:#FAFAFA] dark:[--ld-dot-idle:#686868] ${className}`}>
      <div
        ref={(el) => { domRef.current.viewport = el; }}
        role="region"
        aria-roledescription="carousel"
        aria-label={ariaLabel}
        data-testid="pagination-carousel"
        tabIndex={disabled ? -1 : 0}
        onPointerDown={(e) => {
          if (disabled || (e.pointerType === "mouse" && e.button !== 0)) return;
          e.stopPropagation(); propsRef.current.onInteract?.();
          try { e.currentTarget.setPointerCapture(e.pointerId); } catch {}
          stateRef.current.dragPointerId = e.pointerId;
          if (stateRef.current.wheelTimer !== null) { window.clearTimeout(stateRef.current.wheelTimer); stateRef.current.wheelTimer = null; }
          const p = physRef.current;
          p.dragging = true; p.startX = e.clientX; p.startPos = p.pos; p.lastX = e.clientX; p.lastTs = performance.now(); p.emaVx = 0; p.vel = 0;
          setIsDragging(true);
        }}
        onPointerMove={(e) => {
          const p = physRef.current;
          if (!p.dragging) return;
          const now = performance.now();
          p.emaVx = p.emaVx * 0.55 + ((e.clientX - p.lastX) / Math.max(0.004, (now - p.lastTs) / 1000)) * 0.45;
          p.lastX = e.clientX; p.lastTs = now;
          const rawPos = p.startPos - (e.clientX - p.startX);
          const clampedPos = clamp(rawPos, 0, (count - 1) * p.slideW);
          if (clampedPos !== rawPos) p.emaVx = 0;
          p.pos = clampedPos;
          paintFrame(p.pos, p.slideW);
          commitActive(clamp(Math.round(p.pos / p.slideW), 0, count - 1), true);
        }}
        onPointerUp={finishDrag}
        onPointerCancel={finishDrag}
        onKeyDown={(e) => {
          if (disabled) return;
          const map: Record<string, number> = { ArrowRight: physRef.current.targetIndex + 1, ArrowLeft: physRef.current.targetIndex - 1, Home: 0, End: count - 1 };
          if (e.key in map) { e.preventDefault(); propsRef.current.onInteract?.(); goToSlide(map[e.key]); }
        }}
        className={`relative aspect-[4/3] w-full overflow-hidden rounded-[20px] bg-[#ECECEC] dark:bg-[#141414] focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-black/35 dark:focus-visible:outline-white/45 ${
          disabled ? "pointer-events-none" : isDragging ? "cursor-grabbing" : "cursor-grab"
        }`}
        style={{ touchAction: "pan-y" }}
      >
        <div ref={(el) => { domRef.current.track = el; }} className="flex h-full w-full gap-[6px]">
          {safeSlides.map((slide, i) => (
            <div
              key={slide.id}
              ref={(el) => { domRef.current.slides[i] = el; }}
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
                <img src={slide.imageUrl} alt={slide.label} draggable={false} decoding="async" loading={Math.abs(i - initialIdx) <= 1 ? "eager" : "lazy"} className="pointer-events-none h-full w-full object-cover select-none" />
              ) : null}
              <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 h-[44%]" style={{ background: "linear-gradient(to top, rgba(0,0,0,0.42) 0%, rgba(0,0,0,0.12) 45%, transparent 100%)" }} />
              <span className="pointer-events-none absolute bottom-[13px] left-[15px] text-[15px] leading-none font-semibold tracking-[-0.02em] text-white">{slide.label}</span>
            </div>
          ))}
        </div>
      </div>

      <div role="tablist" aria-label="Slide pagination" data-testid="progress-pagination-dots" data-active-index={activeIndex} className="inline-flex items-center gap-[3px]">
        {safeSlides.map((slide, i) => {
          const isSelected = i === activeIndex;
          return (
            <button
              key={slide.id}
              ref={(el) => { domRef.current.dotBtns[i] = el; }}
              type="button"
              id={`${baseId}-tab-${slide.id}`}
              role="tab"
              data-testid={`pagination-dot-${i}`}
              aria-selected={isSelected}
              aria-controls={`${baseId}-panel-${slide.id}`}
              aria-label={`Go to ${slide.label} (slide ${i + 1} of ${count})`}
              tabIndex={disabled ? -1 : isSelected ? 0 : -1}
              disabled={disabled}
              onClick={(e) => { if (!disabled) { e.stopPropagation(); propsRef.current.onInteract?.(); goToSlide(i); } }}
              onKeyDown={(e) => {
                if (disabled) return;
                const next = e.key === "ArrowRight" ? (activeIndex + 1) % count : e.key === "ArrowLeft" ? (activeIndex - 1 + count) % count : e.key === "Home" ? 0 : e.key === "End" ? count - 1 : null;
                if (next !== null) { e.preventDefault(); propsRef.current.onInteract?.(); domRef.current.dotBtns[next]?.focus(); goToSlide(next); }
              }}
              className={`inline-flex h-[22px] items-center justify-center rounded-full px-[2.5px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black/35 dark:focus-visible:outline-white/45 ${disabled ? "pointer-events-none" : "cursor-pointer"}`}
            >
              <span ref={(el) => { domRef.current.dotPills[i] = el; }} aria-hidden="true" className="block h-[7px] rounded-full" />
            </button>
          );
        })}
      </div>
    </div>
  );
}
