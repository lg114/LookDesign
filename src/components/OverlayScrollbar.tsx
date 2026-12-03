"use client";

import React, { useEffect, useRef, useState } from "react";

interface OverlayScrollbarProps {
  /** Ref to the scrollable element whose native scrollbar is hidden */
  scrollRef: React.RefObject<HTMLElement | null>;
  /** Optional extra top/bottom inset inside the scroll viewport */
  insetY?: number;
}

/**
 * Floating darkroom overlay scrollbar:
 * - Lives strictly inside the scroll container (starts below fixed headers, never full-window).
 * - Zero layout width (floats over the right edge without shifting cards).
 * - Completely invisible (opacity: 0) when idle; fades in on scroll or right-edge hover,
 *   and fades out 900ms after scrolling settles.
 * - Supports full pointer drag and track click jumping at 60fps via GPU transform.
 */
export function OverlayScrollbar({
  scrollRef,
  insetY = 6,
}: OverlayScrollbarProps) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const thumbRef = useRef<HTMLDivElement | null>(null);
  const hideTimerRef = useRef<number | null>(null);
  const draggingRef = useRef(false);
  const hoveringRef = useRef(false);
  const dragStartYRef = useRef(0);
  const dragStartScrollTopRef = useRef(0);

  const [visible, setVisible] = useState(false);
  const [scrollable, setScrollable] = useState(false);
  const [active, setActive] = useState(false);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;

    let rafId = 0;

    const scheduleHide = () => {
      if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
      hideTimerRef.current = window.setTimeout(() => {
        if (!hoveringRef.current && !draggingRef.current) {
          setVisible(false);
        }
      }, 900);
    };

    const syncThumb = () => {
      const { scrollTop, scrollHeight, clientHeight } = el;
      const maxScroll = scrollHeight - clientHeight;
      const canScroll = maxScroll > 2;
      setScrollable(canScroll);
      if (!canScroll) {
        setVisible(false);
        return;
      }

      const trackHeight = Math.max(0, clientHeight - insetY * 2);
      const minThumb = 36;
      const thumbHeight = Math.max(
        minThumb,
        Math.min(trackHeight, (clientHeight / scrollHeight) * trackHeight)
      );
      const maxTravel = Math.max(0, trackHeight - thumbHeight);
      const ratio = maxScroll > 0 ? scrollTop / maxScroll : 0;
      const translateY = ratio * maxTravel;

      const thumb = thumbRef.current;
      if (thumb) {
        thumb.style.height = `${thumbHeight}px`;
        thumb.style.transform = `translate3d(0, ${translateY}px, 0)`;
      }
    };

    const onScroll = () => {
      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(syncThumb);
      setVisible(true);
      scheduleHide();
    };

    syncThumb();

    const ro = new ResizeObserver(() => {
      syncThumb();
    });
    ro.observe(el);
    if (el.firstElementChild) {
      ro.observe(el.firstElementChild);
    }

    const mo = new MutationObserver(() => {
      syncThumb();
    });
    mo.observe(el, { childList: true, subtree: true });

    el.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      el.removeEventListener("scroll", onScroll);
      ro.disconnect();
      mo.disconnect();
      if (rafId) cancelAnimationFrame(rafId);
      if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
    };
  }, [scrollRef, insetY]);

  const handleTrackPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = scrollRef.current;
    const track = trackRef.current;
    const thumb = thumbRef.current;
    if (!el || !track || !thumb) return;
    if (e.target === thumb) return;

    const trackRect = track.getBoundingClientRect();
    const clickY = e.clientY - trackRect.top;
    const thumbHeight = thumb.getBoundingClientRect().height;
    const maxTravel = Math.max(1, trackRect.height - thumbHeight);
    const ratio = Math.max(0, Math.min(1, (clickY - thumbHeight / 2) / maxTravel));
    el.scrollTo({
      top: ratio * (el.scrollHeight - el.clientHeight),
      behavior: "smooth",
    });
  };

  const handleThumbPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = scrollRef.current;
    const track = trackRef.current;
    const thumb = thumbRef.current;
    if (!el || !track || !thumb) return;

    e.preventDefault();
    e.stopPropagation();
    draggingRef.current = true;
    setActive(true);
    setVisible(true);
    dragStartYRef.current = e.clientY;
    dragStartScrollTopRef.current = el.scrollTop;

    const trackHeight = track.getBoundingClientRect().height;
    const thumbHeight = thumb.getBoundingClientRect().height;
    const maxTravel = Math.max(1, trackHeight - thumbHeight);
    const maxScroll = Math.max(1, el.scrollHeight - el.clientHeight);

    const onMove = (moveEvent: PointerEvent) => {
      const dy = moveEvent.clientY - dragStartYRef.current;
      el.scrollTop = dragStartScrollTopRef.current + (dy / maxTravel) * maxScroll;
    };

    const endDrag = () => {
      draggingRef.current = false;
      setActive(false);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", endDrag);
      // Touch interruptions (system gestures, pull-to-refresh, incoming calls) fire
      // pointercancel instead of pointerup; mirror the cleanup or the listeners leak.
      window.removeEventListener("pointercancel", endDrag);
      if (!hoveringRef.current) {
        if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
        hideTimerRef.current = window.setTimeout(() => {
          if (!hoveringRef.current && !draggingRef.current) {
            setVisible(false);
          }
        }, 700);
      }
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", endDrag);
    window.addEventListener("pointercancel", endDrag);
  };

  if (!scrollable) return null;

  return (
    <div
      ref={trackRef}
      aria-hidden="true"
      onPointerEnter={() => {
        hoveringRef.current = true;
        if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
        setVisible(true);
      }}
      onPointerLeave={() => {
        hoveringRef.current = false;
        if (!draggingRef.current) {
          if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
          hideTimerRef.current = window.setTimeout(() => {
            if (!hoveringRef.current && !draggingRef.current) {
              setVisible(false);
            }
          }, 500);
        }
      }}
      onPointerDown={handleTrackPointerDown}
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
        onPointerDown={handleThumbPointerDown}
        className={`rounded-full transition-[width,background-color] duration-150 ${
          active
            ? "w-[7px] bg-[var(--ink-secondary)]"
            : "w-[5px] bg-[var(--scrollbar-thumb)] hover:w-[7px] hover:bg-[var(--scrollbar-thumb-hover)]"
        }`}
        style={{ willChange: "transform" }}
      />
    </div>
  );
}
