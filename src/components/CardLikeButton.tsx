"use client";

import React, { useCallback, useEffect, useId, useRef, useState } from "react";

const HEART_PATH =
  "M12 6.2C10.9 4.4 9.1 3.5 7.2 3.5C4.3 3.5 2.2 5.7 2.2 8.8C2.2 13.6 6.8 17 11.15 20.25Q12 20.88 12.85 20.25C17.2 17 21.8 13.6 21.8 8.8C21.8 5.7 19.7 3.5 16.8 3.5C14.9 3.5 13.1 4.4 12 6.2Z";

const RAY_COUNT = 6;
const RAY_INDICES = [0, 1, 2, 3, 4, 5] as const;

const RING_DURATION_MS = 300;
const BURST_DURATION_MS = 420;
const FILL_LIKE_MS = 190;
const FILL_UNLIKE_MS = 140;

const HEART_STIFFNESS = 520;
const HEART_DAMP_LIKE = 2 * Math.sqrt(HEART_STIFFNESS) * 0.5;
const HEART_DAMP_UNLIKE = 2 * Math.sqrt(HEART_STIFFNESS) * 0.82;

interface MiniBurst {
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

export function CardLikeButton({
  liked,
  ariaLabel,
  onToggle,
}: {
  liked: boolean;
  ariaLabel: string;
  onToggle: () => void;
}) {
  const fillClipId = useId();
  const initialFillRRef = useRef(liked ? 14.5 : 0);
  const [bursts, setBursts] = useState<MiniBurst[]>([]);

  const userTriggeredRef = useRef(false);
  const prevLikedRef = useRef(liked);
  const nextBurstIdRef = useRef(1);
  const burstsRef = useRef<MiniBurst[]>([]);
  burstsRef.current = bursts;

  const heartGroupRef = useRef<SVGGElement | null>(null);
  const fillClipCircleRef = useRef<SVGCircleElement | null>(null);
  const burstDomMapRef = useRef(new Map<number, BurstDomRefs>());

  const wakeHeartRef = useRef<() => void>(() => {});
  const heartPhys = useRef({
    scale: 1,
    vel: 0,
    damp: HEART_DAMP_LIKE,
    fillR: liked ? 14.5 : 0,
    fillFrom: liked ? 14.5 : 0,
    fillTo: liked ? 14.5 : 0,
    fillStartTs: 0,
    fillDur: FILL_LIKE_MS,
  });

  const isReducedMotion = () =>
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const applyHeartVisuals = useCallback((scale: number, fillR: number) => {
    if (heartGroupRef.current) {
      heartGroupRef.current.style.transform = `scale(${scale.toFixed(4)})`;
    }
    if (fillClipCircleRef.current) {
      fillClipCircleRef.current.setAttribute("r", Math.max(0, fillR).toFixed(2));
    }
  }, []);

  // Demand-driven rAF spring for the heart icon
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

  // Sync visual state: snap silently on localStorage hydration, animate only on user click
  useEffect(() => {
    if (liked === prevLikedRef.current) return;
    prevLikedRef.current = liked;

    const triggeredByUser = userTriggeredRef.current;
    userTriggeredRef.current = false;

    const p = heartPhys.current;
    const now = performance.now();

    if (!triggeredByUser || isReducedMotion()) {
      p.scale = 1;
      p.vel = 0;
      p.fillR = p.fillFrom = p.fillTo = liked ? 14.5 : 0;
      applyHeartVisuals(1, p.fillR);
      return;
    }

    p.fillFrom = p.fillR;
    p.fillTo = liked ? 14.5 : 0;
    p.fillStartTs = now;
    p.fillDur = liked ? FILL_LIKE_MS : FILL_UNLIKE_MS;

    if (liked) {
      p.scale = 0.74;
      p.vel = 14.2;
      p.damp = HEART_DAMP_LIKE;
      const id = nextBurstIdRef.current++;
      const rotationOffset = ((id * 37) % 36) - 18;
      setBursts((prev) => [...prev.slice(-2), { id, startTs: now, rotationOffset }]);
    } else {
      p.scale = 0.88;
      p.vel = 2.0;
      p.damp = HEART_DAMP_UNLIKE;
    }

    wakeHeartRef.current();
  }, [liked, applyHeartVisuals]);

  // Compact 58×58 burst (max radius 25px — comfortably inside card's 30px right inset, never clipped)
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
            const r = 6 + 12 * easeOutCubic(rt);
            const sw = 1.8 * (1 - easeOutQuad(rt));
            const op = rt < 0.4 ? 0.78 : 0.78 * (1 - (rt - 0.4) / 0.6);
            dom.ring.setAttribute("r", r.toFixed(2));
            dom.ring.setAttribute("stroke-width", Math.max(0, sw).toFixed(2));
            dom.ring.setAttribute("opacity", Math.max(0, op).toFixed(3));
          }
        }

        const bt = Math.max(0, Math.min(1, elapsed / BURST_DURATION_MS));
        const cx = 29;
        const cy = 29;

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
              const startR = 9;
              const endR = isEven ? 23.5 : 20.5;
              const rHead = startR + (endR - startR) * headEase;
              const rTail = startR + (endR - startR) * tailEase;
              const sw = (isEven ? 1.2 : 1.0) * (1 - localT * 0.72);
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
              const dist = 9.5 + (isEven ? 15 : 12.5) * easeOutCubic(dtDot);
              const radius = (isEven ? 1.45 : 1.15) * (1 - easeOutQuad(dtDot));
              const op = dtDot < 0.55 ? 0.9 : 0.9 * (1 - (dtDot - 0.55) / 0.45);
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
              const dist = 9 + (isEven ? 11.5 : 9.5) * easeOutCubic(dtSub);
              const radius = 0.85 * (1 - easeOutQuad(dtSub));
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

  const getOrCreateBurstDom = (id: number): BurstDomRefs => {
    let entry = burstDomMapRef.current.get(id);
    if (!entry) {
      entry = { ring: null, rays: [], mainDots: [], subDots: [] };
      burstDomMapRef.current.set(id, entry);
    }
    return entry;
  };

  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        userTriggeredRef.current = true;
        onToggle();
      }}
      aria-label={ariaLabel}
      aria-pressed={liked}
      className={`relative inline-flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-nav transition-[color,background-color,transform] duration-150 ease-out [@media(hover:hover)]:hover:bg-control enabled:active:scale-[0.92] [@media(pointer:coarse)]:min-h-11 [@media(pointer:coarse)]:min-w-11 ${
        liked ? "text-liked" : "text-ink-muted [@media(hover:hover)]:hover:text-liked"
      }`}
    >
      {bursts.length > 0 ? (
        <svg
          viewBox="0 0 58 58"
          fill="none"
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 left-1/2 h-[58px] w-[58px] -translate-x-1/2 -translate-y-1/2 overflow-visible"
        >
          {bursts.map((burst) => (
            <g key={burst.id}>
              <circle
                ref={(el) => {
                  const entry = getOrCreateBurstDom(burst.id);
                  entry.ring = el;
                  if (!el) burstDomMapRef.current.delete(burst.id);
                }}
                cx="29"
                cy="29"
                r="6"
                stroke="var(--state-liked)"
                strokeWidth="1.8"
                opacity="0"
              />
              {RAY_INDICES.map((i) => (
                <line
                  key={`ray-${i}`}
                  ref={(el) => {
                    getOrCreateBurstDom(burst.id).rays[i] = el;
                  }}
                  x1="29"
                  y1="29"
                  x2="29"
                  y2="29"
                  stroke={i % 2 === 0 ? "var(--state-liked)" : "#FDA4B8"}
                  strokeLinecap="round"
                  strokeWidth="1.2"
                  opacity="0"
                />
              ))}
              {RAY_INDICES.map((i) => (
                <React.Fragment key={`dots-${i}`}>
                  <circle
                    ref={(el) => {
                      getOrCreateBurstDom(burst.id).mainDots[i] = el;
                    }}
                    cx="29"
                    cy="29"
                    r="0"
                    fill={i % 2 === 0 ? "var(--state-liked)" : "#FDA4B8"}
                    opacity="0"
                  />
                  <circle
                    ref={(el) => {
                      getOrCreateBurstDom(burst.id).subDots[i] = el;
                    }}
                    cx="29"
                    cy="29"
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
        className="relative z-10 h-[15.5px] w-[15.5px] overflow-visible"
      >
        <defs>
          <clipPath id={fillClipId}>
            <circle ref={fillClipCircleRef} cx="12" cy="11.6" r={initialFillRRef.current} />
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
            fill="var(--state-liked)"
            stroke="var(--state-liked)"
            strokeWidth="0.9"
            strokeLinejoin="round"
            strokeLinecap="round"
            clipPath={`url(#${fillClipId})`}
          />
        </g>
      </svg>
    </button>
  );
}
