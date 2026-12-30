"use client";

import React, { memo, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { clamp, prefersReducedMotion } from "@/lib/motion";

export const OverlayScrollbar = memo(function OverlayScrollbar({
  scrollRef,
  insetY = 6,
}: {
  scrollRef: React.RefObject<HTMLElement | null>;
  insetY?: number;
}) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const thumbRef = useRef<HTMLDivElement | null>(null);
  const hideTimer = useRef<number | null>(null);
  const dragRef = useRef({
    active: false,
    pointerId: -1,
    startY: 0,
    startTop: 0,
    maxTravel: 1,
    maxScroll: 1,
  });
  const hoveringRef = useRef(false);
  const visibleRef = useRef(false);

  const [visible, setVisible] = useState(false);
  const [scrollable, setScrollable] = useState(false);
  const [active, setActive] = useState(false);

  const showBar = useCallback(() => {
    if (!visibleRef.current) {
      visibleRef.current = true;
      setVisible(true);
    }
  }, []);

  const hideBar = useCallback(() => {
    if (visibleRef.current) {
      visibleRef.current = false;
      setVisible(false);
    }
  }, []);

  const scheduleHide = useCallback(
    (ms = 900) => {
      if (hideTimer.current !== null) window.clearTimeout(hideTimer.current);
      hideTimer.current = window.setTimeout(() => {
        hideTimer.current = null;
        if (!hoveringRef.current && !dragRef.current.active) hideBar();
      }, ms);
    },
    [hideBar]
  );

  const updateThumbGeometry = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    const { scrollTop, scrollHeight, clientHeight } = el;
    const maxScroll = scrollHeight - clientHeight;
    const canScroll = maxScroll > 2;
    setScrollable((prev) => (prev === canScroll ? prev : canScroll));
    if (!canScroll) {
      dragRef.current.active = false;
      setActive(false);
      hideBar();
      return;
    }
    const thumb = thumbRef.current;
    if (!thumb) return;
    const trackH = Math.max(0, clientHeight - insetY * 2);
    const thumbH = clamp((clientHeight / scrollHeight) * trackH, 36, trackH);
    const y = (maxScroll > 0 ? scrollTop / maxScroll : 0) * Math.max(0, trackH - thumbH);
    thumb.style.height = `${thumbH.toFixed(2)}px`;
    thumb.style.transform = `translate(0px, ${y.toFixed(2)}px)`;
  }, [scrollRef, insetY, hideBar]);

  // Synchronize thumb height/position the exact frame it mounts after `scrollable` becomes true
  useLayoutEffect(() => {
    if (scrollable) updateThumbGeometry();
  }, [scrollable, updateThumbGeometry]);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    let rafId = 0;
    let resizeTimer: number | null = null;

    const requestSync = () => {
      if (!rafId) {
        rafId = requestAnimationFrame(() => {
          rafId = 0;
          updateThumbGeometry();
        });
      }
    };

    const onResize = () => {
      if (visibleRef.current || dragRef.current.active || hoveringRef.current) {
        requestSync();
        return;
      }
      if (resizeTimer !== null) window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(() => {
        resizeTimer = null;
        requestSync();
      }, 160);
    };

    const onScroll = () => {
      requestSync();
      showBar();
      scheduleHide(900);
    };

    updateThumbGeometry();
    const ro = new ResizeObserver(onResize);
    ro.observe(el);
    if (el.firstElementChild) ro.observe(el.firstElementChild);
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      el.removeEventListener("scroll", onScroll);
      ro.disconnect();
      if (rafId) cancelAnimationFrame(rafId);
      if (resizeTimer !== null) window.clearTimeout(resizeTimer);
      if (hideTimer.current !== null) window.clearTimeout(hideTimer.current);
      hideTimer.current = null;
    };
  }, [scrollRef, updateThumbGeometry, showBar, scheduleHide]);

  if (!scrollable) return null;

  return (
    <div
      ref={trackRef}
      aria-hidden="true"
      onPointerEnter={() => {
        hoveringRef.current = true;
        if (hideTimer.current !== null) {
          window.clearTimeout(hideTimer.current);
          hideTimer.current = null;
        }
        updateThumbGeometry();
        showBar();
      }}
      onPointerLeave={() => {
        hoveringRef.current = false;
        if (!dragRef.current.active) scheduleHide(500);
      }}
      onPointerDown={(e) => {
        const el = scrollRef.current;
        const track = trackRef.current;
        const thumb = thumbRef.current;
        if (!el || !track || !thumb || e.target === thumb) return;
        const tr = track.getBoundingClientRect();
        const th = thumb.offsetHeight;
        const ratio = clamp((e.clientY - tr.top - th / 2) / Math.max(1, tr.height - th), 0, 1);
        el.scrollTo({
          top: ratio * (el.scrollHeight - el.clientHeight),
          behavior: prefersReducedMotion() ? "auto" : "smooth",
        });
      }}
      className="pointer-events-auto absolute right-0 z-20 flex w-3.5 justify-end pr-[3px] select-none"
      style={{
        top: `${insetY}px`,
        bottom: `${insetY}px`,
        opacity: visible || active ? 1 : 0,
        transition: visible || active ? "opacity 120ms ease-out" : "opacity 280ms ease-in",
      }}
    >
      <div
        ref={thumbRef}
        onPointerDown={(e) => {
          const el = scrollRef.current;
          const track = trackRef.current;
          const thumb = thumbRef.current;
          if (!el || !track || !thumb || e.button !== 0) return;
          e.preventDefault();
          e.stopPropagation();
          try {
            thumb.setPointerCapture(e.pointerId);
          } catch {
            // Ignore synthetic capture failures
          }
          dragRef.current = {
            active: true,
            pointerId: e.pointerId,
            startY: e.clientY,
            startTop: el.scrollTop,
            maxTravel: Math.max(1, track.clientHeight - thumb.offsetHeight),
            maxScroll: Math.max(1, el.scrollHeight - el.clientHeight),
          };
          setActive(true);
          showBar();
        }}
        onPointerMove={(e) => {
          const d = dragRef.current;
          const el = scrollRef.current;
          if (!d.active || e.pointerId !== d.pointerId || !el) return;
          el.scrollTop = d.startTop + ((e.clientY - d.startY) / d.maxTravel) * d.maxScroll;
        }}
        onPointerUp={(e) => {
          const d = dragRef.current;
          if (!d.active || e.pointerId !== d.pointerId) return;
          try {
            if (e.currentTarget.hasPointerCapture(e.pointerId)) {
              e.currentTarget.releasePointerCapture(e.pointerId);
            }
          } catch {
            // Ignore release errors
          }
          d.active = false;
          d.pointerId = -1;
          setActive(false);
          if (!hoveringRef.current) scheduleHide(700);
        }}
        onPointerCancel={(e) => {
          const d = dragRef.current;
          if (!d.active || e.pointerId !== d.pointerId) return;
          d.active = false;
          d.pointerId = -1;
          setActive(false);
          if (!hoveringRef.current) scheduleHide(700);
        }}
        className={`touch-none rounded-full transition-[width,background-color] duration-150 motion-reduce:transition-none ${
          active ? "w-[7px] bg-ink-secondary" : "w-[5px] bg-ink-muted/55 hover:w-[7px] hover:bg-ink-secondary/80"
        }`}
      />
    </div>
  );
});
