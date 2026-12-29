"use client";

import React, { memo, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Heart } from "lucide-react";
import { clamp, easeOutCubic, easeOutExpo, prefersReducedMotion, springDamp, stepDt } from "@/lib/motion";
import { HeartBurstLayer, type BurstInstance, type HeartBurstConfig } from "@/components/HeartBurstLayer";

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

export const CardLikeButton = memo(function CardLikeButton({
  liked,
  ariaLabel,
  onToggle,
}: {
  liked: boolean;
  ariaLabel: string;
  onToggle: () => void;
}) {
  const [bursts, setBursts] = useState<BurstInstance[]>([]);

  const userTriggeredRef = useRef(false);
  const prevLikedRef = useRef(liked);
  const nextBurstIdRef = useRef(1);

  const heartWrapRef = useRef<HTMLSpanElement | null>(null);
  const fillWrapRef = useRef<HTMLSpanElement | null>(null);
  const wakeHeartRef = useRef<() => void>(() => {});
  const phys = useRef({
    scale: 1,
    vel: 0,
    damp: HEART_DAMP_LIKE,
    fillPct: liked ? 75 : 0,
    fillFrom: liked ? 75 : 0,
    fillTo: liked ? 75 : 0,
    fillStartTs: 0,
    fillDur: FILL_LIKE_MS,
  });

  const applyHeart = useCallback((scale: number, fillPct: number) => {
    if (heartWrapRef.current) heartWrapRef.current.style.transform = `scale(${scale.toFixed(4)})`;
    if (fillWrapRef.current) {
      fillWrapRef.current.style.clipPath = `circle(${Math.max(0, fillPct).toFixed(2)}% at 50% 48%)`;
    }
  }, []);

  useLayoutEffect(() => {
    applyHeart(phys.current.scale, phys.current.fillPct);
  }, [applyHeart]);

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
        p.fillPct = p.fillTo;
        applyHeart(1, p.fillPct);
        lastTs = 0;
        return;
      }

      p.vel += ((1 - p.scale) * HEART_STIFFNESS - p.vel * p.damp) * dt;
      p.scale += p.vel * dt;

      const fillT = p.fillDur > 0 ? clamp((now - p.fillStartTs) / p.fillDur, 0, 1) : 1;
      const ease = p.fillTo > p.fillFrom ? easeOutExpo(fillT) : easeOutCubic(fillT);
      p.fillPct = p.fillFrom + (p.fillTo - p.fillFrom) * ease;

      const scaleDone = Math.abs(1 - p.scale) < 0.0015 && Math.abs(p.vel) < 0.015;
      const fillDone = fillT >= 1;
      if (scaleDone) { p.scale = 1; p.vel = 0; }
      if (fillDone) { p.fillPct = p.fillTo; }

      applyHeart(p.scale, p.fillPct);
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
      p.fillPct = p.fillFrom = p.fillTo = liked ? 75 : 0;
      applyHeart(1, p.fillPct);
      return;
    }

    p.fillFrom = p.fillPct;
    p.fillTo = liked ? 75 : 0;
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
      className={`relative inline-flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-nav transition-[color,background-color,transform] duration-150 ease-out [@media(hover:hover)]:hover:bg-control enabled:active:scale-[0.92] [@media(pointer:coarse)]:after:absolute [@media(pointer:coarse)]:after:-inset-2 [@media(pointer:coarse)]:after:content-[''] ${
        liked ? "text-liked" : "text-ink-muted [@media(hover:hover)]:hover:text-liked"
      }`}
    >
      <HeartBurstLayer bursts={bursts} config={MINI_BURST_CONFIG} onPrune={pruneBursts} />

      <span
        ref={heartWrapRef}
        aria-hidden="true"
        className="relative z-10 inline-flex h-[15.5px] w-[15.5px] items-center justify-center"
      >
        <Heart
          className="h-full w-full"
          strokeWidth={1.75}
          style={{ opacity: liked ? 0 : 1, transition: "opacity 180ms ease" }}
        />
        <span
          ref={fillWrapRef}
          className="pointer-events-none absolute inset-0 inline-flex items-center justify-center"
        >
          <Heart className="h-full w-full text-liked" fill="currentColor" strokeWidth={1.5} />
        </span>
      </span>
    </button>
  );
});
