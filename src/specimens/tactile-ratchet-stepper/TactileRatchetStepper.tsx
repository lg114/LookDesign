"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { Check, Minus, Plus, ShoppingBag } from "lucide-react";
import { useAutoDemo } from "@/hooks/usePrefersReducedMotion";
import type { SpecimenComponentProps } from "@/data/specimens";

const MIN_VAL = 0;
const MAX_VAL = 14;
const INITIAL_VAL = 3;

function RollingDigit({
  digit,
  dir,
  durationMs,
  delayMs,
  size = "sm",
}: {
  digit: string;
  dir: 1 | -1;
  durationMs: number;
  delayMs: number;
  size?: "sm" | "lg" | "bento";
}) {
  const prev = useRef({ digit, previous: null as string | null, dir, v: 0 });
  if (prev.current.digit !== digit) prev.current = { digit, previous: prev.current.digit, dir, v: prev.current.v + 1 };
  const s = prev.current;
  const ease = `cubic-bezier(0.22, 1, 0.36, 1) ${delayMs}ms`;
  const slotCls =
    size === "bento"
      ? "tactile-card-digit"
      : size === "lg"
        ? "h-[28px] w-[12px] text-[19px]"
        : "h-[20px] w-[9px] text-[14px]";

  return (
    <span
      className={`relative inline-flex shrink-0 items-center justify-center overflow-hidden font-semibold tracking-[-0.025em] text-[#1D1D1F] tabular-nums ${slotCls}`}
      style={{ maskImage: "linear-gradient(to bottom, transparent 0%, black 18%, black 82%, transparent 100%)", WebkitMaskImage: "linear-gradient(to bottom, transparent 0%, black 18%, black 82%, transparent 100%)" }}
    >
      {s.previous !== null ? (
        <span key={`o-${s.v}`} aria-hidden="true" className="ratchet-digit-anim pointer-events-none absolute inset-0 flex items-center justify-center text-[#1D1D1F] motion-reduce:hidden" style={{ "--ry": s.dir === 1 ? "-72%" : "72%", animation: `ratchet-out ${durationMs}ms ${ease} forwards` } as React.CSSProperties}>{s.previous}</span>
      ) : null}
      <span key={`i-${s.v}`} className="ratchet-digit-anim flex h-full w-full items-center justify-center text-[#1D1D1F]" style={s.v > 0 ? ({ "--ry": s.dir === 1 ? "72%" : "-72%", animation: `ratchet-in ${durationMs}ms ${ease} both` } as React.CSSProperties) : undefined}>{s.digit}</span>
    </span>
  );
}

function CoffeeProductThumb({ className = "" }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={`relative flex shrink-0 items-center justify-center overflow-hidden bg-gradient-to-br from-[#EFE3D3] via-[#DFCBB3] to-[#C8A885] ring-1 ring-black/[0.08] ${className}`}
    >
      <div className="flex h-[70%] w-[54%] flex-col items-center justify-between rounded-[2px] bg-[#2D2018] px-1 py-1 shadow-[0_2px_4px_rgba(0,0,0,0.22)]">
        <span className="h-[14%] w-[65%] rounded-full bg-[#D9A773]/80" />
        <span className="h-[28%] w-[72%] rounded-[1px] bg-[#FAF4EC]" />
        <span className="h-[10%] w-[45%] rounded-full bg-[#FAF4EC]/35" />
      </div>
    </div>
  );
}

