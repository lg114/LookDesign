"use client";

import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Heart } from "lucide-react";

const RAY_INDICES = [0, 1, 2, 3, 4, 5] as const;
const DEG = Math.PI / 180;
const RING_MS = 340, BURST_MS = 480, FILL_LIKE_MS = 200, FILL_UNLIKE_MS = 150;
const HEART_K = 500, DAMP_LIKE = 2 * Math.sqrt(HEART_K) * 0.5, DAMP_UNLIKE = 2 * Math.sqrt(HEART_K) * 0.82;
const MASK_GRAD = "linear-gradient(to bottom, transparent 0%, black 16%, black 84%, transparent 100%)";

interface BurstInstance { id: number; startTs: number; rotationOffset: number; }
interface BurstDom {
  ring: SVGCircleElement | null;
  rays: (SVGLineElement | null)[];
  mainDots: (SVGCircleElement | null)[];
  subDots: (SVGCircleElement | null)[];
}

const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);
const easeOutExpo = (t: number) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t));
const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);
const easeOutQuad = (t: number) => 1 - (1 - t) * (1 - t);
const isReduced = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const charSlotWidth = (ch: string) => (ch === "." ? 4.5 : ch === "M" ? 12.5 : ch === "K" ? 9.6 : 8.8);
const setAttrs = (el: Element, map: Record<string, string>) => { for (const [k, v] of Object.entries(map)) el.setAttribute(k, v); };

export function formatCompactCount(count: number): string {
  if (count <= 0) return "";
  if (count < 1000) return String(count);
  if (count < 100_000) { const t = Math.floor(count / 100); return t % 10 === 0 ? `${t / 10}K` : `${(t / 10).toFixed(1)}K`; }
  if (count < 1_000_000) return `${Math.floor(count / 1000)}K`;
  if (count < 100_000_000) { const t = Math.floor(count / 100_000); return t % 10 === 0 ? `${t / 10}M` : `${(t / 10).toFixed(1)}M`; }
  return `${Math.floor(count / 1_000_000)}M`;
}

function RollingChar({ char, dir, delayMs }: { char: string; dir: 1 | -1; delayMs: number }) {
  const [slot, setSlot] = useState<{ char: string; prev: string | null; dir: 1 | -1; v: number }>({ char, prev: null, dir, v: 0 });
  if (slot.char !== char) setSlot({ char, prev: slot.char, dir, v: slot.v + 1 });

  const inRef = useRef<HTMLSpanElement | null>(null);
  const outRef = useRef<HTMLSpanElement | null>(null);

  useLayoutEffect(() => {
    if (slot.v === 0 || slot.prev === null || isReduced()) return;
    const ease = "cubic-bezier(0.22, 1, 0.36, 1)";
    const fromY = slot.dir === 1 ? "72%" : "-72%", toY = slot.dir === 1 ? "-72%" : "72%";
    const inA = inRef.current?.animate([{ opacity: 0, transform: `translateY(${fromY}) scale(0.92)`, filter: "blur(1.5px)" }, { opacity: 1, transform: "translateY(0%) scale(1)", filter: "blur(0px)" }], { duration: 220, delay: delayMs, easing: ease, fill: "backwards" });
    const outA = outRef.current?.animate([{ opacity: 1, transform: "translateY(0%) scale(1)", filter: "blur(0px)" }, { opacity: 0, transform: `translateY(${toY}) scale(0.92)`, filter: "blur(1.5px)" }], { duration: 190, delay: delayMs, easing: ease, fill: "forwards" });
    return () => { inA?.cancel(); outA?.cancel(); };
  }, [slot.v, slot.prev, slot.dir, delayMs]);

  return (
    <span className="relative inline-flex h-[20px] shrink-0 items-center justify-center overflow-hidden leading-none" style={{ width: `${charSlotWidth(char)}px`, maskImage: MASK_GRAD, WebkitMaskImage: MASK_GRAD }}>
      {slot.prev !== null ? (
        <span key={`o-${slot.v}`} ref={outRef} aria-hidden="true" className="pointer-events-none absolute inset-0 flex items-center justify-center leading-none motion-reduce:hidden">{slot.prev}</span>
      ) : null}
      <span key={`i-${slot.v}`} ref={inRef} className="flex h-full w-full items-center justify-center leading-none">{slot.char}</span>
    </span>
  );
}

