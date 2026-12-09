"use client";

import React, { useCallback, useEffect, useId, useRef, useState } from "react";
import { clamp, easeOutCubic, easeOutExpo, prefersReducedMotion, springDamp, stepDt } from "@/lib/motion";
import { HEART_PATH, HeartBurstLayer, type BurstInstance, type HeartBurstConfig } from "@/components/HeartBurstLayer";

const FILL_LIKE_MS = 190;
const FILL_UNLIKE_MS = 140;
const HEART_STIFFNESS = 520;
const HEART_DAMP_LIKE = springDamp(HEART_STIFFNESS, 0.5);
const HEART_DAMP_UNLIKE = springDamp(HEART_STIFFNESS, 0.82);

// Max radius 25px stays comfortably inside card's 30px right inset, never clipped
const MINI_BURST_CONFIG: HeartBurstConfig = {
  size: 58,
  ringDur: 300,
  burstDur: 420,
  ringStart: 6,
  ringSpan: 12,
  ringStroke: 1.8,
  rayStart: 9,
  rayEndEven: 23.5,
  rayEndOdd: 20.5,
  rayStrokeEven: 1.2,
  rayStrokeOdd: 1.0,
  dotStart: 9.5,
  dotSpanEven: 15,
  dotSpanOdd: 12.5,
  dotRadEven: 1.45,
  dotRadOdd: 1.15,
  subStart: 9,
  subSpanEven: 11.5,
  subSpanOdd: 9.5,
  subRad: 0.85,
  primaryStroke: "var(--state-liked)",
};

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
  const [bursts, setBursts] = useState<BurstInstance[]>([]);

  const userTriggeredRef = useRef(false);
  const prevLikedRef = useRef(liked);
  const nextBurstIdRef = useRef(1);

  const heartGroupRef = useRef<SVGGElement | null>(null);
  const fillClipCircleRef = useRef<SVGCircleElement | null>(null);
  const wakeHeartRef = useRef<() => void>(() => {});
  const phys = useRef({
    scale: 1,
    vel: 0,
    damp: HEART_DAMP_LIKE,
    fillR: liked ? 14.5 : 0,
    fillFrom: liked ? 14.5 : 0,
    fillTo: liked ? 14.5 : 0,
    fillStartTs: 0,
    fillDur: FILL_LIKE_MS,
  });

  const applyHeart = useCallback((scale: number, fillR: number) => {
    if (heartGroupRef.current) heartGroupRef.current.style.transform = `scale(${scale.toFixed(4)})`;
    if (fillClipCircleRef.current) fillClipCircleRef.current.setAttribute("r", Math.max(0, fillR).toFixed(2));
  }, []);

  useEffect(() => {
    let rafId = 0;
    let lastTs = 0;

    const tick = (now: number) => {
      rafId = 0;
      const dt = stepDt(now, lastTs);
      lastTs = now;
      const p = phys.current;

      if (prefersReducedMotion()) {
        p.scale = 1;
        p.vel = 0;
        p.fillR = p.fillTo;
        applyHeart(1, p.fillR);
        lastTs = 0;
        return;
      }

      p.vel += ((1 - p.scale) * HEART_STIFFNESS - p.vel * p.damp) * dt;
      p.scale += p.vel * dt;

      const fillT = p.fillDur > 0 ? clamp((now - p.fillStartTs) / p.fillDur, 0, 1) : 1;
      const ease = p.fillTo > p.fillFrom ? easeOutExpo(fillT) : easeOutCubic(fillT);
      p.fillR = p.fillFrom + (p.fillTo - p.fillFrom) * ease;

      const scaleDone = Math.abs(1 - p.scale) < 0.0015 && Math.abs(p.vel) < 0.015;
      const fillDone = fillT >= 1;
      if (scaleDone) { p.scale = 1; p.vel = 0; }
      if (fillDone) { p.fillR = p.fillTo; }

      applyHeart(p.scale, p.fillR);
      if (!scaleDone || !fillDone) rafId = requestAnimationFrame(tick);
      else lastTs = 0;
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
  }, [applyHeart]);

  // Snap silently on localStorage hydration; animate only on direct user click
  useEffect(() => {
    if (liked === prevLikedRef.current) return;
    prevLikedRef.current = liked;

    const triggeredByUser = userTriggeredRef.current;
    userTriggeredRef.current = false;
    const p = phys.current;
    const now = performance.now();

    if (!triggeredByUser || prefersReducedMotion()) {
      p.scale = 1;
      p.vel = 0;
      p.fillR = p.fillFrom = p.fillTo = liked ? 14.5 : 0;
      applyHeart(1, p.fillR);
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
      setBursts((prev) => [...prev.slice(-2), { id, startTs: now, rotationOffset: ((id * 37) % 36) - 18 }]);
    } else {
      p.scale = 0.88;
      p.vel = 2.0;
      p.damp = HEART_DAMP_UNLIKE;
    }
    wakeHeartRef.current();
  }, [liked, applyHeart]);

  const pruneBursts = useCallback((cutoff: number) => {
    setBursts((prev) => prev.filter((b) => b.startTs > cutoff));
  }, []);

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
      <HeartBurstLayer bursts={bursts} config={MINI_BURST_CONFIG} onPrune={pruneBursts} />

      <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className="relative z-10 h-[15.5px] w-[15.5px] overflow-visible">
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
            style={{ opacity: liked ? 0 : 1, transition: "opacity 180ms ease" }}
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
