"use client";

import React, { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { useAutoDemo } from "@/hooks/usePrefersReducedMotion";
import type { SpecimenComponentProps } from "@/data/specimens";
import { clamp, easeOutCubic, easeOutExpo, formatCompactCount, springDamp, stepDt } from "@/lib/motion";
import { HEART_PATH, HeartBurstLayer, type BurstInstance, type HeartBurstConfig } from "@/components/HeartBurstLayer";

const INITIAL_COUNT = 999;
const FILL_LIKE_MS = 200;
const FILL_UNLIKE_MS = 150;
const HEART_STIFFNESS = 500;
const HEART_DAMP_LIKE = springDamp(HEART_STIFFNESS, 0.5);
const HEART_DAMP_UNLIKE = springDamp(HEART_STIFFNESS, 0.82);

const HERO_BURST_CONFIG: HeartBurstConfig = {
  size: 116,
  ringDur: 340,
  burstDur: 480,
  ringStart: 9,
  ringSpan: 17,
  ringStroke: 2.2,
  rayStart: 13,
  rayEndEven: 34,
  rayEndOdd: 30,
  rayStrokeEven: 1.4,
  rayStrokeOdd: 1.15,
  dotStart: 14,
  dotSpanEven: 22,
  dotSpanOdd: 18,
  dotRadEven: 1.9,
  dotRadOdd: 1.55,
  subStart: 13,
  subSpanEven: 16,
  subSpanOdd: 13,
  subRad: 1.1,
  primaryStroke: "#FB5B7E",
};

const charSlotWidth = (ch: string) => (ch === "." ? 4.5 : ch === "M" ? 12.5 : ch === "K" ? 9.6 : 8.8);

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
        <span key={`o-${s.v}`} ref={outRef} aria-hidden="true" className="pointer-events-none absolute inset-0 flex items-center justify-center leading-none">
          {s.previous}
        </span>
      ) : null}
      <span key={`i-${s.v}`} ref={inRef} className="flex h-full w-full items-center justify-center leading-none">
        {s.char}
      </span>
    </span>
  );
}

export function LikeBurst({ interactive = false, playing = false }: SpecimenComponentProps) {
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

  const heartGroupRef = useRef<SVGGElement | null>(null);
  const fillClipCircleRef = useRef<SVGCircleElement | null>(null);
  const counterWrapRef = useRef<HTMLSpanElement | null>(null);
  const wakeHeartRef = useRef<() => void>(() => {});
  const phys = useRef({
    scale: 1,
    vel: 0,
    damp: HEART_DAMP_LIKE,
    fillR: 0,
    fillFrom: 0,
    fillTo: 0,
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

      if (reducedRef.current) {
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

  const setLikedState = useCallback(
    (next: boolean) => {
      if (next === likedRef.current) return;
      const prevFmt = formatCompactCount(countRef.current, true);
      const nextCount = next ? INITIAL_COUNT + 1 : INITIAL_COUNT;
      const nextFmt = formatCompactCount(nextCount, true);
      const dir: 1 | -1 = next ? 1 : -1;

      likedRef.current = next;
      countRef.current = nextCount;
      setLiked(next);
      setRollDir(dir);
      setCount(nextCount);

      const p = phys.current;
      const now = performance.now();

      if (reducedRef.current) {
        p.scale = 1;
        p.vel = 0;
        p.fillR = p.fillFrom = p.fillTo = next ? 14.5 : 0;
        applyHeart(1, p.fillR);
        setBursts([]);
        return;
      }

      if (prevFmt === nextFmt && nextFmt.length > 0) {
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
        setBursts((prev) => [...prev.slice(-3), { id, startTs: now, rotationOffset: ((id * 37) % 36) - 18 }]);
      } else {
        p.scale = 0.88;
        p.vel = 2.0;
        p.damp = HEART_DAMP_UNLIKE;
      }
      wakeHeartRef.current();
    },
    [applyHeart]
  );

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

  const pruneBursts = useCallback((cutoff: number) => {
    setBursts((prev) => prev.filter((b) => b.startTs > cutoff));
  }, []);

  const hoverActive = interactive && isHovered;
  const formattedCount = formatCompactCount(count, true);
  const chars = formattedCount ? formattedCount.split("") : [];
  const countWidth = chars.reduce((sum, ch) => sum + charSlotWidth(ch), 0);
  const exactCountLabel = `${count.toLocaleString("en-US")} ${count === 1 ? "like" : "likes"}`;

  return (
    <div className="relative isolate flex h-full w-full items-center justify-center overflow-hidden select-none">
      <button
        type="button"
        data-testid="like-burst-button"
        disabled={!interactive}
        aria-pressed={liked}
        aria-label={`${liked ? "Unlike" : "Like"}, ${exactCountLabel}`}
        title={exactCountLabel}
        onPointerEnter={(e) => { if (interactive && e.pointerType !== "touch") setIsHovered(true); }}
        onPointerLeave={(e) => { if (e.pointerType !== "touch") { setIsHovered(false); setIsPressed(false); } }}
        onPointerDown={(e) => { if (interactive) { e.stopPropagation(); setIsPressed(true); } }}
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
        } ${interactive ? "cursor-pointer [@media(hover:hover)]:hover:bg-[#2A2A2A] active:scale-[0.95]" : "pointer-events-none"}`}
      >
        <span className="relative inline-flex h-[22px] w-[22px] shrink-0 items-center justify-center">
          <HeartBurstLayer bursts={bursts} config={HERO_BURST_CONFIG} onPrune={pruneBursts} />

          <svg
            viewBox="0 0 24 24"
            fill="none"
            aria-hidden="true"
            className={`relative z-10 h-[19.5px] w-[19.5px] overflow-visible transition-colors duration-200 motion-reduce:!transition-none ${
              liked ? "text-[#FB5B7E]" : hoverActive ? "text-[#D4D4D4]" : "text-[#A3A3A3]"
            }`}
            style={{
              transform: isPressed
                ? "scale(0.9)"
                : hoverActive
                  ? liked ? "scale(1.07)" : "scale(1.07) rotate(-4deg)"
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
                style={{ opacity: liked ? 0 : 1, transition: "opacity 180ms ease" }}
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

        <span
          ref={counterWrapRef}
          data-testid="like-burst-count"
          aria-hidden="true"
          className={`inline-flex items-center justify-center overflow-hidden text-[14.5px] font-medium leading-none tracking-[-0.015em] tabular-nums transition-[width,margin,opacity,color] duration-240 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
            liked ? "text-[#FAFAFA]" : hoverActive ? "text-[#D4D4D4]" : "text-[#A3A3A3]"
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
