"use client";

import React, { useCallback, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from "react";

export interface SpotlightTextRevealHandle {
  setNormalizedSpotlight: (pos: { nx: number; ny: number; radius?: number } | null) => void;
  setPointerCoordinate: (clientX: number, clientY: number) => void;
  sweep: () => void;
}

export interface SpotlightTextRevealProps {
  lines?: readonly string[];
  restRadius?: number;
  hoverRadius?: number;
  fontFamily?: string;
  disabled?: boolean;
  style?: React.CSSProperties;
  ref?: React.Ref<SpotlightTextRevealHandle>;
  className?: string;
}

const DEFAULT_LINES = ["Hello", "world."] as const;
const DEFAULT_W = 184, DEFAULT_H = 96, REST_NX = 0.28, REST_NY = 0.34, SWEEP_MS = 860;
const POS_K = 220, POS_DAMP = 2 * Math.sqrt(POS_K) * 0.92;
const RAD_K = 180, RAD_DAMP = 2 * Math.sqrt(RAD_K) * 0.92;

function stepSpring(v: number, vel: number, target: number, k: number, c: number, dt: number): [number, number] {
  const nextVel = vel + ((target - v) * k - vel * c) * dt;
  return [v + nextVel * dt, nextVel];
}

export function SpotlightTextReveal({
  lines = DEFAULT_LINES,
  restRadius = 92,
  hoverRadius = 108,
  fontFamily,
  disabled = false,
  style,
  ref,
  className = "",
}: SpotlightTextRevealProps) {
  const [reducedMotion, setReducedMotion] = useState(false);
  const domRef = useRef({ lockup: null as HTMLButtonElement | null, overlay: null as HTMLSpanElement | null });
  const stRef = useRef({
    size: { w: DEFAULT_W, h: DEFAULT_H },
    pointerPos: null as { x: number; y: number } | null,
    normSpot: null as { nx: number; ny: number; radius?: number } | null,
    sweepStart: null as number | null,
    hiddenAt: null as number | null,
    reduced: false,
    wake: () => {},
    spot: { x: DEFAULT_W * REST_NX, y: DEFAULT_H * REST_NY, r: restRadius, vx: 0, vy: 0, vr: 0, initialized: false },
  });

  const resetSpot = useCallback((radius: number) => {
    const { size, spot } = stRef.current;
    spot.x = size.w * REST_NX; spot.y = size.h * REST_NY; spot.r = radius;
    spot.vx = spot.vy = spot.vr = 0; spot.initialized = true;
  }, []);

  const readSize = useCallback((entry?: ResizeObserverEntry) => {
    const box = entry?.borderBoxSize?.[0], el = domRef.current.lockup;
    const rawW = box ? box.inlineSize : el?.offsetWidth ?? 0;
    const rawH = box ? box.blockSize : el?.offsetHeight ?? 0;
    return { rawW, rawH, w: rawW || DEFAULT_W, h: rawH || DEFAULT_H };
  }, []);

  const paintMask = useCallback((x: number, y: number, r: number, reduced = stRef.current.reduced) => {
    const overlay = domRef.current.overlay;
    if (!overlay) return;
    if (reduced) { overlay.style.maskImage = overlay.style.webkitMaskImage = "none"; overlay.style.opacity = "0.94"; return; }
    const grad = `radial-gradient(circle ${Math.max(0, r).toFixed(1)}px at ${x.toFixed(1)}px ${y.toFixed(1)}px, rgba(0, 0, 0, 1) 0%, rgba(0, 0, 0, 0.92) 34%, rgba(0, 0, 0, 0.32) 66%, rgba(0, 0, 0, 0) 100%)`;
    overlay.style.maskImage = overlay.style.webkitMaskImage = grad;
    overlay.style.opacity = "1";
  }, []);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReducedMotion(mq.matches);
    sync(); mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    if (!disabled) return;
    stRef.current.pointerPos = null; stRef.current.sweepStart = null;
    if (!stRef.current.reduced) stRef.current.wake();
  }, [disabled]);

  useLayoutEffect(() => {
    const { w, h } = readSize();
    stRef.current.size = { w, h };
    if (!stRef.current.spot.initialized) resetSpot(restRadius);
    const sp = stRef.current.spot;
    paintMask(sp.x, sp.y, sp.r, reducedMotion);
  }, [reducedMotion, restRadius, readSize, resetSpot, paintMask]);

  useEffect(() => {
    const el = domRef.current.lockup;
    if (!el) return;
    const syncSize = (entry?: ResizeObserverEntry) => {
      const { rawW, rawH, w, h } = readSize(entry);
      if (entry && (rawW <= 0 || rawH <= 0)) return;
      const prev = stRef.current.size;
      if (Math.abs(w - prev.w) > 0.5 || Math.abs(h - prev.h) > 0.5) {
        stRef.current.size = { w, h };
        if (!stRef.current.reduced) stRef.current.wake();
      }
    };
    syncSize();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver((entries) => syncSize(entries[0]));
    ro.observe(el);
    return () => ro.disconnect();
  }, [readSize]);

  useEffect(() => {
    const st = stRef.current;
    st.reduced = reducedMotion;
    if (!reducedMotion) return;
    st.pointerPos = st.normSpot = st.sweepStart = null;
    resetSpot(restRadius);
    paintMask(0, 0, restRadius, true);
  }, [reducedMotion, restRadius, resetSpot, paintMask]);

  useEffect(() => {
    let rafId = 0, lastTs = 0;
    const st = stRef.current;

    const tick = (now: number) => {
      rafId = 0;
      if (document.hidden) { st.hiddenAt ??= now; lastTs = 0; return; }
      const dt = lastTs ? Math.min(0.032, (now - lastTs) / 1000) : 0.016;
      lastTs = now;
      if (st.reduced) { paintMask(0, 0, restRadius, true); lastTs = 0; return; }

      if (!st.spot.initialized) resetSpot(restRadius);
      const sp = st.spot, { w, h } = st.size;
      let targetX = w * REST_NX, targetY = h * REST_NY, targetR = restRadius, keepRunning = false;

      if (st.sweepStart !== null) {
        const u = Math.min(1, Math.max(0, now - st.sweepStart) / SWEEP_MS);
        if (u >= 1) st.sweepStart = null;
        else {
          const eased = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
          targetX = -w * 0.12 + w * 1.24 * eased;
          targetY = h * (0.26 + 0.48 * eased);
          targetR = (hoverRadius + 6) * (0.85 + 0.15 * Math.sin(u * Math.PI));
          keepRunning = true;
        }
      } else if (st.pointerPos) {
        targetX = st.pointerPos.x; targetY = st.pointerPos.y; targetR = hoverRadius;
      } else if (st.normSpot) {
        targetX = w * st.normSpot.nx; targetY = h * st.normSpot.ny; targetR = st.normSpot.radius ?? hoverRadius;
      }

      [sp.x, sp.vx] = stepSpring(sp.x, sp.vx, targetX, POS_K, POS_DAMP, dt);
      [sp.y, sp.vy] = stepSpring(sp.y, sp.vy, targetY, POS_K, POS_DAMP, dt);
      [sp.r, sp.vr] = stepSpring(sp.r, sp.vr, targetR, RAD_K, RAD_DAMP, dt);

      const settled =
        Math.abs(targetX - sp.x) < 0.25 && Math.abs(targetY - sp.y) < 0.25 && Math.abs(targetR - sp.r) < 0.25 &&
        Math.abs(sp.vx) < 0.8 && Math.abs(sp.vy) < 0.8 && Math.abs(sp.vr) < 0.8;

      if (settled && !keepRunning) { sp.x = targetX; sp.y = targetY; sp.r = targetR; sp.vx = sp.vy = sp.vr = 0; }
      else keepRunning = true;

      paintMask(sp.x, sp.y, sp.r, false);
      if (keepRunning) rafId = requestAnimationFrame(tick); else lastTs = 0;
    };

    st.wake = () => { if (!st.reduced && !document.hidden && !rafId) { lastTs = 0; rafId = requestAnimationFrame(tick); } };

    const onVisibility = () => {
      if (document.hidden) {
        if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
        lastTs = 0; st.hiddenAt ??= performance.now();
      } else {
        if (st.hiddenAt !== null) {
          if (st.sweepStart !== null) st.sweepStart += Math.max(0, performance.now() - st.hiddenAt);
          st.hiddenAt = null;
        }
        if (!st.reduced) st.wake();
      }
    };

    document.addEventListener("visibilitychange", onVisibility);
    if (document.hidden) st.hiddenAt ??= performance.now(); else st.hiddenAt = null;
    if (!st.spot.initialized) resetSpot(restRadius);
    if (reducedMotion) paintMask(0, 0, restRadius, true); else st.wake();

    return () => { document.removeEventListener("visibilitychange", onVisibility); st.wake = () => {}; if (rafId) cancelAnimationFrame(rafId); };
  }, [reducedMotion, restRadius, hoverRadius, paintMask, resetSpot]);

  const setPointerFromClient = useCallback((clientX: number, clientY: number) => {
    const lockup = domRef.current.lockup;
    if (!lockup) return;
    const rect = lockup.getBoundingClientRect();
    const st = stRef.current;
    st.pointerPos = { x: clientX - rect.left, y: clientY - rect.top };
    st.normSpot = st.sweepStart = null;
    st.wake();
  }, []);

  useImperativeHandle(ref, () => ({
    setNormalizedSpotlight: (pos) => { stRef.current.normSpot = pos; if (!stRef.current.reduced) stRef.current.wake(); },
    setPointerCoordinate: setPointerFromClient,
    sweep: () => { if (!stRef.current.reduced) { stRef.current.pointerPos = null; stRef.current.sweepStart = performance.now(); stRef.current.wake(); } },
  }), [setPointerFromClient]);

  return (
    <button
      ref={(el) => { domRef.current.lockup = el; }}
      type="button"
      disabled={disabled}
      aria-label={`${lines.join(" ")} — interactive spotlight text reveal`}
      onPointerMove={(e) => { if (!disabled && e.pointerType !== "touch") setPointerFromClient(e.clientX, e.clientY); }}
      onPointerLeave={(e) => { if (e.pointerType !== "touch") { stRef.current.pointerPos = null; stRef.current.wake(); } }}
      onClick={(e) => { if (!disabled && !stRef.current.reduced) { e.stopPropagation(); stRef.current.pointerPos = null; stRef.current.sweepStart = performance.now(); stRef.current.wake(); } }}
      className={`relative inline-flex flex-col items-start rounded-[12px] px-3 py-2 text-left text-[42px] leading-[1.06] font-semibold tracking-[-0.035em] select-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-black/35 dark:focus-visible:outline-white/40 ${disabled ? "pointer-events-none" : "cursor-pointer"} ${className}`}
      style={{ ...(fontFamily ? { fontFamily } : {}), ...style }}
    >
      <span className="flex flex-col text-[#C8C8C8] dark:text-[#4A4A4A]">
        {lines.map((line, i) => <span key={`${i}-${line}`}>{line}</span>)}
      </span>
      <span
        ref={(el) => { domRef.current.overlay = el; }}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 flex flex-col px-3 py-2 text-[#141414] dark:text-[#FAFAFA]"
        style={{ maskRepeat: "no-repeat", WebkitMaskRepeat: "no-repeat" }}
      >
        {lines.map((line, i) => <span key={`${i}-${line}`}>{line}</span>)}
      </span>
    </button>
  );
}