export function TactileRatchetStepper({ locale = "en-US", interactive = false, large = false, playing = false, compact = false, params }: SpecimenComponentProps) {
  const { reducedMotion, runAutoDemo, stopAutoDemo } = useAutoDemo(playing, interactive);
  const stiffness = params?.stiffness ?? 300;
  const resistance = params?.resistance ?? 1.0;
  const rate = params?.rate ?? 1.0;

  const [value, setValue] = useState(INITIAL_VAL);
  const [lastDir, setLastDir] = useState<1 | -1>(1);
  const [isDragging, setIsDragging] = useState(false);
  const [pressedSide, setPressedSide] = useState<-1 | 0 | 1>(0);
  const [blockedSide, setBlockedSide] = useState<-1 | 0 | 1>(0);
  const [dragDir, setDragDir] = useState<-1 | 0 | 1>(0);
  const [checkedOut, setCheckedOut] = useState(false);

  const shellElRef = useRef<HTMLDivElement | null>(null);
  const thumbElRef = useRef<HTMLDivElement | null>(null);
  const minusElRef = useRef<HTMLButtonElement | null>(null);
  const plusElRef = useRef<HTMLButtonElement | null>(null);
  const valueRef = useRef(INITIAL_VAL);
  valueRef.current = value;
  const reducedRef = useRef(reducedMotion);
  reducedRef.current = reducedMotion;
  const paramsRef = useRef({ stiffness, resistance, rate });
  paramsRef.current = { stiffness, resistance, rate };
  const holdTimerRef = useRef<number | null>(null);
  const blockedTimerRef = useRef<number | null>(null);
  const wakeRef = useRef<() => void>(() => {});
  const phys = useRef({ dragging: false, startX: 0, rawDx: 0, thumbX: 0, thumbVel: 0, targetThumbX: 0, shellX: 0, shellVel: 0, targetShellX: 0, tickScale: 1, tickVel: 0, shakeTime: -1, shakeDir: 1 as 1 | -1, lastRatchetTs: 0 });

  const syncVisuals = useCallback((pullPx: number, scale = 1, shellTotalX = 0) => {
    const norm = Math.max(-1, Math.min(1, pullPx / 26));
    const rp = Math.max(0, norm);
    const lp = Math.max(0, -norm);
    if (shellElRef.current) shellElRef.current.style.transform = `translate3d(${shellTotalX.toFixed(2)}px, 0, 0)`;
    if (minusElRef.current) { minusElRef.current.style.opacity = (1 - rp * 0.65).toFixed(3); minusElRef.current.style.transform = `translate3d(${(-lp * 1.5).toFixed(2)}px, 0, 0) scale(${(1 - lp * 0.08).toFixed(3)})`; }
    if (plusElRef.current) { plusElRef.current.style.opacity = (1 - lp * 0.65).toFixed(3); plusElRef.current.style.transform = `translate3d(${(rp * 1.5).toFixed(2)}px, 0, 0) scale(${(1 - rp * 0.08).toFixed(3)})`; }
    if (thumbElRef.current) thumbElRef.current.style.transform = `translate3d(${pullPx.toFixed(2)}px, 0, 0) scale(${scale.toFixed(4)})`;
  }, []);

  const stepValue = useCallback((dir: 1 | -1) => {
    const next = valueRef.current + dir;
    if (next < MIN_VAL || next > MAX_VAL) {
      setBlockedSide(dir);
      if (blockedTimerRef.current) window.clearTimeout(blockedTimerRef.current);
      blockedTimerRef.current = window.setTimeout(() => setBlockedSide(0), 320);
      if (!reducedRef.current) {
        phys.current.shakeTime = 0;
        phys.current.shakeDir = dir;
        wakeRef.current();
      }
      return;
    }
    valueRef.current = next;
    setLastDir(dir);
    setValue(next);
    if (!reducedRef.current) {
      phys.current.tickVel += 1.8;
      phys.current.shellVel += dir * 30;
      wakeRef.current();
    }
  }, []);

  const clearHold = useCallback(() => { if (holdTimerRef.current !== null) { window.clearTimeout(holdTimerRef.current); holdTimerRef.current = null; } }, []);
  useEffect(() => () => { clearHold(); if (blockedTimerRef.current) window.clearTimeout(blockedTimerRef.current); }, [clearHold]);

  // Demand-driven spring loop: wakes on input and sleeps (0 rAF/s) cleanly on rest
  useEffect(() => {
    if (!interactive || runAutoDemo) { wakeRef.current = () => {}; return; }
    let rafId = 0;
    let lastTs = 0;

    const tick = (now: number) => {
      rafId = 0;
      const dt = lastTs ? Math.min(0.032, (now - lastTs) / 1000) : 0.016;
      lastTs = now;
      const p = phys.current;
      const { stiffness: k, resistance: res, rate: spd } = paramsRef.current;
      const damp = 2 * Math.sqrt(k) * (0.58 + ((k - 140) / 320) * 0.2);

      if (reducedRef.current) {
        p.thumbX = 0; p.thumbVel = 0; p.shellX = 0; p.shellVel = 0; p.tickScale = 1; p.tickVel = 0; p.shakeTime = -1;
        const absDx = Math.abs(p.rawDx);
        if (p.dragging && absDx > 10) {
          const interval = (320 - Math.pow(Math.min(1, (absDx - 10) / 86), 1.3) * 255) / spd;
          if (now - p.lastRatchetTs >= interval) { p.lastRatchetTs = now; stepValue(p.rawDx > 0 ? 1 : -1); }
        }
        syncVisuals(0, 1, 0);
        if (p.dragging) rafId = requestAnimationFrame(tick);
        else lastTs = 0;
        return;
      }

      if (p.dragging) {
        const absDx = Math.abs(p.rawDx);
        const rubber = (Math.sign(p.rawDx) * 26 * absDx) / (absDx + 29.9 * res);
        p.targetThumbX = rubber;
        p.targetShellX = rubber * 0.16;
        p.thumbX += (p.targetThumbX - p.thumbX) * Math.min(1, dt * 28);
        p.thumbVel = 0;
        if (absDx > 10) {
          const interval = (320 - Math.pow(Math.min(1, (absDx - 10) / 86), 1.3) * 255) / spd;
          if (now - p.lastRatchetTs >= interval) { p.lastRatchetTs = now; stepValue(p.rawDx > 0 ? 1 : -1); }
        }
      } else {
        p.thumbVel += ((p.targetThumbX - p.thumbX) * k - p.thumbVel * damp) * dt;
        p.thumbX += p.thumbVel * dt;
      }

      const sk = k * 0.9;
      p.shellVel += ((p.targetShellX - p.shellX) * sk - p.shellVel * 2 * Math.sqrt(sk) * 0.78) * dt;
      p.shellX += p.shellVel * dt;
      p.tickVel += ((1 - p.tickScale) * (360 + k * 0.6) - p.tickVel * 28) * dt;
      p.tickScale += p.tickVel * dt;

      let shake = 0;
      if (p.shakeTime >= 0) {
        p.shakeTime += dt;
        if (p.shakeTime > 0.34) p.shakeTime = -1;
        else shake = Math.sin(p.shakeTime * 48) * Math.exp(-p.shakeTime * 12) * 4.5 * p.shakeDir;
      }

      const td = !p.dragging && Math.abs(p.thumbX - p.targetThumbX) < 0.02 && Math.abs(p.thumbVel) < 0.1;
      const sd = Math.abs(p.shellX - p.targetShellX) < 0.02 && Math.abs(p.shellVel) < 0.1;
      const kd = Math.abs(p.tickScale - 1) < 0.001 && Math.abs(p.tickVel) < 0.01;
      if (td) { p.thumbX = p.targetThumbX; p.thumbVel = 0; }
      if (sd) { p.shellX = p.targetShellX; p.shellVel = 0; }
      if (kd) { p.tickScale = 1; p.tickVel = 0; }

      syncVisuals(p.thumbX, p.tickScale, p.shellX + shake);
      if (!td || !sd || !kd || p.dragging || p.shakeTime >= 0) rafId = requestAnimationFrame(tick);
      else lastTs = 0;
    };

    wakeRef.current = () => { if (!rafId) { lastTs = performance.now(); rafId = requestAnimationFrame(tick); } };
    wakeRef.current();
    return () => { wakeRef.current = () => {}; if (rafId) cancelAnimationFrame(rafId); };
  }, [interactive, runAutoDemo, stepValue, syncVisuals]);

  useEffect(() => {
    if (!runAutoDemo) {
      if (!interactive) { setValue(INITIAL_VAL); valueRef.current = INITIAL_VAL; setDragDir(0); syncVisuals(0, 1, 0); }
      return;
    }
    let rafId = 0;
    let lastTs = performance.now();
    let elapsed = 0;
    let lastTint: -1 | 0 | 1 = 0;

    const tickDemo = (now: number) => {
      const dt = Math.min(64, now - lastTs);
      lastTs = now;
      const { stiffness: k, resistance: res, rate: spd } = paramsRef.current;
      elapsed += dt * spd;
      const t = (elapsed % 4400) / 4400;
      const maxPull = (interactive ? 19 : 12) / Math.max(0.55, Math.sqrt(res));
      const freq = 1.2 + (k - 140) / 340;
      let pull = 0, val = INITIAL_VAL, dir: 1 | -1 = 1, tint: -1 | 0 | 1 = 0;

      if (t >= 0.1 && t < 0.46) { const u = (t - 0.1) / 0.36; pull = Math.sin(Math.min(1, u * 1.45) * (Math.PI / 2)) * maxPull; val = INITIAL_VAL + Math.min(3, Math.floor(u * 3.5)); tint = 1; }
      else if (t >= 0.46 && t < 0.6) { const u = (t - 0.46) / 0.14; pull = Math.cos(u * Math.PI * freq) * Math.exp(-u * 4.2) * maxPull; val = INITIAL_VAL + 3; }
      else if (t >= 0.6 && t < 0.86) { const u = (t - 0.6) / 0.26; pull = -Math.sin(Math.min(1, u * 1.5) * (Math.PI / 2)) * maxPull * 0.92; val = INITIAL_VAL + 3 - Math.min(3, Math.floor(u * 3.5)); dir = -1; tint = -1; }
      else if (t >= 0.86) { const u = (t - 0.86) / 0.14; pull = -Math.cos(u * Math.PI * freq) * Math.exp(-u * 4.2) * maxPull * 0.92; dir = -1; }

      if (tint !== lastTint) { lastTint = tint; setDragDir(tint); }
      if (val !== valueRef.current) { valueRef.current = val; setLastDir(dir); setValue(val); }
      phys.current.thumbX = pull; phys.current.shellX = pull * 0.16;
      syncVisuals(pull, 1, pull * 0.16);
      rafId = requestAnimationFrame(tickDemo);
    };
    rafId = requestAnimationFrame(tickDemo);
    return () => cancelAnimationFrame(rafId);
  }, [runAutoDemo, interactive, syncVisuals]);

  useEffect(() => {
    if (!interactive) {
      setIsDragging(false); setPressedSide(0); setDragDir(0);
      Object.assign(phys.current, { dragging: false, rawDx: 0, targetThumbX: 0, targetShellX: 0 });
    }
  }, [interactive]);

  const takeControl = useCallback(() => {
    stopAutoDemo();
    setDragDir(0);
    phys.current.targetThumbX = 0;
    phys.current.targetShellX = 0;
  }, [stopAutoDemo]);

  const endDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!phys.current.dragging) return;
    e.stopPropagation();
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
    Object.assign(phys.current, { dragging: false, rawDx: 0, targetThumbX: 0, targetShellX: 0 });
    setIsDragging(false); setDragDir(0); wakeRef.current();
  };

  const isFramedDarkroom = !large && !compact;
  const digitSize: "sm" | "lg" | "bento" = large ? "lg" : isFramedDarkroom ? "bento" : "sm";
  const digitW = digitSize === "lg" ? 12 : 9;

  const digits = String(value).split("");
  const rollMs = Math.round(Math.max(130, Math.min(320, 360 - stiffness * 0.52)));
  const isZh = locale === "zh-CN";
  const unitPrice = isZh ? 128 : 18;
  const shippingFee = isZh ? 15 : 8;
  const freeThreshold = unitPrice * 5;
  const currency = isZh ? "¥" : "$";
  const subtotal = value * unitPrice;
  const shipping = value === 0 || subtotal >= freeThreshold ? 0 : shippingFee;
  const grandTotal = subtotal + shipping;
  const freeUnlocked = value > 0 && subtotal >= freeThreshold;
  const remaining = Math.max(0, freeThreshold - subtotal);
  const shipPct = Math.min(100, (subtotal / freeThreshold) * 100);

  const bagTitle = isZh ? "购物袋" : "Bag";
  const itemName = isZh ? "埃塞古吉烘豆" : "Ethiopia Guji";
  const itemMeta = isZh ? `250g · ${currency}${unitPrice}` : `250g · ${currency}${unitPrice}`;
  const shipHint =
    value === 0
      ? (isZh ? "购物袋为空" : "Bag is empty")
      : freeUnlocked
        ? (isZh ? "已享免运费" : "Free shipping")
        : isZh
          ? `再买 ${currency}${remaining} 免运费`
          : `Add ${currency}${remaining} for free ship`;
  const blockedStr =
    blockedSide === 1
      ? isZh ? `单笔限购 ${MAX_VAL} 件` : `Max ${MAX_VAL} per order`
      : blockedSide === -1
        ? isZh ? "数量不能少于 0" : "Min qty 0"
        : null;
  const checkoutBtnText = checkedOut
    ? isZh ? "已提交订单" : "Order placed"
    : value === 0
      ? isZh ? "请选择数量" : "Empty bag"
      : isZh ? `去结算 · ${currency}${grandTotal}` : `Checkout · ${currency}${grandTotal}`;

  useEffect(() => {
    if (!checkedOut) return;
    const t = window.setTimeout(() => setCheckedOut(false), 1600);
    return () => window.clearTimeout(t);
  }, [checkedOut]);

  const renderSideBtn = (side: -1 | 1) => {
    const Icon = side === -1 ? Minus : Plus;
    const ref = side === -1 ? minusElRef : plusElRef;
    const atLimit = side === -1 ? value <= MIN_VAL : value >= MAX_VAL;
    const color = blockedSide === side ? "text-[#D70015]" : dragDir === side || pressedSide === side ? "text-[#007AFF]" : atLimit ? "text-[#C7C7CC]" : "text-[#1D1D1F]";
    return (
      <button
        key={side}
        ref={ref}
        type="button"
        tabIndex={-1}
        aria-label={side === -1 ? "Decrease" : "Increase"}
        disabled={!interactive}
        onPointerDown={(e) => {
          if (!interactive) return;
          e.stopPropagation(); takeControl(); setPressedSide(side);
          phys.current.targetShellX = side * 2.2; phys.current.targetThumbX = side * 1.4;
          stepValue(side); clearHold();
          let c = 0;
          const nextStep = () => {
            c += 1;
            holdTimerRef.current = window.setTimeout(() => { stepValue(side); nextStep(); }, Math.max(58, 170 - c * 14) / paramsRef.current.rate);
          };
          holdTimerRef.current = window.setTimeout(nextStep, 320);
        }}
        onPointerUp={() => { if (interactive) { clearHold(); setPressedSide(0); phys.current.targetShellX = 0; phys.current.targetThumbX = 0; wakeRef.current(); } }}
        onPointerLeave={() => { if (interactive) { clearHold(); setPressedSide(0); phys.current.targetShellX = 0; phys.current.targetThumbX = 0; wakeRef.current(); } }}
        onPointerCancel={() => { if (interactive) { clearHold(); setPressedSide(0); phys.current.targetShellX = 0; phys.current.targetThumbX = 0; wakeRef.current(); } }}
        className={`relative z-10 inline-flex items-center justify-center rounded-full transition-colors duration-150 ${large ? `h-[40px] w-[42px] cursor-pointer ${pressedSide === side ? "bg-black/[0.06]" : "hover:bg-black/[0.035]"}` : isFramedDarkroom ? "tactile-card-btn pointer-events-none" : "h-6 w-7 pointer-events-none"} ${color}`}
      >
        <Icon className={large ? "h-[16px] w-[16px]" : isFramedDarkroom ? "tactile-card-icon" : "h-3 w-3"} strokeWidth={1.85} aria-hidden="true" />
      </button>
    );
  };

  const stepperShell = (
    <div
      ref={shellElRef}
      tabIndex={interactive ? 0 : undefined}
      role={interactive ? "spinbutton" : undefined}
      aria-label={interactive ? "Tactile number stepper" : undefined}
      aria-valuemin={interactive ? MIN_VAL : undefined}
      aria-valuemax={interactive ? MAX_VAL : undefined}
      aria-valuenow={interactive ? value : undefined}
      onKeyDown={(e) => {
        if (!interactive) return;
        if (e.key === "ArrowRight" || e.key === "ArrowUp") { e.preventDefault(); takeControl(); stepValue(1); }
        else if (e.key === "ArrowLeft" || e.key === "ArrowDown") { e.preventDefault(); takeControl(); stepValue(-1); }
      }}
      onClick={(e) => interactive && e.stopPropagation()}
      onPointerDown={(e) => interactive && e.stopPropagation()}
      className={`relative flex shrink-0 items-center justify-between rounded-full bg-[rgba(120,120,128,0.12)] focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-[#007AFF] ${large ? "h-[46px] w-[166px] p-[3px]" : isFramedDarkroom ? "tactile-card-shell" : compact ? "h-[28px] w-[92px] p-[2px]" : "h-[38px] w-[132px] p-[3px]"}`}
    >
      {renderSideBtn(-1)}
      <div
        ref={thumbElRef}
        data-testid="ratchet-thumb"
        onPointerDown={(e) => { if (!interactive) return; e.stopPropagation(); e.currentTarget.setPointerCapture(e.pointerId); takeControl(); setIsDragging(true); Object.assign(phys.current, { dragging: true, startX: e.clientX, rawDx: 0, lastRatchetTs: performance.now() - 160 }); wakeRef.current(); }}
        onPointerMove={(e) => { if (!interactive || !phys.current.dragging) return; e.stopPropagation(); const dx = e.clientX - phys.current.startX; phys.current.rawDx = dx; setDragDir(Math.abs(dx) > 10 ? (dx > 0 ? 1 : -1) : 0); }}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onDoubleClick={(e) => { if (!interactive) return; e.stopPropagation(); takeControl(); const next = valueRef.current === INITIAL_VAL ? MIN_VAL : INITIAL_VAL; setLastDir(next >= valueRef.current ? 1 : -1); valueRef.current = next; setValue(next); phys.current.tickVel += 1.8; wakeRef.current(); }}
        className={`relative z-20 flex items-center justify-center rounded-full bg-white transition-shadow duration-150 ${large ? `h-[40px] min-w-[58px] px-3.5 ${isDragging ? "cursor-grabbing" : "cursor-grab"}` : isFramedDarkroom ? "tactile-card-thumb" : compact ? "h-[24px] min-w-[30px] px-1.5" : "h-[32px] min-w-[46px] px-2.5"}`}
        style={{ touchAction: "pan-y", boxShadow: isDragging ? "0 6px 16px rgba(0, 0, 0, 0.14), 0 3px 1px rgba(0, 0, 0, 0.04), 0 0 0 0.5px rgba(0, 0, 0, 0.04)" : "0 3px 8px rgba(0, 0, 0, 0.12), 0 3px 1px rgba(0, 0, 0, 0.04), 0 0 0 0.5px rgba(0, 0, 0, 0.04)" }}
      >
        <div
          className="flex items-center justify-center transition-[width] duration-220 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
          style={{ width: digitSize === "bento" ? `calc(${digits.length} * var(--tactile-digit-w, 13px))` : `${digits.length * digitW}px` }}
        >
          {digits.map((ch, idx) => <RollingDigit key={`p-${digits.length - 1 - idx}`} digit={ch} dir={lastDir} durationMs={rollMs} delayMs={(digits.length - 1 - idx) * 24} size={digitSize} />)}
        </div>
      </div>
      {renderSideBtn(1)}
    </div>
  );

  return (
    <div
      onWheel={(e) => { if (!interactive) return; e.stopPropagation(); takeControl(); const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : -e.deltaY; if (Math.abs(d) >= 2) stepValue(d > 0 ? 1 : -1); }}
      className={`relative flex h-full w-full items-center justify-center overflow-hidden select-none ${isFramedDarkroom ? "p-2 sm:p-3" : "p-4 sm:p-6"}`}
      style={{ fontFamily: 'var(--font-sans), "Helvetica Neue", sans-serif' }}
    >
      {isFramedDarkroom ? (
        <div
          className="tactile-card-plaque flex flex-col"
          style={{
            background: "linear-gradient(180deg, #FDFCFA 0%, #F5F1EA 100%)",
            boxShadow: "0 20px 44px rgba(0, 0, 0, 0.55), inset 0 1px 0 rgba(255, 255, 255, 0.94)",
          }}
        >
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="tactile-card-header-title inline-flex items-center gap-1.5 font-semibold tracking-[-0.015em] text-[#1A1613]">
                <ShoppingBag className="h-[0.95em] w-[0.95em] text-[#7A5638]" strokeWidth={2} aria-hidden="true" />
                <span>{bagTitle}</span>
                <span className="font-normal text-[#787067] tabular-nums">({value})</span>
              </span>
              <span className={`tactile-card-header-meta inline-flex items-center gap-1 font-medium tabular-nums transition-colors duration-150 ${freeUnlocked ? "text-[#15803D]" : "text-[#6D655C]"}`}>
                {freeUnlocked ? <Check className="h-[0.95em] w-[0.95em]" strokeWidth={2.3} aria-hidden="true" /> : null}
                <span>{shipHint}</span>
              </span>
            </div>
            <div className="h-[3px] w-full overflow-hidden rounded-full bg-black/[0.07]">
              <div
                className={`h-full rounded-full transition-[width,background-color] duration-250 ease-out motion-reduce:transition-none ${freeUnlocked ? "bg-[#16A34A]" : "bg-[#B87A44]"}`}
                style={{ width: `${shipPct}%` }}
              />
            </div>
          </div>

          <div className="flex items-center justify-between gap-2.5">
            <div className="flex min-w-0 items-center gap-2.5">
              <CoffeeProductThumb className="tactile-card-thumbbox" />
              <div className="min-w-0">
                <div className="tactile-card-header-title truncate font-semibold tracking-[-0.015em] text-[#1A1613]">{itemName}</div>
                <div className="tactile-card-header-meta truncate text-[#70685F] tabular-nums">{itemMeta}</div>
              </div>
            </div>
            {stepperShell}
          </div>

          <div className="flex items-center justify-between gap-2 border-t border-black/[0.07] pt-2">
            <span className={`tactile-card-header-meta font-medium tabular-nums transition-colors duration-150 ${blockedStr ? "text-[#D70015]" : "text-[#5C544C]"}`}>
              {blockedStr ?? (value === 0 ? `${currency}0` : freeUnlocked ? `${currency}${subtotal} · ${isZh ? "免邮" : "Free ship"}` : `${currency}${subtotal} + ${currency}${shipping} ${isZh ? "运费" : "ship"}`)}
            </span>
            <span className={`tactile-card-cta inline-flex shrink-0 items-center justify-center rounded-full font-semibold tabular-nums transition-opacity duration-150 ${value === 0 ? "bg-black/[0.08] text-[#787067]" : "bg-[#1A1512] text-[#FDFCFA]"}`}>
              {checkoutBtnText}
            </span>
          </div>
        </div>
      ) : large ? (
        <div
          onClick={(e) => e.stopPropagation()}
          onPointerDown={(e) => e.stopPropagation()}
          className="w-full max-w-[440px] rounded-[22px] bg-[#FDFCFA] p-5 sm:p-6"
          style={{ boxShadow: "0 24px 64px rgba(0, 0, 0, 0.45), inset 0 1px 0 rgba(255, 255, 255, 0.94)" }}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="inline-flex items-center gap-2 text-[14px] font-semibold tracking-[-0.015em] text-[#1A1613]">
              <ShoppingBag className="h-4 w-4 text-[#7A5638]" strokeWidth={2} aria-hidden="true" />
              <span>{isZh ? "购物袋结算" : "Shopping Bag"}</span>
              <span className="rounded-full bg-[#EFEAE2] px-2 py-0.5 text-[11.5px] font-medium text-[#5A4F45] tabular-nums">
                {value} {isZh ? "件" : value === 1 ? "item" : "items"}
              </span>
            </div>
            <span className={`inline-flex items-center gap-1 text-[12px] font-medium tabular-nums transition-colors duration-150 ${freeUnlocked ? "text-[#15803D]" : "text-[#6D655C]"}`}>
              {freeUnlocked ? <Check className="h-3.5 w-3.5" strokeWidth={2.2} aria-hidden="true" /> : null}
              <span>{shipHint}</span>
            </span>
          </div>

          <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-black/[0.07]">
            <div
              className={`h-full rounded-full transition-[width,background-color] duration-250 ease-out motion-reduce:transition-none ${freeUnlocked ? "bg-[#16A34A]" : "bg-[#B87A44]"}`}
              style={{ width: `${shipPct}%` }}
            />
          </div>

          <div className="mt-4 rounded-[14px] bg-white p-3.5 ring-1 ring-black/[0.06]">
            <div className="flex items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3">
                <CoffeeProductThumb className="h-12 w-12 rounded-[10px]" />
                <div className="min-w-0">
                  <div className="truncate text-[14px] font-semibold tracking-[-0.015em] text-[#1A1613]">
                    {isZh ? "埃塞俄比亚 古吉风味烘豆" : "Ethiopia Guji Reserve"}
                  </div>
                  <div className="mt-0.5 text-[12px] text-[#70685F] tabular-nums">
                    {isZh ? `手冲浅中烘 · 250g · ${currency}${unitPrice}` : `Whole bean · 250g · ${currency}${unitPrice}`}
                  </div>
                </div>
              </div>
              <span className="shrink-0 text-[14.5px] font-semibold text-[#1A1613] tabular-nums">
                {currency}{subtotal}
              </span>
            </div>
            <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 border-t border-black/[0.05] pt-3">
              <span className={`text-[12px] font-medium transition-colors duration-150 ${blockedStr ? "text-[#D70015]" : "text-[#787067]"}`}>
                {blockedStr ?? (isZh ? "点按或左右拖拽调节数量" : "Tap or drag thumb horizontally")}
              </span>
              {stepperShell}
            </div>
          </div>

          <div className="mt-4 space-y-1.5 text-[12.5px] tabular-nums">
            <div className="flex items-center justify-between text-[#6D655C]">
              <span>{isZh ? "商品小计" : "Subtotal"}</span>
              <span className="font-medium text-[#1A1613]">{currency}{subtotal}.00</span>
            </div>
            <div className="flex items-center justify-between text-[#6D655C]">
              <span>{isZh ? "配送运费" : "Shipping"}</span>
              <span className="font-medium">
                {value === 0 ? (
                  <span>{currency}0.00</span>
                ) : freeUnlocked ? (
                  <span className="inline-flex items-center gap-1.5 text-[#15803D]">
                    <span className="text-[#9E968D] line-through">{currency}{shippingFee}.00</span>
                    <span>{isZh ? "免运费" : "Free"}</span>
                  </span>
                ) : (
                  <span className="text-[#1A1613]">{currency}{shippingFee}.00</span>
                )}
              </span>
            </div>
          </div>

          <div className="my-3.5 h-px w-full bg-black/[0.07]" />

          <div className="flex items-center justify-between gap-4">
            <div>
              <div className="text-[11px] font-medium text-[#787067]">{isZh ? "应付总额" : "Estimated total"}</div>
              <div className="text-[19px] font-semibold tracking-[-0.02em] text-[#1A1613] tabular-nums">{currency}{grandTotal}.00</div>
            </div>
            <button
              type="button"
              disabled={!interactive || value === 0}
              onClick={() => { if (interactive && value > 0) setCheckedOut(true); }}
              className={`inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-full px-5 text-[13px] font-semibold transition-[background-color,transform,opacity] duration-150 ease-out enabled:active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-45 ${
                checkedOut
                  ? "bg-[#15803D] text-white"
                  : "bg-[#1A1512] text-[#FDFCFA] hover:bg-[#2B231E]"
              }`}
            >
              {checkedOut ? <Check className="h-3.5 w-3.5" strokeWidth={2.3} aria-hidden="true" /> : null}
              <span>{checkoutBtnText}</span>
            </button>
          </div>
        </div>
      ) : (
        stepperShell
      )}
    </div>
  );
}