export interface LikeBurstProps {
  liked?: boolean;
  defaultLiked?: boolean;
  count?: number;
  defaultCount?: number;
  onChange?: (nextLiked: boolean, nextCount: number) => void;
  disabled?: boolean;
  className?: string;
}

export function LikeBurst({
  liked: controlledLiked,
  defaultLiked = false,
  count: controlledCount,
  defaultCount = 999,
  onChange,
  disabled = false,
  className = "",
}: LikeBurstProps) {
  const [internalLiked, setInternalLiked] = useState(defaultLiked);
  const [internalCount, setInternalCount] = useState(defaultCount);
  const [bursts, setBursts] = useState<BurstInstance[]>([]);
  const [isHovered, setIsHovered] = useState(false);
  const [isPressed, setIsPressed] = useState(false);

  const liked = controlledLiked !== undefined ? controlledLiked : internalLiked;
  const count = controlledCount !== undefined ? controlledCount : internalCount;
  const initFill = liked ? 75 : 0;

  const [rollState, setRollState] = useState<{ count: number; dir: 1 | -1 }>({ count, dir: 1 });
  if (rollState.count !== count) setRollState({ count, dir: count >= rollState.count ? 1 : -1 });

  const dom = useRef({
    heart: null as HTMLSpanElement | null,
    fill: null as HTMLSpanElement | null,
    counter: null as HTMLSpanElement | null,
    burstMap: new Map<number, BurstDom>(),
  });

  const rt = useRef({
    prevLiked: liked, prevCount: count, nextBurstId: 1, bursts: [] as BurstInstance[], wakeHeart: () => {},
    scale: 1, vel: 0, damp: DAMP_LIKE, fillPct: initFill, fillFrom: initFill, fillTo: initFill, fillStartTs: 0, fillDur: FILL_LIKE_MS,
  });

  const applyHeart = useCallback((scale: number, fillPct: number) => {
    if (dom.current.heart) dom.current.heart.style.transform = `scale(${scale.toFixed(4)})`;
    if (dom.current.fill) dom.current.fill.style.clipPath = `circle(${Math.max(0, fillPct).toFixed(2)}% at 50% 48%)`;
  }, []);

  useLayoutEffect(() => { applyHeart(rt.current.scale, rt.current.fillPct); }, [applyHeart]);
  useEffect(() => { rt.current.bursts = bursts; }, [bursts]);
  useEffect(() => { if (disabled) { setIsHovered(false); setIsPressed(false); } }, [disabled]);

  useEffect(() => {
    if (!isPressed) return;
    const clear = () => setIsPressed(false);
    window.addEventListener("pointerup", clear);
    window.addEventListener("pointercancel", clear);
    window.addEventListener("blur", clear);
    return () => { window.removeEventListener("pointerup", clear); window.removeEventListener("pointercancel", clear); window.removeEventListener("blur", clear); };
  }, [isPressed]);

  useEffect(() => {
    let rafId = 0, lastTs = 0;
    const tick = (now: number) => {
      rafId = 0;
      const dt = lastTs ? Math.min(0.032, (now - lastTs) / 1000) : 0.016;
      lastTs = now;
      const p = rt.current;
      if (isReduced()) { p.scale = 1; p.vel = 0; p.fillPct = p.fillTo; applyHeart(1, p.fillPct); lastTs = 0; return; }

      p.vel += ((1 - p.scale) * HEART_K - p.vel * p.damp) * dt;
      p.scale += p.vel * dt;
      const fillT = p.fillDur > 0 ? clamp((now - p.fillStartTs) / p.fillDur, 0, 1) : 1;
      p.fillPct = p.fillFrom + (p.fillTo - p.fillFrom) * (p.fillTo > p.fillFrom ? easeOutExpo(fillT) : easeOutCubic(fillT));

      const scaleDone = Math.abs(1 - p.scale) < 0.0015 && Math.abs(p.vel) < 0.015;
      if (scaleDone) { p.scale = 1; p.vel = 0; }
      if (fillT >= 1) p.fillPct = p.fillTo;
      applyHeart(p.scale, p.fillPct);
      if (!scaleDone || fillT < 1) rafId = requestAnimationFrame(tick);
      else lastTs = 0;
    };
    const r = rt.current;
    r.wakeHeart = () => { if (!rafId) { lastTs = performance.now(); rafId = requestAnimationFrame(tick); } };
    return () => { r.wakeHeart = () => {}; if (rafId) cancelAnimationFrame(rafId); };
  }, [applyHeart]);

  useEffect(() => {
    const p = rt.current;
    if (p.prevLiked === liked && p.prevCount === count) return;
    const prevFmt = formatCompactCount(p.prevCount), nextFmt = formatCompactCount(count);
    const dir: 1 | -1 = count >= p.prevCount ? 1 : -1;
    const likedChanged = p.prevLiked !== liked, countChanged = p.prevCount !== count;
    p.prevLiked = liked; p.prevCount = count;

    const now = performance.now();
    if (isReduced()) { p.scale = 1; p.vel = 0; p.fillPct = p.fillFrom = p.fillTo = liked ? 75 : 0; applyHeart(1, p.fillPct); setBursts([]); return; }
    if (prevFmt === nextFmt && nextFmt.length > 0 && countChanged) {
      dom.current.counter?.animate([{ transform: "translateY(0px)" }, { transform: `translateY(${dir > 0 ? -2.2 : 2.2}px)`, offset: 0.35 }, { transform: "translateY(0px)" }], { duration: 240, easing: "cubic-bezier(0.22, 1, 0.36, 1)" });
    }
    if (likedChanged) {
      p.fillFrom = p.fillPct; p.fillTo = liked ? 75 : 0; p.fillStartTs = now; p.fillDur = liked ? FILL_LIKE_MS : FILL_UNLIKE_MS;
      if (liked) {
        p.scale = 0.74; p.vel = 14.2; p.damp = DAMP_LIKE;
        const id = p.nextBurstId++;
        setBursts((list) => [...list.slice(-3), { id, startTs: now, rotationOffset: ((id * 37) % 36) - 18 }]);
      } else { p.scale = 0.88; p.vel = 2.0; p.damp = DAMP_UNLIKE; }
      p.wakeHeart();
    }
  }, [liked, count, applyHeart]);

  useEffect(() => {
    const alive = new Set(bursts.map((b) => b.id));
    for (const id of dom.current.burstMap.keys()) if (!alive.has(id)) dom.current.burstMap.delete(id);
    if (!bursts.length) return;

    let rafId = 0;
    const tick = (now: number) => {
      let hasExpired = false;
      for (const b of rt.current.bursts) {
        const elapsed = now - b.startTs;
        if (elapsed >= BURST_MS) { hasExpired = true; continue; }
        const bd = dom.current.burstMap.get(b.id);
        if (!bd) continue;

        if (bd.ring) {
          const rT = clamp(elapsed / RING_MS, 0, 1);
          setAttrs(bd.ring, rT >= 1 ? { opacity: "0", "stroke-width": "0" } : {
            r: (9 + 17 * easeOutCubic(rT)).toFixed(2),
            "stroke-width": Math.max(0, 2.2 * (1 - easeOutQuad(rT))).toFixed(2),
            opacity: Math.max(0, rT < 0.4 ? 0.78 : 0.78 * (1 - (rT - 0.4) / 0.6)).toFixed(3),
          });
        }

        const bt = clamp(elapsed / BURST_MS, 0, 1);
        for (let i = 0; i < 6; i++) {
          const even = i % 2 === 0, baseDeg = i * 60 + b.rotationOffset, rad = baseDeg * DEG;
          const rayEl = bd.rays[i];
          if (rayEl) {
            const d = even ? 0.02 : 0.05, lt = clamp((bt - d) / (0.72 - d), 0, 1);
            if (lt <= 0 || lt >= 1) rayEl.setAttribute("opacity", "0");
            else {
              const span = (even ? 34 : 30) - 13, rH = 13 + span * easeOutExpo(lt), rT = 13 + span * easeOutCubic(Math.max(0, (lt - 0.18) / 0.82));
              setAttrs(rayEl, {
                x1: (58 + Math.cos(rad) * rT).toFixed(2), y1: (58 + Math.sin(rad) * rT).toFixed(2),
                x2: (58 + Math.cos(rad) * rH).toFixed(2), y2: (58 + Math.sin(rad) * rH).toFixed(2),
                "stroke-width": Math.max(0.2, (even ? 1.4 : 1.15) * (1 - lt * 0.72)).toFixed(2),
                opacity: Math.max(0, lt < 0.68 ? 0.92 : 0.92 * (1 - (lt - 0.68) / 0.32)).toFixed(3),
              });
            }
          }

          const dotDeg = baseDeg + 30 + (even ? 3 : -3) * bt;
          const paintDot = (el: SVGCircleElement | null, delay: number, endT: number, deg: number, r0: number, span: number, rMax: number, opPeak: number, fadeAt: number) => {
            if (!el) return;
            const t = clamp((bt - delay) / (endT - delay), 0, 1);
            if (t <= 0 || t >= 1) { setAttrs(el, { opacity: "0", r: "0" }); return; }
            const dist = r0 + span * easeOutCubic(t), a = deg * DEG;
            setAttrs(el, {
              cx: (58 + Math.cos(a) * dist).toFixed(2), cy: (58 + Math.sin(a) * dist).toFixed(2),
              r: Math.max(0, rMax * (1 - easeOutQuad(t))).toFixed(2),
              opacity: Math.max(0, t < fadeAt ? opPeak : opPeak * (1 - (t - fadeAt) / (1 - fadeAt))).toFixed(3),
            });
          };
          paintDot(bd.mainDots[i], even ? 0.05 : 0.08, 0.92, dotDeg, 14, even ? 22 : 18, even ? 1.9 : 1.55, 0.92, 0.55);
          paintDot(bd.subDots[i], even ? 0.1 : 0.13, 1, dotDeg + (even ? -8 : 8), 13, even ? 16 : 13, 1.1, 0.72, 0.5);
        }
      }
      if (hasExpired) { const cutoff = now - BURST_MS; setBursts((prev) => prev.filter((b) => b.startTs > cutoff)); return; }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [bursts]);

  const setBurstDom = (id: number, assign: (e: BurstDom) => void, mounting: boolean) => {
    let entry = dom.current.burstMap.get(id);
    if (!entry) { if (!mounting) return; entry = { ring: null, rays: [], mainDots: [], subDots: [] }; dom.current.burstMap.set(id, entry); }
    assign(entry);
  };

  const hoverActive = !disabled && isHovered, pressActive = !disabled && isPressed;
  const chars = formatCompactCount(count).split("").filter(Boolean);
  const countWidth = chars.reduce((s, ch) => s + charSlotWidth(ch), 0);
  const exactLabel = `${count.toLocaleString("en-US")} ${count === 1 ? "like" : "likes"}`;

  return (
    <button
      type="button" data-testid="like-burst-button" disabled={disabled} aria-pressed={liked}
      aria-label={`${liked ? "Unlike" : "Like"}, ${exactLabel}`} title={exactLabel}
      onPointerEnter={(e) => { if (!disabled && e.pointerType !== "touch") setIsHovered(true); }}
      onPointerLeave={(e) => { setIsPressed(false); if (e.pointerType !== "touch") setIsHovered(false); }}
      onPointerDown={(e) => { if (!disabled && (e.pointerType !== "mouse" || e.button === 0)) { e.stopPropagation(); setIsPressed(true); } }}
      onPointerUp={() => setIsPressed(false)} onPointerCancel={() => setIsPressed(false)} onBlur={() => setIsPressed(false)}
      onClick={(e) => {
        if (disabled) return;
        e.stopPropagation(); setIsPressed(false);
        const nextLiked = !liked, nextCount = Math.max(0, count + (nextLiked ? 1 : -1));
        if (controlledLiked === undefined) setInternalLiked(nextLiked);
        if (controlledCount === undefined) setInternalCount(nextCount);
        onChange?.(nextLiked, nextCount);
      }}
      className={`relative z-10 inline-flex h-[46px] shrink-0 items-center justify-center rounded-full bg-[#EFEFEF] select-none transition-[background-color,padding,transform] duration-240 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none [--burst-primary:#F43F6B] [--burst-secondary:#FB7185] [--burst-soft:#FDA4AF] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-black/35 dark:bg-[#222222] dark:[--burst-primary:#FB5B7E] dark:[--burst-secondary:#FDA4B8] dark:[--burst-soft:#FFE4EA] dark:focus-visible:outline-white/40 ${
        chars.length > 0 ? "pl-[15px] pr-[17px]" : "px-[12px]"
      } ${disabled ? "pointer-events-none" : "cursor-pointer [@media(hover:hover)]:hover:bg-[#E4E4E4] dark:[@media(hover:hover)]:hover:bg-[#2A2A2A] active:scale-[0.95]"} ${className}`}
    >
      <span className="relative inline-flex h-[22px] w-[22px] shrink-0 items-center justify-center">
        {bursts.length > 0 ? (
          <svg viewBox="0 0 116 116" fill="none" aria-hidden="true" className="pointer-events-none absolute top-1/2 left-1/2 h-[116px] w-[116px] -translate-x-1/2 -translate-y-1/2 overflow-visible">
            {bursts.map((burst) => (
              <g key={burst.id}>
                <circle ref={(el) => setBurstDom(burst.id, (e) => { e.ring = el; }, Boolean(el))} cx="58" cy="58" r="9" stroke="var(--burst-primary)" strokeWidth="2.2" opacity="0" />
                {RAY_INDICES.map((i) => (
                  <React.Fragment key={i}>
                    <line ref={(el) => setBurstDom(burst.id, (e) => { e.rays[i] = el; }, Boolean(el))} x1="58" y1="58" x2="58" y2="58" stroke={i % 2 === 0 ? "var(--burst-primary)" : "var(--burst-secondary)"} strokeLinecap="round" strokeWidth="1.35" opacity="0" />
                    <circle ref={(el) => setBurstDom(burst.id, (e) => { e.mainDots[i] = el; }, Boolean(el))} cx="58" cy="58" r="0" fill={i % 2 === 0 ? "var(--burst-primary)" : "var(--burst-secondary)"} opacity="0" />
                    <circle ref={(el) => setBurstDom(burst.id, (e) => { e.subDots[i] = el; }, Boolean(el))} cx="58" cy="58" r="0" fill="var(--burst-soft)" opacity="0" />
                  </React.Fragment>
                ))}
              </g>
            ))}
          </svg>
        ) : null}

        <span
          aria-hidden="true"
          className={`relative z-10 inline-flex h-[19.5px] w-[19.5px] items-center justify-center transition-colors duration-200 motion-reduce:!transition-none ${liked ? "text-[#F43F6B] dark:text-[#FB5B7E]" : hoverActive ? "text-[#333333] dark:text-[#D4D4D4]" : "text-[#666666] dark:text-[#A3A3A3]"}`}
          style={{ transform: pressActive ? "scale(0.9)" : hoverActive ? (liked ? "scale(1.07)" : "scale(1.07) rotate(-4deg)") : "scale(1)", transition: "transform 220ms cubic-bezier(0.22, 1, 0.36, 1), color 180ms ease" }}
        >
          <span ref={(el) => { dom.current.heart = el; }} className="relative inline-flex h-full w-full items-center justify-center">
            <Heart className="h-full w-full" strokeWidth={1.75} style={{ opacity: liked ? 0 : 1, transition: "opacity 180ms ease" }} />
            <span ref={(el) => { dom.current.fill = el; }} className="pointer-events-none absolute inset-0 inline-flex items-center justify-center [clip-path:circle(0%_at_50%_48%)]">
              <Heart className="h-full w-full text-[#F43F6B] dark:text-[#FB5B7E]" fill="currentColor" strokeWidth={1.5} />
            </span>
          </span>
        </span>
      </span>

      <span
        ref={(el) => { dom.current.counter = el; }} data-testid="like-burst-count" aria-hidden="true"
        className={`inline-flex items-center justify-center overflow-hidden text-[14.5px] font-medium leading-none tracking-[-0.015em] tabular-nums transition-[width,margin,opacity,color] duration-240 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${liked ? "text-[#141414] dark:text-[#FAFAFA]" : hoverActive ? "text-[#333333] dark:text-[#D4D4D4]" : "text-[#666666] dark:text-[#A3A3A3]"}`}
        style={{ width: `${countWidth}px`, marginLeft: chars.length > 0 ? "7px" : "0px", opacity: chars.length > 0 ? 1 : 0 }}
      >
        {chars.map((ch, idx) => <RollingChar key={`slot-${chars.length - 1 - idx}`} char={ch} dir={rollState.dir} delayMs={(chars.length - 1 - idx) * 20} />)}
      </span>
    </button>
  );
}
