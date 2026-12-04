"use client";

import React, { useEffect, useRef, useState } from "react";

export function OverlayScrollbar({ scrollRef, insetY = 6 }: { scrollRef: React.RefObject<HTMLElement | null>; insetY?: number }) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const thumbRef = useRef<HTMLDivElement | null>(null);
  const hideTimer = useRef<number | null>(null);
  const dragging = useRef(false);
  const hovering = useRef(false);

  const [visible, setVisible] = useState(false);
  const [scrollable, setScrollable] = useState(false);
  const [active, setActive] = useState(false);

  const scheduleHide = (ms = 900) => {
    if (hideTimer.current) window.clearTimeout(hideTimer.current);
    hideTimer.current = window.setTimeout(() => {
      if (!hovering.current && !dragging.current) setVisible(false);
    }, ms);
  };

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    let rafId = 0;

    const syncThumb = () => {
      rafId = 0;
      const { scrollTop, scrollHeight, clientHeight } = el;
      const maxScroll = scrollHeight - clientHeight;
      const canScroll = maxScroll > 2;
      setScrollable((p) => (p === canScroll ? p : canScroll));
      if (!canScroll) { setVisible(false); return; }

      const trackH = Math.max(0, clientHeight - insetY * 2);
      const thumbH = Math.max(36, Math.min(trackH, (clientHeight / scrollHeight) * trackH));
      const y = (maxScroll > 0 ? scrollTop / maxScroll : 0) * Math.max(0, trackH - thumbH);
      if (thumbRef.current) {
        thumbRef.current.style.height = `${thumbH}px`;
        thumbRef.current.style.transform = `translate3d(0, ${y}px, 0)`;
      }
    };

    const requestSync = () => { if (!rafId) rafId = requestAnimationFrame(syncThumb); };
    const onScroll = () => { requestSync(); setVisible(true); scheduleHide(900); };

    syncThumb();
    const ro = new ResizeObserver(requestSync);
    ro.observe(el);
    if (el.firstElementChild) ro.observe(el.firstElementChild);
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      el.removeEventListener("scroll", onScroll);
      ro.disconnect();
      if (rafId) cancelAnimationFrame(rafId);
      if (hideTimer.current) window.clearTimeout(hideTimer.current);
    };
  }, [scrollRef, insetY]);

  if (!scrollable) return null;

  return (
    <div
      ref={trackRef}
      aria-hidden="true"
      onPointerEnter={() => { hovering.current = true; if (hideTimer.current) window.clearTimeout(hideTimer.current); setVisible(true); }}
      onPointerLeave={() => { hovering.current = false; if (!dragging.current) scheduleHide(500); }}
      onPointerDown={(e) => {
        const el = scrollRef.current, track = trackRef.current, thumb = thumbRef.current;
        if (!el || !track || !thumb || e.target === thumb) return;
        const tr = track.getBoundingClientRect(), th = thumb.getBoundingClientRect().height;
        const ratio = Math.max(0, Math.min(1, (e.clientY - tr.top - th / 2) / Math.max(1, tr.height - th)));
        const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        el.scrollTo({ top: ratio * (el.scrollHeight - el.clientHeight), behavior: reduced ? "auto" : "smooth" });
      }}
      className="pointer-events-auto absolute right-0 z-20 flex w-3.5 justify-end pr-[3px] select-none"
      style={{ top: `${insetY}px`, bottom: `${insetY}px`, opacity: visible || active ? 1 : 0, transition: visible || active ? "opacity 120ms ease-out" : "opacity 280ms ease-in" }}
    >
      <div
        ref={thumbRef}
        onPointerDown={(e) => {
          const el = scrollRef.current, track = trackRef.current, thumb = thumbRef.current;
          if (!el || !track || !thumb) return;
          e.preventDefault(); e.stopPropagation();
          dragging.current = true; setActive(true); setVisible(true);
          const startY = e.clientY, startTop = el.scrollTop;
          const maxTravel = Math.max(1, track.getBoundingClientRect().height - thumb.getBoundingClientRect().height);
          const maxScroll = Math.max(1, el.scrollHeight - el.clientHeight);
          const onMove = (ev: PointerEvent) => { el.scrollTop = startTop + ((ev.clientY - startY) / maxTravel) * maxScroll; };
          const endDrag = () => {
            dragging.current = false; setActive(false);
            window.removeEventListener("pointermove", onMove);
            window.removeEventListener("pointerup", endDrag);
            window.removeEventListener("pointercancel", endDrag);
            if (!hovering.current) scheduleHide(700);
          };
          window.addEventListener("pointermove", onMove);
          window.addEventListener("pointerup", endDrag);
          window.addEventListener("pointercancel", endDrag);
        }}
        className={`rounded-full transition-[width,background-color] duration-150 motion-reduce:transition-none ${active ? "w-[7px] bg-[var(--ink-secondary)]" : "w-[5px] bg-[var(--scrollbar-thumb)] hover:w-[7px] hover:bg-[var(--scrollbar-thumb-hover)]"}`}
        style={active ? { willChange: "transform" } : undefined}
      />
    </div>
  );
}
