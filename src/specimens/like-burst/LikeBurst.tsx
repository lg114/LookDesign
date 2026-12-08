"use client";

import React, { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { useAutoDemo } from "@/hooks/usePrefersReducedMotion";
import type { SpecimenComponentProps } from "@/data/specimens";

const HEART_PATH =
  "M12 6.2C10.9 4.4 9.1 3.5 7.2 3.5C4.3 3.5 2.2 5.7 2.2 8.8C2.2 13.6 6.8 17 11.15 20.25Q12 20.88 12.85 20.25C17.2 17 21.8 13.6 21.8 8.8C21.8 5.7 19.7 3.5 16.8 3.5C14.9 3.5 13.1 4.4 12 6.2Z";

const INITIAL_COUNT = 999;

// 6-fold hexagonal symmetry keeps the burst crisp, airy, and jewel-like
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

/**
 * Production compact count formatter (always <= 5 chars, truncates downward so
 * counts never round up prematurely before crossing the true threshold).
 */
function formatCompactCount(count: number): string {
  if (count <= 0) return "";
  if (count < 1000) return String(count);
  if (count < 100_000) {
    const tenths = Math.floor(count / 100);
    return tenths % 10 === 0 ? `${tenths / 10}K` : `${(tenths / 10).toFixed(1)}K`;
  }
  if (count < 1_000_000) {
    return `${Math.floor(count / 1000)}K`;
  }
  if (count < 100_000_000) {
    const tenths = Math.floor(count / 100_000);
    return tenths % 10 === 0 ? `${tenths / 10}M` : `${(tenths / 10).toFixed(1)}M`;
  }
  return `${Math.floor(count / 1_000_000)}M`;
}

function charSlotWidth(ch: string): number {
  if (ch === ".") return 4.5;
  if (ch === "M") return 12.5;
  if (ch === "K") return 9.6;
  return 8.8;
}

/** Zero-external-CSS rolling character slot using Web Animations API */
function RollingChar({
  char,
  dir,
  delayMs,
  reducedMotion,
}: {
  char: string;
  dir: 1 | -1;
  delayMs: number;
  reducedMotion: boolean;
}) {
  const prevRef = useRef({ char, previous: null as string | null, dir, v: 0 });
  if (prevRef.current.char !== char) {
    prevRef.current = { char, previous: prevRef.current.char, dir, v: prevRef.current.v + 1 };
  }
  const s = prevRef.current;

  const inRef = useRef<HTMLSpanElement | null>(null);
  const outRef = useRef<HTMLSpanElement | null>(null);

  useLayoutEffect(() => {
    if (s.v === 0 || reducedMotion) return;
    const ease = "cubic-bezier(0.22, 1, 0.36, 1)";
    const inStart = s.dir === 1 ? "72%" : "-72%";
    const outEnd = s.dir === 1 ? "-72%" : "72%";

    const inAnim = inRef.current?.animate(
      [
        { opacity: 0, transform: `translateY(${inStart}) scale(0.92)`, filter: "blur(1.5px)" },
        { opacity: 1, transform: "translateY(0%) scale(1)", filter: "blur(0px)" },
      ],
      { duration: 220, delay: delayMs, easing: ease, fill: "backwards" }
    );

    const outAnim = outRef.current?.animate(
      [
        { opacity: 1, transform: "translateY(0%) scale(1)", filter: "blur(0px)" },
        { opacity: 0, transform: `translateY(${outEnd}) scale(0.92)`, filter: "blur(1.5px)" },
      ],
      { duration: 190, delay: delayMs, easing: ease, fill: "forwards" }
    );

    return () => {
      inAnim?.cancel();
      outAnim?.cancel();
    };
  }, [s.v, s.dir, delayMs, reducedMotion]);

  return (
    <span
      className="relative inline-flex h-[20px] shrink-0 items-center justify-center overflow-hidden leading-none"
      style={{
        width: `${charSlotWidth(char)}px`,
        maskImage: "linear-gradient(to bottom, transparent 0%, black 16%, black 84%, transparent 100%)",
        WebkitMaskImage: "linear-gradient(to bottom, transparent 0%, black 16%, black 84%, transparent 100%)",
      }}
    >
      {s.previous !== null && !reducedMotion ? (
        <span
          key={`o-${s.v}`}
          ref={outRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 flex items-center justify-center leading-none"
        >
          {s.previous}
        </span>
      ) : null}
      <span
        key={`i-${s.v}`}
        ref={inRef}
        className="flex h-full w-full items-center justify-center leading-none"
      >
        {s.char}
      </span>
    </span>
  );
}

export function LikeBurst({
  interactive = false,
  playing = false,
}: SpecimenComponentProps) {
  const { reducedMotion, userTookControl, runAutoDemo, stopAutoDemo } = useAutoDemo(playing, interactive);
  const fillClipId = useId();

  const [liked, setLiked] = useState(false);
  const [count, setCount] = useState(INITIAL_COUNT);
  const [rollDir, setRollDir] = useState<1 | -1>(1);
  const [bursts, setBursts] = useState<BurstInstance[]>([]);
  const [isHovered, setIsHovered] = useState(false);
  const [isPressed, setIsPressed] = useState(false);

  const likedRef = useRef(false);
  likedRef.current = liked;
  const countRef = useRef(INITIAL_COUNT);
  countRef.current = count;
  const reducedRef = useRef(reducedMotion);
  reducedRef.current = reducedMotion;
  const nextBurstIdRef = useRef(1);
  const burstsRef = useRef<BurstInstance[]>([]);
  burstsRef.current = bursts;

  const heartGroupRef = useRef<SVGGElement | null>(null);
  const fillClipCircleRef = useRef<SVGCircleElement | null>(null);
  const counterWrapRef = useRef<HTMLSpanElement | null>(null);
  const burstDomMapRef = useRef(new Map<number, BurstDomRefs>());

  const wakeHeartRef = useRef<() => void>(() => {});
  const heartPhys = useRef({
    scale: 1,
    vel: 0,
    damp: HEART_DAMP_LIKE,
    fillR: 0,
    fillFrom: 0,
    fillTo: 0,
    fillStartTs: 0,
    fillDur: FILL_LIKE_MS,
  });

  const applyHeartVisuals = useCallback((scale: number, fillR: number) => {
    if (heartGroupRef.current) {
      heartGroupRef.current.style.transform = `scale(${scale.toFixed(4)})`;
    }
    if (fillClipCircleRef.current) {
      fillClipCircleRef.current.setAttribute("r", Math.max(0, fillR).toFixed(2));
    }
  }, []);

  // Demand-driven rAF spring loop for heart pop + core-outward fill bloom
  useEffect(() => {
    let rafId = 0;
    let lastTs = 0;

    const tick = (now: number) => {
      rafId = 0;
      const dt = lastTs ? Math.min(0.032, (now - lastTs) / 1000) : 0.016;
      lastTs = now;
      const p = heartPhys.current;

      if (reducedRef.current) {
        p.scale = 1;
        p.vel = 0;
        p.fillR = p.fillTo;
        applyHeartVisuals(1, p.fillR);
        lastTs = 0;
        return;
      }

      p.vel += ((1 - p.scale) * HEART_STIFFNESS - p.vel * p.damp) * dt;
      p.scale += p.vel * dt;

      const fillT = p.fillDur > 0 ? Math.max(0, Math.min(1, (now - p.fillStartTs) / p.fillDur)) : 1;
      const fillEase = p.fillTo > p.fillFrom ? easeOutExpo(fillT) : easeOutCubic(fillT);
      p.fillR = p.fillFrom + (p.fillTo - p.fillFrom) * fillEase;

      const scaleDone = Math.abs(1 - p.scale) < 0.0015 && Math.abs(p.vel) < 0.015;
      const fillDone = fillT >= 1;

      if (scaleDone) { p.scale = 1; p.vel = 0; }
      if (fillDone) { p.fillR = p.fillTo; }

      applyHeartVisuals(p.scale, p.fillR);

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

  // Demand-driven rAF loop for delicate 6-fold burst centered strictly on the heart icon (58, 58)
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

        // 1. Featherlight tapering shockwave ring (r: 9 -> 26, strokeWidth: 2.2 -> 0)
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

        // 2. 6 fine chasing spark streaks + 6 paired micro-dots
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

          // Paired micro-dots at +30° midpoint between rays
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

  const setLikedState = useCallback(
    (next: boolean) => {
      if (next === likedRef.current) return;
      const prevFormatted = formatCompactCount(countRef.current);
      const nextCount = next ? INITIAL_COUNT + 1 : INITIAL_COUNT;
      const nextFormatted = formatCompactCount(nextCount);
      const dir: 1 | -1 = next ? 1 : -1;

      likedRef.current = next;
      countRef.current = nextCount;
      setLiked(next);
      setRollDir(dir);
      setCount(nextCount);

      const p = heartPhys.current;
      const now = performance.now();

      if (reducedRef.current) {
        p.scale = 1;
        p.vel = 0;
        p.fillR = p.fillFrom = p.fillTo = next ? 14.5 : 0;
        applyHeartVisuals(1, p.fillR);
        setBursts([]);
        return;
      }

      // Micro-nudge feedback when an abbreviated count (e.g. 1.2K -> 1.2K) does not cross a threshold
      if (prevFormatted === nextFormatted && nextFormatted.length > 0) {
        counterWrapRef.current?.animate(
          [
            { transform: "translateY(0px)" },
            { transform: `translateY(${dir > 0 ? -2.2 : 2.2}px)`, offset: 0.35 },
            { transform: "translateY(0px)" },
          ],
          { duration: 240, easing: "cubic-bezier(0.22, 1, 0.36, 1)" }
        );
      }

      p.fillFrom = p.fillR;
      p.fillTo = next ? 14.5 : 0;
      p.fillStartTs = now;
      p.fillDur = next ? FILL_LIKE_MS : FILL_UNLIKE_MS;

      if (next) {
        p.scale = 0.74;
        p.vel = 14.2;
        p.damp = HEART_DAMP_LIKE;
        const id = nextBurstIdRef.current++;
        const rotationOffset = ((id * 37) % 36) - 18;
        setBursts((prev) => [...prev.slice(-3), { id, startTs: now, rotationOffset }]);
      } else {
        p.scale = 0.88;
        p.vel = 2.0;
        p.damp = HEART_DAMP_UNLIKE;
      }

      wakeHeartRef.current();
    },
    [applyHeartVisuals]
  );

  // Autonomous gallery showcase when idle (999 <-> 1K)
  useEffect(() => {
    if (!runAutoDemo) {
      if (!userTookControl) setLikedState(false);
      return;
    }

    let timerId: number | null = null;
    let phase = 0;

    const scheduleNext = (delayMs: number) => {
      timerId = window.setTimeout(() => {
        if (!document.hidden) {
          const nextLiked = phase % 2 === 0;
          setLikedState(nextLiked);
          phase += 1;
          scheduleNext(nextLiked ? 1750 : 1150);
        } else {
          scheduleNext(1000);
        }
      }, delayMs);
    };

    scheduleNext(520);

    return () => {
      if (timerId !== null) window.clearTimeout(timerId);
    };
  }, [runAutoDemo, userTookControl, setLikedState]);

  const hoverActive = interactive && isHovered;
  const formattedCount = formatCompactCount(count);
  const chars = formattedCount ? formattedCount.split("") : [];
  const countWidth = chars.reduce((sum, ch) => sum + charSlotWidth(ch), 0);
  const exactCountLabel = `${count.toLocaleString("en-US")} ${count === 1 ? "like" : "likes"}`;

  const getOrCreateBurstDom = (id: number): BurstDomRefs => {
    let entry = burstDomMapRef.current.get(id);
    if (!entry) {
      entry = { ring: null, rays: [], mainDots: [], subDots: [] };
      burstDomMapRef.current.set(id, entry);
    }
    return entry;
  };

  return (
    <div className="relative isolate flex h-full w-full items-center justify-center overflow-hidden select-none">
      {/* Borderless Pure-Neutral Studio Pill (46px height, zero tinted background, zero strokes) */}
      <button
        type="button"
        data-testid="like-burst-button"
        disabled={!interactive}
        aria-pressed={liked}
        aria-label={`${liked ? "Unlike" : "Like"}, ${exactCountLabel}`}
        title={exactCountLabel}
        onPointerEnter={(e) => {
          if (!interactive || e.pointerType === "touch") return;
          setIsHovered(true);
        }}
        onPointerLeave={(e) => {
          if (e.pointerType === "touch") return;
          setIsHovered(false);
          setIsPressed(false);
        }}
        onPointerDown={(e) => {
          if (!interactive) return;
          e.stopPropagation();
          setIsPressed(true);
        }}
        onPointerUp={() => setIsPressed(false)}
        onPointerCancel={() => setIsPressed(false)}
        onClick={(e) => {
          if (!interactive) return;
          e.stopPropagation();
          stopAutoDemo();
          setIsPressed(false);
          setLikedState(!likedRef.current);
        }}
        className={`relative z-10 inline-flex h-[46px] shrink-0 items-center justify-center rounded-full bg-[#222222] transition-[background-color,padding,transform] duration-240 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white/40 ${
          chars.length > 0 ? "pl-[15px] pr-[17px]" : "px-[12px]"
        } ${
          interactive
            ? "cursor-pointer [@media(hover:hover)]:hover:bg-[#2A2A2A] active:scale-[0.95]"
            : "pointer-events-none"
        }`}
      >
        {/* Heart Anchor + Centered 116×116 Precision Burst Overlay */}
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
                    ref={(el) => {
                      const entry = getOrCreateBurstDom(burst.id);
                      entry.ring = el;
                      if (!el) burstDomMapRef.current.delete(burst.id);
                    }}
                    cx="58"
                    cy="58"
                    r="9"
                    stroke="#FB5B7E"
                    strokeWidth="2.2"
                    opacity="0"
                  />
                  {RAY_INDICES.map((i) => (
                    <line
                      key={`ray-${i}`}
                      ref={(el) => {
                        getOrCreateBurstDom(burst.id).rays[i] = el;
                      }}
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
                    <React.Fragment key={`dots-${i}`}>
                      <circle
                        ref={(el) => {
                          getOrCreateBurstDom(burst.id).mainDots[i] = el;
                        }}
                        cx="58"
                        cy="58"
                        r="0"
                        fill={i % 2 === 0 ? "#FB5B7E" : "#FDA4B8"}
                        opacity="0"
                      />
                      <circle
                        ref={(el) => {
                          getOrCreateBurstDom(burst.id).subDots[i] = el;
                        }}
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

          <svg
            viewBox="0 0 24 24"
            fill="none"
            aria-hidden="true"
            className={`relative z-10 h-[19.5px] w-[19.5px] overflow-visible transition-colors duration-200 motion-reduce:!transition-none ${
              liked
                ? "text-[#FB5B7E]"
                : hoverActive
                  ? "text-[#D4D4D4]"
                  : "text-[#A3A3A3]"
            }`}
            style={{
              transform: isPressed
                ? "scale(0.9)"
                : hoverActive
                  ? liked
                    ? "scale(1.07)"
                    : "scale(1.07) rotate(-4deg)"
                  : "scale(1)",
              transition: "transform 220ms cubic-bezier(0.22, 1, 0.36, 1), color 180ms ease",
            }}
          >
            <defs>
              <clipPath id={fillClipId}>
                <circle ref={fillClipCircleRef} cx="12" cy="11.6" r="0" />
              </clipPath>
            </defs>

            <g ref={heartGroupRef} style={{ transformOrigin: "12px 12px" }}>
              <path
                d={HEART_PATH}
                stroke="currentColor"
                strokeWidth="1.75"
                strokeLinejoin="round"
                strokeLinecap="round"
                style={{
                  opacity: liked ? 0 : 1,
                  transition: "opacity 180ms ease",
                }}
              />
              <path
                d={HEART_PATH}
                fill="#FB5B7E"
                stroke="#FB5B7E"
                strokeWidth="0.9"
                strokeLinejoin="round"
                strokeLinecap="round"
                clipPath={`url(#${fillClipId})`}
              />
            </g>
          </svg>
        </span>

        {/* Smoothly Collapsing/Expanding Compact Rolling Counter (Pure Neutral Ink: #A3A3A3 -> #FAFAFA) */}
        <span
          ref={counterWrapRef}
          data-testid="like-burst-count"
          aria-hidden="true"
          className={`inline-flex items-center justify-center overflow-hidden text-[14.5px] font-medium leading-none tracking-[-0.015em] tabular-nums transition-[width,margin,opacity,color] duration-240 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
            liked
              ? "text-[#FAFAFA]"
              : hoverActive
                ? "text-[#D4D4D4]"
                : "text-[#A3A3A3]"
          }`}
          style={{
            width: `${countWidth}px`,
            marginLeft: chars.length > 0 ? "7px" : "0px",
            opacity: chars.length > 0 ? 1 : 0,
          }}
        >
          {chars.map((ch, idx) => (
            <RollingChar
              key={`slot-${chars.length - 1 - idx}`}
              char={ch}
              dir={rollDir}
              delayMs={(chars.length - 1 - idx) * 20}
              reducedMotion={reducedMotion}
            />
          ))}
        </span>
      </button>
    </div>
  );
}
