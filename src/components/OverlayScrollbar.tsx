"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { clamp, prefersReducedMotion } from "@/lib/motion";

export function OverlayScrollbar({
  scrollRef,
  insetY = 6,
}: {
  scrollRef: React.RefObject<HTMLElement | null>;
  insetY?: number;
}) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const thumbRef = useRef<HTMLDivElement | null>(null);
  const hideTimer = useRef<number | null>(null);
  const dragCleanupRef = useRef<(() => void) | null>(null);
  const dragging = useRef(false);
  const hovering = useRef(false);
  const visibleRef = useRef(false);

  const [visible, setVisible] = useState(false);
  const [scrollable, setScrollable] = useState(false);
  const [active, setActive] = useState(false);

  useEffect(() => {
    visibleRef.current = visible;
  }, [visible]);

  const scheduleHide = useCallback((ms = 900) => {
    if (hideTimer.current) window.clearTimeout(hideTimer.current);
    hideTimer.current = window.setTimeout(() => {
      if (!hovering.current && !dragging.current) setVisible(false);
    }, ms);
  }, []);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    let rafId = 0;
    let resizeDebounceId: number | null = null;

    const syncThumb = () => {
      rafId = 0;
      const { scrollTop, scrollHeight, clientHeight } = el;
      const maxScroll = scrollHeight - clientHeight;
      const canScroll = maxScroll > 2;
      setScrollable((p) => (p === canScroll ? p : canScroll));
      if (!canScroll) {
        dragCleanupRef.current?.();
        setVisible(false);
        return;
      }
      const trackH = Math.max(0, clientHeight - insetY * 2);
      const thumbH = clamp((clientHeight / scrollHeight) * trackH, 36, trackH);
      const y = (maxScroll > 0 ? scrollTop / maxScroll : 0) * Math.max(0, trackH - thumbH);
      if (thumbRef.current) {
        thumbRef.current.style.height = `${thumbH}px`;
        thumbRef.current.style.transform = `translate3d(0, ${y}px, 0)`;
      }
    };

    const requestSync = () => {
      if (!rafId) rafId = requestAnimationFrame(syncThumb);
    };
    const onResize = () => {
      // Skip per-frame scrollHeight layout flushes while the scrollbar is hidden (e.g. during sidebar resize).
      if (visibleRef.current || dragging.current || hovering.current) {
        requestSync();
        return;
      }
      if (resizeDebounceId) window.clearTimeout(resizeDebounceId);
      resizeDebounceId = window.setTimeout(() => {
        resizeDebounceId = null;
        requestSync();
      }, 160);
    };
    const onScroll = () => {
      requestSync();
      setVisible(true);
      scheduleHide(900);
    };

    syncThumb();
    const ro = new ResizeObserver(onResize);
    ro.observe(el);
    if (el.firstElementChild) ro.observe(el.firstElementChild);
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      dragCleanupRef.current?.();
      el.removeEventListener("scroll", onScroll);
      ro.disconnect();
      if (rafId) cancelAnimationFrame(rafId);
      if (resizeDebounceId) window.clearTimeout(resizeDebounceId);
      if (hideTimer.current) window.clearTimeout(hideTimer.current);
    };
  }, [scrollRef, insetY, scheduleHide]);

  if (!scrollable) return null;

  return (
    <div
      ref={trackRef}
      aria-hidden="true"
      onPointerEnter={() => {
        hovering.current = true;
        if (hideTimer.current) window.clearTimeout(hideTimer.current);
        setVisible(true);
      }}
      onPointerLeave={() => {
        hovering.current = false;
        if (!dragging.current) scheduleHide(500);
      }}
      onPointerDown={(e) => {
        const el = scrollRef.current;
        const track = trackRef.current;
        const thumb = thumbRef.current;
        if (!el || !track || !thumb || e.target === thumb) return;
        const tr = track.getBoundingClientRect();
        const th = thumb.getBoundingClientRect().height;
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
          if (!el || !track || !thumb) return;
          e.preventDefault();
          e.stopPropagation();
          dragCleanupRef.current?.();
          dragging.current = true;
          setActive(true);
          setVisible(true);

          const startY = e.clientY;
          const startTop = el.scrollTop;
          const maxTravel = Math.max(1, track.getBoundingClientRect().height - thumb.getBoundingClientRect().height);
          const maxScroll = Math.max(1, el.scrollHeight - el.clientHeight);
          const onMove = (ev: PointerEvent) => {
            el.scrollTop = startTop + ((ev.clientY - startY) / maxTravel) * maxScroll;
          };
          const endDrag = () => {
            dragging.current = false;
            setActive(false);
            window.removeEventListener("pointermove", onMove);
            window.removeEventListener("pointerup", endDrag);
            window.removeEventListener("pointercancel", endDrag);
            dragCleanupRef.current = null;
            if (!hovering.current) scheduleHide(700);
          };
          dragCleanupRef.current = endDrag;
          window.addEventListener("pointermove", onMove);
          window.addEventListener("pointerup", endDrag);
          window.addEventListener("pointercancel", endDrag);
        }}
        className={`rounded-full transition-[width,background-color] duration-150 motion-reduce:transition-none ${
          active ? "w-[7px] bg-ink-secondary" : "w-[5px] bg-ink-muted/55 hover:w-[7px] hover:bg-ink-secondary/80"
        }`}
        style={active ? { willChange: "transform" } : undefined}
      />
    </div>
  );
}
