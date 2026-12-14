import type { SpecimenDocs } from "@/specimens/types";

export const docs: SpecimenDocs = {
  prompt: `Build a standalone borderless pure-neutral Like Burst pill button combining a 2nd-order heart spring pop, a core-outward radial fill clip, a delicate 6-fold monochrome-rose starburst centered directly on the heart icon, and a production-grade compact rolling counter (auto-collapses to a circle at 0, exact rolling digits 1–999, downward-truncated K/M compact formatting <= 5 chars for 1,000+, and subtle micro-nudge confirmation when a +1 click does not cross an abbreviation threshold). Zero extra CSS keyframes required; every token and physics constant below matches the live demo verbatim.

0. Start from what exists
- Inspect my project's stack (framework, CSS setup, existing icon/button primitives, theme tokens, and reduced-motion utilities) and summarize briefly what you found.
- Before editing, ask me one at a time (marking the recommended option): (a) whether to keep the exact borderless pure-neutral dark pill (#222222 surface + #FB5B7E rose heart + #FAFAFA count) or bind to my existing theme tokens, (b) whether liked & count are controlled externally or managed locally, and (c) whether 0 likes should collapse the pill into a circle or display "0". Wait for my go-ahead.

1. Visual & Material Tokens (strictly neutral pill surface, zero tinted background, zero border strokes)
- Pill container: h-[46px] rounded-full bg-[#222222] (desktop non-touch hover bg-[#2A2A2A], active:scale-[0.95], focus-visible 2px outline-white/40 outline-offset-4). Keep the pill background strictly neutral #222222 in BOTH liked and unliked states—never tint the pill surface muddy pink/red.
- Padding & zero-collapse: pl-[15px] pr-[17px] when count > 0, collapsing smoothly to px-[12px] (exact 46×46 circle) when count === 0.
- Icon & text hierarchy: unliked heart & count in #A3A3A3 (hover #D4D4D4); liked heart in crisp #FB5B7E while the count illuminates to pure neutral #FAFAFA (14.5px font-medium leading-none tracking-[-0.015em] tabular-nums).
- Rose-monochrome burst palette (strictly 3 tints): #FB5B7E (primary rose), #FDA4B8 (secondary rose), #FFE4EA (pale blush accent).

2. Heart Spring Pop, Core-Outward Fill & Delicate 6-Fold Starburst
- Anchor a 116×116 pointer-events-none SVG overlay strictly to the center of the 22×22 heart wrapper (never the whole pill) so the ring and sparks radiate cleanly around the heart without overlapping the count text.
- Heart physics (demand-driven rAF):
  - On Like: underdamped spring (stiffness = 500, dampingRatio = 0.50, initial scale = 0.74, vel = +14.2) while expanding CSS clip-path: circle(0% → 75% at 50% 48%) on the filled Heart overlay over 200ms (easeOutExpo) — initialized in useLayoutEffect and driven imperatively via rAF (never via a JSX inline style={{ clipPath }} prop so React re-renders cannot overwrite the fill state) — and fading the base outline opacity cleanly to 0 so the filled heart cleft stays razor-sharp.
  - On Unlike: restrained dip (scale = 0.88, vel = +2.0, dampingRatio = 0.82) while shrinking clip-path from 75% → 0% over 150ms (easeOutCubic) with zero burst particles.
- Overlapping 6-fold starburst (up to 4 concurrent bursts, subtle per-click rotationOffset = ((id * 37) % 36) - 18):
  - Featherlight shockwave ring (0..340ms): r 9 → 26 (easeOutCubic), strokeWidth tapering 2.2px → 0px (1 - easeOutQuad).
  - 6 chasing spark lines (0..480ms, strokeWidth 1.4/1.15 → 0.3px, r 13 → 34/30): leading tip eases via easeOutExpo while tail chases via easeOutCubic after an 18% offset so streaks elongate cleanly then pinch to 0.
  - 6 paired micro-dots at +30° midpoints (primary r 1.9/1.55 → 0, lagging pale blush r 1.1 → 0).

3. Production Large-Count Logic (0 Collapse, Rolling Drum, K/M Truncation & Micro-Nudge)
- formatCompactCount(count):
  - <= 0: "" (collapses counter slot to width 0px & marginLeft 0px)
  - 1..999: exact integer ("42", "999")
  - 1,000..99,999: truncate downward to tenths (Math.floor(n / 100) / 10) omitting ".0" ("1K", "1.2K", "12.4K")—never rounds up prematurely (1,299 stays "1.2K", 1,300 flips to "1.3K").
  - 100,000..999,999: Math.floor(n / 1000) + "K" ("124K", "999K")
  - >= 1,000,000: same downward truncation with "M" ("1M", "1.2M", "120M").
- Rolling character slots: track character transitions with state (no render-phase ref mutations, safe under React 19 StrictMode) and animate changed characters vertically via Web Animations API (translateY ±72%, 220ms cubic-bezier(0.22, 1, 0.36, 1), 20ms right-to-left stagger, fill backwards/forwards) with optical per-character widths (digit 8.8px, "." 4.5px, "K" 9.6px, "M" 12.5px) so pill width eases smoothly across transitions like 999 → 1K.
- Unchanged-threshold micro-nudge: when clicking +1/-1 keeps the same abbreviated string (e.g. 1,248 → 1,249 both "1.2K"), gently nudge the counter wrapper translateY(±2.2px → 0) over 240ms to confirm the click visually; always expose the exact comma-formatted count in aria-label and title.
- Pointer & touch press hygiene: clear pressed state on pointerleave (including touch drag-off), pointerup, pointercancel, blur, and window-level pointerup/pointercancel/blur fallback while pressed so touch or outside releases never leave the heart stuck depressed.
- Under prefers-reduced-motion: reduce, disable burst, spring overshoot, rolling blur, and micro-nudge while updating liked state and count immediately.

4. Check
- Pill remains crisp neutral #222222 in both states with zero borders or shadows; clicking 999 → 1K fires the delicate 6-fold burst centered on the heart while rolling 999 into 1K and smoothly narrowing the pill; pressing and dragging off (mouse or touch) never sticks pressed state; re-rendering mid-fill or while liked never resets clip-path; clicking 1,248 → 1,249 triggers the micro-nudge on "1.2K" with exact count in aria-label/title; count 0 collapses cleanly into a 46×46 circle.`,
  code: `"use client";

import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Heart } from "lucide-react";

const RAY_COUNT = 6;
const RAY_INDICES = [0, 1, 2, 3, 4, 5] as const;

const RING_DURATION_MS = 340;
const BURST_DURATION_MS = 480;
const FILL_LIKE_MS = 200;
const FILL_UNLIKE_MS = 150;

const HEART_STIFFNESS = 500;
const HEART_DAMP_LIKE = 2 * Math.sqrt(HEART_STIFFNESS) * 0.5;
const HEART_DAMP_UNLIKE = 2 * Math.sqrt(HEART_STIFFNESS) * 0.82;

interface BurstInstance {
  id: number;
  startTs: number;
  rotationOffset: number;
}

interface BurstDomRefs {
  ring: SVGCircleElement | null;
  rays: (SVGLineElement | null)[];
  mainDots: (SVGCircleElement | null)[];
  subDots: (SVGCircleElement | null)[];
}

function easeOutExpo(t: number): number {
  return t >= 1 ? 1 : 1 - Math.pow(2, -10 * t);
}

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

function easeOutQuad(t: number): number {
  return 1 - (1 - t) * (1 - t);
}

export function formatCompactCount(count: number): string {
  if (count <= 0) return "";
  if (count < 1000) return String(count);
  if (count < 100_000) {
    const tenths = Math.floor(count / 100);
    return tenths % 10 === 0 ? \`\${tenths / 10}K\` : \`\${(tenths / 10).toFixed(1)}K\`;
  }
  if (count < 1_000_000) {
    return \`\${Math.floor(count / 1000)}K\`;
  }
  if (count < 100_000_000) {
    const tenths = Math.floor(count / 100_000);
    return tenths % 10 === 0 ? \`\${tenths / 10}M\` : \`\${(tenths / 10).toFixed(1)}M\`;
  }
  return \`\${Math.floor(count / 1_000_000)}M\`;
}

function charSlotWidth(ch: string): number {
  if (ch === ".") return 4.5;
  if (ch === "M") return 12.5;
  if (ch === "K") return 9.6;
  return 8.8;
}

function RollingChar({
  char,
  dir,
  delayMs,
}: {
  char: string;
  dir: 1 | -1;
  delayMs: number;
}) {
  const [slot, setSlot] = useState<{
    char: string;
    previous: string | null;
    dir: 1 | -1;
    version: number;
  }>({ char, previous: null, dir, version: 0 });

  if (slot.char !== char) {
    setSlot({ char, previous: slot.char, dir, version: slot.version + 1 });
  }

  const inRef = useRef<HTMLSpanElement | null>(null);
  const outRef = useRef<HTMLSpanElement | null>(null);

  useLayoutEffect(() => {
    if (slot.version === 0 || slot.previous === null) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const ease = "cubic-bezier(0.22, 1, 0.36, 1)";
    const inStart = slot.dir === 1 ? "72%" : "-72%";
    const outEnd = slot.dir === 1 ? "-72%" : "72%";

    const inAnim = inRef.current?.animate(
      [
        { opacity: 0, transform: \`translateY(\${inStart}) scale(0.92)\`, filter: "blur(1.5px)" },
        { opacity: 1, transform: "translateY(0%) scale(1)", filter: "blur(0px)" },
      ],
      { duration: 220, delay: delayMs, easing: ease, fill: "backwards" }
    );
    const outAnim = outRef.current?.animate(
      [
        { opacity: 1, transform: "translateY(0%) scale(1)", filter: "blur(0px)" },
        { opacity: 0, transform: \`translateY(\${outEnd}) scale(0.92)\`, filter: "blur(1.5px)" },
      ],
      { duration: 190, delay: delayMs, easing: ease, fill: "forwards" }
    );
    return () => {
      inAnim?.cancel();
      outAnim?.cancel();
    };
  }, [slot.version, slot.previous, slot.dir, delayMs]);

  return (
    <span
      className="relative inline-flex h-[20px] shrink-0 items-center justify-center overflow-hidden leading-none"
      style={{
        width: \`\${charSlotWidth(char)}px\`,
        maskImage: "linear-gradient(to bottom, transparent 0%, black 16%, black 84%, transparent 100%)",
        WebkitMaskImage: "linear-gradient(to bottom, transparent 0%, black 16%, black 84%, transparent 100%)",
      }}
    >
      {slot.previous !== null ? (
        <span
          key={\`o-\${slot.version}\`}
          ref={outRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 flex items-center justify-center leading-none motion-reduce:hidden"
        >
          {slot.previous}
        </span>
      ) : null}
      <span
        key={\`i-\${slot.version}\`}
        ref={inRef}
        className="flex h-full w-full items-center justify-center leading-none"
      >
        {slot.char}
      </span>
    </span>
  );
}

export interface LikeBurstProps {
  liked?: boolean;
  defaultLiked?: boolean;
  count?: number;
  defaultCount?: number;
  onChange?: (nextLiked: boolean, nextCount: number) => void;
  className?: string;
}

export function LikeBurst({
  liked: controlledLiked,
  defaultLiked = false,
  count: controlledCount,
  defaultCount = 999,
  onChange,
  className = "",
}: LikeBurstProps) {
  const [internalLiked, setInternalLiked] = useState(defaultLiked);
  const [internalCount, setInternalCount] = useState(defaultCount);
  const [bursts, setBursts] = useState<BurstInstance[]>([]);
  const [isHovered, setIsHovered] = useState(false);
  const [isPressed, setIsPressed] = useState(false);

  const liked = controlledLiked !== undefined ? controlledLiked : internalLiked;
  const count = controlledCount !== undefined ? controlledCount : internalCount;
  const initialFillPct = liked ? 75 : 0;

  const [rollState, setRollState] = useState<{ count: number; dir: 1 | -1 }>({
    count,
    dir: 1,
  });
  if (rollState.count !== count) {
    setRollState({ count, dir: count >= rollState.count ? 1 : -1 });
  }
  const rollDir = rollState.dir;

  const prevStateRef = useRef({ liked, count });
  const nextBurstIdRef = useRef(1);
  const burstsRef = useRef<BurstInstance[]>([]);

  const heartWrapRef = useRef<HTMLSpanElement | null>(null);
  const fillWrapRef = useRef<HTMLSpanElement | null>(null);
  const counterWrapRef = useRef<HTMLSpanElement | null>(null);
  const burstDomMapRef = useRef(new Map<number, BurstDomRefs>());

  const wakeHeartRef = useRef<() => void>(() => {});
  const heartPhys = useRef({
    scale: 1,
    vel: 0,
    damp: HEART_DAMP_LIKE,
    fillPct: initialFillPct,
    fillFrom: initialFillPct,
    fillTo: initialFillPct,
    fillStartTs: 0,
    fillDur: FILL_LIKE_MS,
  });

  const isReducedMotion = () =>
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const applyHeartVisuals = useCallback((scale: number, fillPct: number) => {
    if (heartWrapRef.current) {
      heartWrapRef.current.style.transform = \`scale(\${scale.toFixed(4)})\`;
    }
    if (fillWrapRef.current) {
      fillWrapRef.current.style.clipPath = \`circle(\${Math.max(0, fillPct).toFixed(2)}% at 50% 48%)\`;
    }
  }, []);

  useLayoutEffect(() => {
    const p = heartPhys.current;
    applyHeartVisuals(p.scale, p.fillPct);
  }, [applyHeartVisuals]);

  useEffect(() => {
    burstsRef.current = bursts;
  }, [bursts]);

  const clearPress = useCallback(() => {
    setIsPressed(false);
  }, []);

  useEffect(() => {
    if (!isPressed) return;
    window.addEventListener("pointerup", clearPress);
    window.addEventListener("pointercancel", clearPress);
    window.addEventListener("blur", clearPress);
    return () => {
      window.removeEventListener("pointerup", clearPress);
      window.removeEventListener("pointercancel", clearPress);
      window.removeEventListener("blur", clearPress);
    };
  }, [isPressed, clearPress]);

  useEffect(() => {
    let rafId = 0;
    let lastTs = 0;

    const tick = (now: number) => {
      rafId = 0;
      const dt = lastTs ? Math.min(0.032, (now - lastTs) / 1000) : 0.016;
      lastTs = now;
      const p = heartPhys.current;

      if (isReducedMotion()) {
        p.scale = 1;
        p.vel = 0;
        p.fillPct = p.fillTo;
        applyHeartVisuals(1, p.fillPct);
        lastTs = 0;
        return;
      }

      p.vel += ((1 - p.scale) * HEART_STIFFNESS - p.vel * p.damp) * dt;
      p.scale += p.vel * dt;

      const fillT = p.fillDur > 0 ? Math.max(0, Math.min(1, (now - p.fillStartTs) / p.fillDur)) : 1;
      const fillEase = p.fillTo > p.fillFrom ? easeOutExpo(fillT) : easeOutCubic(fillT);
      p.fillPct = p.fillFrom + (p.fillTo - p.fillFrom) * fillEase;

      const scaleDone = Math.abs(1 - p.scale) < 0.0015 && Math.abs(p.vel) < 0.015;
      const fillDone = fillT >= 1;

      if (scaleDone) { p.scale = 1; p.vel = 0; }
      if (fillDone) { p.fillPct = p.fillTo; }

      applyHeartVisuals(p.scale, p.fillPct);

      if (!scaleDone || !fillDone) {
        rafId = requestAnimationFrame(tick);
      } else {
        lastTs = 0;
      }
    };

    wakeHeartRef.current = () => {
      if (!rafId) {
        lastTs = performance.now();
        rafId = requestAnimationFrame(tick);
      }
    };

    return () => {
      wakeHeartRef.current = () => {};
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [applyHeartVisuals]);

  // React to liked/count changes (supports both controlled and uncontrolled usage)
  useEffect(() => {
    const prev = prevStateRef.current;
    if (prev.liked === liked && prev.count === count) return;

    const prevFormatted = formatCompactCount(prev.count);
    const nextFormatted = formatCompactCount(count);
    const dir: 1 | -1 = count >= prev.count ? 1 : -1;
    const likedChanged = prev.liked !== liked;
    prevStateRef.current = { liked, count };

    const p = heartPhys.current;
    const now = performance.now();

    if (isReducedMotion()) {
      p.scale = 1;
      p.vel = 0;
      p.fillPct = p.fillFrom = p.fillTo = liked ? 75 : 0;
      applyHeartVisuals(1, p.fillPct);
      setBursts([]);
      return;
    }

    if (prevFormatted === nextFormatted && nextFormatted.length > 0 && prev.count !== count) {
      counterWrapRef.current?.animate(
        [
          { transform: "translateY(0px)" },
          { transform: \`translateY(\${dir > 0 ? -2.2 : 2.2}px)\`, offset: 0.35 },
          { transform: "translateY(0px)" },
        ],
        { duration: 240, easing: "cubic-bezier(0.22, 1, 0.36, 1)" }
      );
    }

    if (likedChanged) {
      p.fillFrom = p.fillPct;
      p.fillTo = liked ? 75 : 0;
      p.fillStartTs = now;
      p.fillDur = liked ? FILL_LIKE_MS : FILL_UNLIKE_MS;

      if (liked) {
        p.scale = 0.74;
        p.vel = 14.2;
        p.damp = HEART_DAMP_LIKE;
        const id = nextBurstIdRef.current++;
        const rotationOffset = ((id * 37) % 36) - 18;
        setBursts((list) => [...list.slice(-3), { id, startTs: now, rotationOffset }]);
      } else {
        p.scale = 0.88;
        p.vel = 2.0;
        p.damp = HEART_DAMP_UNLIKE;
      }

      wakeHeartRef.current();
    }
  }, [liked, count, applyHeartVisuals]);

  useEffect(() => {
    if (bursts.length === 0) return;

    let rafId = 0;
    const tick = (now: number) => {
      const current = burstsRef.current;
      let hasExpired = false;

      for (const burst of current) {
        const elapsed = now - burst.startTs;
        const dom = burstDomMapRef.current.get(burst.id);
        if (elapsed >= BURST_DURATION_MS) {
          hasExpired = true;
          continue;
        }
        if (!dom) continue;

        if (dom.ring) {
          const rt = Math.max(0, Math.min(1, elapsed / RING_DURATION_MS));
          if (rt >= 1) {
            dom.ring.setAttribute("opacity", "0");
            dom.ring.setAttribute("stroke-width", "0");
          } else {
            const r = 9 + 17 * easeOutCubic(rt);
            const sw = 2.2 * (1 - easeOutQuad(rt));
            const op = rt < 0.4 ? 0.78 : 0.78 * (1 - (rt - 0.4) / 0.6);
            dom.ring.setAttribute("r", r.toFixed(2));
            dom.ring.setAttribute("stroke-width", Math.max(0, sw).toFixed(2));
            dom.ring.setAttribute("opacity", Math.max(0, op).toFixed(3));
          }
        }

        const bt = Math.max(0, Math.min(1, elapsed / BURST_DURATION_MS));
        const cx = 58;
        const cy = 58;

        for (let i = 0; i < RAY_COUNT; i++) {
          const isEven = i % 2 === 0;
          const baseDeg = i * (360 / RAY_COUNT) + burst.rotationOffset;
          const rad = (baseDeg * Math.PI) / 180;
          const cos = Math.cos(rad);
          const sin = Math.sin(rad);

          const rayEl = dom.rays[i];
          if (rayEl) {
            const delay = isEven ? 0.02 : 0.05;
            const localT = Math.max(0, Math.min(1, (bt - delay) / (0.72 - delay)));
            if (localT <= 0 || localT >= 1) {
              rayEl.setAttribute("opacity", "0");
            } else {
              const headEase = easeOutExpo(localT);
              const tailEase = easeOutCubic(Math.max(0, (localT - 0.18) / 0.82));
              const startR = 13;
              const endR = isEven ? 34 : 30;
              const rHead = startR + (endR - startR) * headEase;
              const rTail = startR + (endR - startR) * tailEase;
              const sw = (isEven ? 1.4 : 1.15) * (1 - localT * 0.72);
              const op = localT < 0.68 ? 0.92 : 0.92 * (1 - (localT - 0.68) / 0.32);

              rayEl.setAttribute("x1", (cx + cos * rTail).toFixed(2));
              rayEl.setAttribute("y1", (cy + sin * rTail).toFixed(2));
              rayEl.setAttribute("x2", (cx + cos * rHead).toFixed(2));
              rayEl.setAttribute("y2", (cy + sin * rHead).toFixed(2));
              rayEl.setAttribute("stroke-width", Math.max(0.2, sw).toFixed(2));
              rayEl.setAttribute("opacity", Math.max(0, op).toFixed(3));
            }
          }

          const dotDeg = baseDeg + 30 + (isEven ? 3 : -3) * bt;
          const dotRad = (dotDeg * Math.PI) / 180;
          const dCos = Math.cos(dotRad);
          const dSin = Math.sin(dotRad);

          const mainDot = dom.mainDots[i];
          if (mainDot) {
            const delay = isEven ? 0.05 : 0.08;
            const dtDot = Math.max(0, Math.min(1, (bt - delay) / (0.92 - delay)));
            if (dtDot <= 0 || dtDot >= 1) {
              mainDot.setAttribute("opacity", "0");
              mainDot.setAttribute("r", "0");
            } else {
              const dist = 14 + (isEven ? 22 : 18) * easeOutCubic(dtDot);
              const radius = (isEven ? 1.9 : 1.55) * (1 - easeOutQuad(dtDot));
              const op = dtDot < 0.55 ? 0.92 : 0.92 * (1 - (dtDot - 0.55) / 0.45);
              mainDot.setAttribute("cx", (cx + dCos * dist).toFixed(2));
              mainDot.setAttribute("cy", (cy + dSin * dist).toFixed(2));
              mainDot.setAttribute("r", Math.max(0, radius).toFixed(2));
              mainDot.setAttribute("opacity", Math.max(0, op).toFixed(3));
            }
          }

          const subDot = dom.subDots[i];
          if (subDot) {
            const delay = isEven ? 0.1 : 0.13;
            const dtSub = Math.max(0, Math.min(1, (bt - delay) / (1 - delay)));
            if (dtSub <= 0 || dtSub >= 1) {
              subDot.setAttribute("opacity", "0");
              subDot.setAttribute("r", "0");
            } else {
              const subRad = ((dotDeg + (isEven ? -8 : 8)) * Math.PI) / 180;
              const dist = 13 + (isEven ? 16 : 13) * easeOutCubic(dtSub);
              const radius = 1.1 * (1 - easeOutQuad(dtSub));
              const op = dtSub < 0.5 ? 0.72 : 0.72 * (1 - (dtSub - 0.5) / 0.5);
              subDot.setAttribute("cx", (cx + Math.cos(subRad) * dist).toFixed(2));
              subDot.setAttribute("cy", (cy + Math.sin(subRad) * dist).toFixed(2));
              subDot.setAttribute("r", Math.max(0, radius).toFixed(2));
              subDot.setAttribute("opacity", Math.max(0, op).toFixed(3));
            }
          }
        }
      }

      if (hasExpired) {
        const cutoff = now - BURST_DURATION_MS;
        setBursts((prev) => prev.filter((b) => b.startTs > cutoff));
        return;
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [bursts]);

  const setBurstDom = (id: number, assign: (entry: BurstDomRefs) => void, mounting: boolean) => {
    let entry = burstDomMapRef.current.get(id);
    if (!entry) {
      if (!mounting) return;
      entry = { ring: null, rays: [], mainDots: [], subDots: [] };
      burstDomMapRef.current.set(id, entry);
    }
    assign(entry);
  };

  useEffect(() => {
    const alive = new Set(bursts.map((b) => b.id));
    for (const id of burstDomMapRef.current.keys()) {
      if (!alive.has(id)) burstDomMapRef.current.delete(id);
    }
  }, [bursts]);

  const formattedCount = formatCompactCount(count);
  const chars = formattedCount ? formattedCount.split("") : [];
  const countWidth = chars.reduce((sum, ch) => sum + charSlotWidth(ch), 0);
  const exactCountLabel = \`\${count.toLocaleString("en-US")} \${count === 1 ? "like" : "likes"}\`;

  const handleToggle = () => {
    const nextLiked = !liked;
    const nextCount = Math.max(0, count + (nextLiked ? 1 : -1));
    if (controlledLiked === undefined) setInternalLiked(nextLiked);
    if (controlledCount === undefined) setInternalCount(nextCount);
    onChange?.(nextLiked, nextCount);
  };

  return (
    <button
      type="button"
      aria-pressed={liked}
      aria-label={\`\${liked ? "Unlike" : "Like"}, \${exactCountLabel}\`}
      title={exactCountLabel}
      onPointerEnter={(e) => {
        if (e.pointerType !== "touch") setIsHovered(true);
      }}
      onPointerLeave={(e) => {
        setIsPressed(false);
        if (e.pointerType !== "touch") setIsHovered(false);
      }}
      onPointerDown={(e) => {
        if (e.pointerType === "mouse" && e.button !== 0) return;
        setIsPressed(true);
      }}
      onPointerUp={clearPress}
      onPointerCancel={clearPress}
      onBlur={clearPress}
      onClick={() => {
        setIsPressed(false);
        handleToggle();
      }}
      className={\`relative inline-flex h-[46px] shrink-0 cursor-pointer items-center justify-center rounded-full bg-[#222222] select-none transition-[background-color,padding,transform] duration-240 ease-[cubic-bezier(0.22,1,0.36,1)] [@media(hover:hover)]:hover:bg-[#2A2A2A] active:scale-[0.95] motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white/40 \${
        chars.length > 0 ? "pl-[15px] pr-[17px]" : "px-[12px]"
      } \${className}\`}
    >
      <span className="relative inline-flex h-[22px] w-[22px] shrink-0 items-center justify-center">
        {bursts.length > 0 ? (
          <svg
            viewBox="0 0 116 116"
            fill="none"
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-1/2 h-[116px] w-[116px] -translate-x-1/2 -translate-y-1/2 overflow-visible"
          >
            {bursts.map((burst) => (
              <g key={burst.id}>
                <circle
                  ref={(el) => setBurstDom(burst.id, (e) => { e.ring = el; }, Boolean(el))}
                  cx="58"
                  cy="58"
                  r="9"
                  stroke="#FB5B7E"
                  strokeWidth="2.2"
                  opacity="0"
                />
                {RAY_INDICES.map((i) => (
                  <line
                    key={\`ray-\${i}\`}
                    ref={(el) => setBurstDom(burst.id, (e) => { e.rays[i] = el; }, Boolean(el))}
                    x1="58"
                    y1="58"
                    x2="58"
                    y2="58"
                    stroke={i % 2 === 0 ? "#FB5B7E" : "#FDA4B8"}
                    strokeLinecap="round"
                    strokeWidth="1.35"
                    opacity="0"
                  />
                ))}
                {RAY_INDICES.map((i) => (
                  <React.Fragment key={\`dots-\${i}\`}>
                    <circle
                      ref={(el) => setBurstDom(burst.id, (e) => { e.mainDots[i] = el; }, Boolean(el))}
                      cx="58"
                      cy="58"
                      r="0"
                      fill={i % 2 === 0 ? "#FB5B7E" : "#FDA4B8"}
                      opacity="0"
                    />
                    <circle
                      ref={(el) => setBurstDom(burst.id, (e) => { e.subDots[i] = el; }, Boolean(el))}
                      cx="58"
                      cy="58"
                      r="0"
                      fill="#FFE4EA"
                      opacity="0"
                    />
                  </React.Fragment>
                ))}
              </g>
            ))}
          </svg>
        ) : null}

        <span
          aria-hidden="true"
          className={\`relative z-10 inline-flex h-[19.5px] w-[19.5px] items-center justify-center transition-colors duration-200 motion-reduce:!transition-none \${
            liked ? "text-[#FB5B7E]" : isHovered ? "text-[#D4D4D4]" : "text-[#A3A3A3]"
          }\`}
          style={{
            transform: isPressed
              ? "scale(0.9)"
              : isHovered
                ? liked
                  ? "scale(1.07)"
                  : "scale(1.07) rotate(-4deg)"
                : "scale(1)",
            transition: "transform 220ms cubic-bezier(0.22, 1, 0.36, 1), color 180ms ease",
          }}
        >
          <span ref={heartWrapRef} className="relative inline-flex h-full w-full items-center justify-center will-change-transform">
            <Heart
              className="h-full w-full"
              strokeWidth={1.75}
              style={{ opacity: liked ? 0 : 1, transition: "opacity 180ms ease" }}
            />
            <span
              ref={fillWrapRef}
              className={\`pointer-events-none absolute inset-0 inline-flex items-center justify-center \${
                liked ? "[clip-path:circle(75%_at_50%_48%)]" : "[clip-path:circle(0%_at_50%_48%)]"
              }\`}
            >
              <Heart className="h-full w-full text-[#FB5B7E]" fill="currentColor" strokeWidth={1.5} />
            </span>
          </span>
        </span>
      </span>

      <span
        ref={counterWrapRef}
        aria-hidden="true"
        className={\`inline-flex items-center justify-center overflow-hidden text-[14.5px] font-medium leading-none tracking-[-0.015em] tabular-nums transition-[width,margin,opacity,color] duration-240 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none \${
          liked ? "text-[#FAFAFA]" : isHovered ? "text-[#D4D4D4]" : "text-[#A3A3A3]"
        }\`}
        style={{
          width: \`\${countWidth}px\`,
          marginLeft: chars.length > 0 ? "7px" : "0px",
          opacity: chars.length > 0 ? 1 : 0,
        }}
      >
        {chars.map((ch, idx) => (
          <RollingChar
            key={\`slot-\${chars.length - 1 - idx}\`}
            char={ch}
            dir={rollDir}
            delayMs={(chars.length - 1 - idx) * 20}
          />
        ))}
      </span>
    </button>
  );
}`,
};
