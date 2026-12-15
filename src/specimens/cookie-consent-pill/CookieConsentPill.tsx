"use client";

import React, { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { Lock } from "lucide-react";
import { useAutoDemo } from "@/hooks/usePrefersReducedMotion";
import type { SpecimenComponentProps } from "@/data/specimens";
import { clamp, springDamp, stepDt } from "@/lib/motion";

type ConsentPhase = "banner" | "manage" | "saved";

interface ShellDims {
  w: number;
  h: number;
  r: number;
}

const PHASE_DIMS: Record<ConsentPhase, ShellDims> = {
  banner: { w: 256, h: 92, r: 18 },
  manage: { w: 256, h: 188, r: 18 },
  saved: { w: 186, h: 46, r: 23 },
};

const MAX_STAGE_W = 256;
const MAX_STAGE_H = 188;

const SHELL_K = 330;
const SHELL_DAMP = springDamp(SHELL_K, 0.8);
const BITE_K = 480;
const BITE_DAMP = springDamp(BITE_K, 0.68);
const CHIP_K = 460;
const CHIP_DAMP = springDamp(CHIP_K, 0.64);
const CRUNCH_K = 520;
const CRUNCH_DAMP = springDamp(CRUNCH_K, 0.58);
const CRUMB_GRAVITY = 420;

interface CrumbState {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  op: number;
}

const CRUMB_SEEDS = [
  { x: 21, y: 7, vx: 38, vy: -32, color: "#DCBA8B", size: 3.1 },
  { x: 24, y: 11, vx: 52, vy: -14, color: "#BA8E58", size: 2.5 },
  { x: 19, y: 5, vx: 22, vy: -46, color: "#52321D", size: 2.2 },
] as const;

// Gently organic hand-baked cookie silhouettes (outer toasted edge + inner matte dough)
const COOKIE_OUTER_PATH =
  "M14 2.2 C17.4 2.1, 20.6 3.5, 22.9 6.0 C25.1 8.4, 26.0 11.4, 25.6 14.7 C25.3 18.0, 23.8 21.1, 21.3 23.2 C18.7 25.3, 15.6 26.0, 12.4 25.7 C9.1 25.4, 6.2 23.8, 4.3 21.3 C2.4 18.7, 1.9 15.5, 2.4 12.2 C2.9 9.0, 4.5 6.0, 7.1 4.1 C9.3 2.6, 11.6 2.3, 14 2.2 Z";
const COOKIE_INNER_PATH =
  "M14 3.9 C16.9 3.8, 19.6 5.0, 21.5 7.1 C23.4 9.1, 24.2 11.8, 23.9 14.5 C23.6 17.3, 22.3 19.9, 20.2 21.7 C18.0 23.5, 15.3 24.1, 12.6 23.8 C9.8 23.6, 7.3 22.2, 5.7 20.1 C4.1 17.9, 3.7 15.2, 4.1 12.4 C4.5 9.7, 5.9 7.2, 8.1 5.6 C10.0 4.3, 11.9 4.0, 14 3.9 Z";

export function CookieConsentPill({
  interactive = false,
  playing = false,
}: SpecimenComponentProps) {
  const { reducedMotion, userTookControl, runAutoDemo, stopAutoDemo } = useAutoDemo(
    playing,
    interactive
  );
  const biteMaskId = useId();

  const [phase, setPhase] = useState<ConsentPhase>("banner");
  const [analytics, setAnalytics] = useState(true);
  const [preferences, setPreferences] = useState(true);
  const [stageScale, setStageScale] = useState(1);
  const [liveMessage, setLiveMessage] = useState("");

  const containerRef = useRef<HTMLDivElement | null>(null);
  const shellRef = useRef<HTMLDivElement | null>(null);
  const cookieSvgRef = useRef<SVGSVGElement | null>(null);
  const biteCircleARef = useRef<SVGCircleElement | null>(null);
  const biteCircleBRef = useRef<SVGCircleElement | null>(null);
  const biteCircleCRef = useRef<SVGCircleElement | null>(null);
  const chip2Ref = useRef<SVGGElement | null>(null);
  const chip3Ref = useRef<SVGGElement | null>(null);
  const crumbRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const resetBtnRef = useRef<HTMLButtonElement | null>(null);
  const manageBtnRef = useRef<HTMLButtonElement | null>(null);

  const reducedRef = useRef(reducedMotion);
  const wakeRef = useRef<() => void>(() => {});

  const phys = useRef({
    w: PHASE_DIMS.banner.w,
    wVel: 0,
    wTarget: PHASE_DIMS.banner.w,
    h: PHASE_DIMS.banner.h,
    hVel: 0,
    hTarget: PHASE_DIMS.banner.h,
    r: PHASE_DIMS.banner.r,
    rVel: 0,
    rTarget: PHASE_DIMS.banner.r,

    bite: 0,
    biteVel: 0,
    biteTarget: 0,

    crunchScale: 1,
    crunchScaleVel: 0,
    crunchRot: 0,
    crunchRotVel: 0,

    chip2: 1,
    chip2Vel: 0,
    chip2Target: 1,
    chip3: 1,
    chip3Vel: 0,
    chip3Target: 1,
  });

  const crumbsRef = useRef<CrumbState[]>(
    CRUMB_SEEDS.map((s) => ({ active: false, x: s.x, y: s.y, vx: 0, vy: 0, op: 0 }))
  );

  // Proportional scaling fallback for ultra-narrow or short containers; stays crisp 1:1 normally
  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;

    const ro = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (!rect || rect.width <= 0) return;
      const wRatio = rect.width / MAX_STAGE_W;
      const hRatio = rect.height > 0 ? rect.height / MAX_STAGE_H : 1;
      const next = Math.round(clamp(Math.min(1, wRatio, hRatio), 0.72, 1) * 1000) / 1000;
      setStageScale((prev) => (Math.abs(prev - next) < 0.002 ? prev : next));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const paintVisuals = useCallback(() => {
    const p = phys.current;

    if (shellRef.current) {
      shellRef.current.style.width = `${Math.max(120, p.w).toFixed(2)}px`;
      shellRef.current.style.height = `${Math.max(40, p.h).toFixed(2)}px`;
      shellRef.current.style.borderRadius = `${Math.max(12, p.r).toFixed(2)}px`;
    }

    if (cookieSvgRef.current) {
      cookieSvgRef.current.style.transform = `scale(${p.crunchScale.toFixed(4)}) rotate(${p.crunchRot.toFixed(2)}deg)`;
    }

    const bite = clamp(p.bite, 0, 1.15);
    if (biteCircleARef.current) {
      biteCircleARef.current.setAttribute("r", (bite * 4.7).toFixed(2));
    }
    if (biteCircleBRef.current) {
      biteCircleBRef.current.setAttribute("r", (bite * 4.0).toFixed(2));
    }
    if (biteCircleCRef.current) {
      biteCircleCRef.current.setAttribute("r", (bite * 3.3).toFixed(2));
    }

    if (chip2Ref.current) {
      const s2 = clamp(p.chip2, 0, 1.15);
      chip2Ref.current.style.transform = `scale(${s2.toFixed(3)})`;
      chip2Ref.current.style.opacity = clamp(s2 * 1.4, 0, 1).toFixed(3);
    }
    if (chip3Ref.current) {
      const s3 = clamp(p.chip3, 0, 1.15);
      chip3Ref.current.style.transform = `scale(${s3.toFixed(3)})`;
      chip3Ref.current.style.opacity = clamp(s3 * 1.4, 0, 1).toFixed(3);
    }

    const crumbs = crumbsRef.current;
    for (let i = 0; i < crumbs.length; i++) {
      const el = crumbRefs.current[i];
      if (!el) continue;
      const c = crumbs[i];
      el.style.transform = `translate3d(${c.x.toFixed(2)}px, ${c.y.toFixed(2)}px, 0)`;
      el.style.opacity = clamp(c.op, 0, 1).toFixed(3);
    }
  }, []);

  const snapAllToTargets = useCallback(() => {
    const p = phys.current;
    p.w = p.wTarget;
    p.wVel = 0;
    p.h = p.hTarget;
    p.hVel = 0;
    p.r = p.rTarget;
    p.rVel = 0;
    p.bite = p.biteTarget;
    p.biteVel = 0;
    p.crunchScale = 1;
    p.crunchScaleVel = 0;
    p.crunchRot = 0;
    p.crunchRotVel = 0;
    p.chip2 = p.chip2Target;
    p.chip2Vel = 0;
    p.chip3 = p.chip3Target;
    p.chip3Vel = 0;
    for (const c of crumbsRef.current) {
      c.active = false;
      c.op = 0;
    }
    paintVisuals();
  }, [paintVisuals]);

  const spawnCrumbs = useCallback(() => {
    if (reducedRef.current) return;
    const crumbs = crumbsRef.current;
    for (let i = 0; i < CRUMB_SEEDS.length; i++) {
      const seed = CRUMB_SEEDS[i];
      crumbs[i] = {
        active: true,
        x: seed.x,
        y: seed.y,
        vx: seed.vx,
        vy: seed.vy,
        op: 1,
      };
    }
  }, []);

  // Initialize shell geometry and cookie SVG mask imperatively before first paint
  useLayoutEffect(() => {
    paintVisuals();
  }, [paintVisuals]);

  // Sync reduced-motion ref in an effect (StrictMode-safe) and settle active springs cleanly
  useEffect(() => {
    reducedRef.current = reducedMotion;
    if (reducedMotion) {
      snapAllToTargets();
    }
  }, [reducedMotion, snapAllToTargets]);

  // Clear manual screen-reader announcements whenever interactivity turns off
  useEffect(() => {
    if (!interactive) {
      setLiveMessage("");
    }
  }, [interactive]);

  // Sync targets whenever phase or chip toggles change
  useEffect(() => {
    const dims = PHASE_DIMS[phase];
    const p = phys.current;
    const prevBiteTarget = p.biteTarget;

    p.wTarget = dims.w;
    p.hTarget = dims.h;
    p.rTarget = dims.r;
    p.biteTarget = phase === "saved" ? 1 : 0;
    p.chip2Target = analytics ? 1 : 0;
    p.chip3Target = preferences ? 1 : 0;

    if (p.biteTarget === 1 && prevBiteTarget === 0 && !reducedMotion) {
      p.crunchScale = 0.86;
      p.crunchScaleVel = 1.9;
      p.crunchRot = -11;
      p.crunchRotVel = 72;
      spawnCrumbs();
    }

    if (reducedMotion) {
      snapAllToTargets();
      return;
    }
    wakeRef.current();
  }, [phase, analytics, preferences, reducedMotion, snapAllToTargets, spawnCrumbs]);

  // Demand-driven 2nd-order rAF loop for shell morphing, cookie bite, chip pops, and falling crumbs
  useEffect(() => {
    let rafId = 0;
    let lastTs = 0;

    const tick = (now: number) => {
      rafId = 0;
      const dt = stepDt(now, lastTs);
      lastTs = now;

      if (reducedRef.current) {
        snapAllToTargets();
        lastTs = 0;
        return;
      }

      const p = phys.current;
      let active = false;

      const step = (
        val: number,
        vel: number,
        target: number,
        k: number,
        damp: number,
        posEps: number,
        velEps: number
      ): [number, number] => {
        const nextVel = vel + ((target - val) * k - vel * damp) * dt;
        const nextVal = val + nextVel * dt;
        if (Math.abs(target - nextVal) < posEps && Math.abs(nextVel) < velEps) {
          return [target, 0];
        }
        active = true;
        return [nextVal, nextVel];
      };

      [p.w, p.wVel] = step(p.w, p.wVel, p.wTarget, SHELL_K, SHELL_DAMP, 0.08, 0.4);
      [p.h, p.hVel] = step(p.h, p.hVel, p.hTarget, SHELL_K, SHELL_DAMP, 0.08, 0.4);
      [p.r, p.rVel] = step(p.r, p.rVel, p.rTarget, SHELL_K, SHELL_DAMP, 0.05, 0.25);

      [p.bite, p.biteVel] = step(p.bite, p.biteVel, p.biteTarget, BITE_K, BITE_DAMP, 0.002, 0.015);
      [p.crunchScale, p.crunchScaleVel] = step(
        p.crunchScale,
        p.crunchScaleVel,
        1,
        CRUNCH_K,
        CRUNCH_DAMP,
        0.001,
        0.01
      );
      [p.crunchRot, p.crunchRotVel] = step(
        p.crunchRot,
        p.crunchRotVel,
        0,
        CRUNCH_K,
        CRUNCH_DAMP,
        0.05,
        0.4
      );

      [p.chip2, p.chip2Vel] = step(
        p.chip2,
        p.chip2Vel,
        p.chip2Target,
        CHIP_K,
        CHIP_DAMP,
        0.002,
        0.015
      );
      [p.chip3, p.chip3Vel] = step(
        p.chip3,
        p.chip3Vel,
        p.chip3Target,
        CHIP_K,
        CHIP_DAMP,
        0.002,
        0.015
      );

      for (const c of crumbsRef.current) {
        if (!c.active) continue;
        c.vy += CRUMB_GRAVITY * dt;
        c.x += c.vx * dt;
        c.y += c.vy * dt;
        c.op = Math.max(0, c.op - dt * 2.35);
        if (c.op > 0.01) {
          active = true;
        } else {
          c.active = false;
          c.op = 0;
        }
      }

      paintVisuals();
      if (active) {
        rafId = requestAnimationFrame(tick);
      } else {
        lastTs = 0;
      }
    };

    wakeRef.current = () => {
      if (!rafId) {
        lastTs = performance.now();
        rafId = requestAnimationFrame(tick);
      }
    };

    return () => {
      wakeRef.current = () => {};
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [paintVisuals, snapAllToTargets]);

  // Autonomous gallery choreography: Banner -> Manage -> toggle Analytics off (chip vanishes) -> Save (bite + crumbs) -> Reset
  useEffect(() => {
    if (!runAutoDemo) {
      if (!userTookControl) {
        setPhase("banner");
        setAnalytics(true);
        setPreferences(true);
      }
      return;
    }

    let cancelled = false;
    let timerId: number | null = null;
    let step = 0;

    const schedule = (delayMs: number) => {
      timerId = window.setTimeout(() => {
        if (cancelled) return;
        if (document.hidden) {
          schedule(900);
          return;
        }
        const stage = step % 5;
        if (stage === 0) {
          setPhase("manage");
          step += 1;
          schedule(950);
        } else if (stage === 1) {
          setAnalytics(false);
          step += 1;
          schedule(1050);
        } else if (stage === 2) {
          setPhase("saved");
          step += 1;
          schedule(1750);
        } else if (stage === 3) {
          setPhase("banner");
          step += 1;
          schedule(450);
        } else {
          setAnalytics(true);
          setPreferences(true);
          step += 1;
          schedule(1150);
        }
      }, delayMs);
    };

    schedule(800);
    return () => {
      cancelled = true;
      if (timerId !== null) window.clearTimeout(timerId);
    };
  }, [runAutoDemo, userTookControl]);

  const enabledCount = 1 + (analytics ? 1 : 0) + (preferences ? 1 : 0);
  const isBanner = phase === "banner";
  const isManage = phase === "manage";
  const isSaved = phase === "saved";

  const headerTitle = isSaved
    ? enabledCount === 1
      ? "Essential only"
      : `Saved · ${enabledCount} of 3`
    : isManage
      ? "Cookie settings"
      : "Cookies";

  const headerSub = isManage
    ? `${enabledCount} of 3 enabled`
    : enabledCount === 1
      ? "Essential only"
      : `Essential + ${enabledCount - 1} optional`;

  const savePreferences = (
    nextAnalytics: boolean,
    nextPreferences: boolean,
    { focusReset = false } = {}
  ) => {
    setAnalytics(nextAnalytics);
    setPreferences(nextPreferences);
    setPhase("saved");
    const count = 1 + (nextAnalytics ? 1 : 0) + (nextPreferences ? 1 : 0);
    setLiveMessage(
      count === 1 ? "Cookie preferences saved: essential only" : `Cookie preferences saved: ${count} of 3 enabled`
    );
    if (focusReset) {
      requestAnimationFrame(() => resetBtnRef.current?.focus());
    }
  };

  return (
    <div
      ref={containerRef}
      className="relative flex h-full w-full items-center justify-center overflow-hidden px-3 py-2 select-none"
    >
      <div
        className="relative flex items-center justify-center"
        style={
          stageScale < 1
            ? {
                transform: `scale(${stageScale.toFixed(4)})`,
                transformOrigin: "center center",
              }
            : undefined
        }
      >
        <div
          ref={shellRef}
          data-testid="cookie-consent-pill"
          data-phase={phase}
          data-enabled-count={enabledCount}
          className="relative h-[92px] w-[256px] overflow-hidden rounded-[18px] bg-[#1E1E1E]"
        >
          {/* Re-open button active only in collapsed saved state (no nested interactive buttons) */}
          <button
            ref={resetBtnRef}
            type="button"
            data-testid="cookie-reopen"
            aria-label={`${headerTitle}. Click to change cookie preferences.`}
            disabled={!interactive || !isSaved}
            tabIndex={interactive && isSaved ? 0 : -1}
            onClick={(e) => {
              if (!interactive || !isSaved) return;
              e.stopPropagation();
              stopAutoDemo();
              setPhase("banner");
              setLiveMessage("Cookie preferences reopened");
              if (e.detail === 0) {
                requestAnimationFrame(() => manageBtnRef.current?.focus());
              }
            }}
            className={`absolute inset-0 z-30 rounded-[inherit] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-white/45 ${
              interactive && isSaved
                ? "cursor-pointer transition-colors duration-150 [@media(hover:hover)]:hover:bg-white/[0.03]"
                : "pointer-events-none"
            }`}
          />

          {/* Shared top header row (46px): Geometric Cookie + live status */}
          <div className="relative z-10 flex h-[46px] w-full items-center gap-2.5 px-3.5">
            <div className="relative flex h-[28px] w-[28px] shrink-0 items-center justify-center">
              <svg
                ref={cookieSvgRef}
                viewBox="0 0 28 28"
                className="h-[28px] w-[28px] overflow-visible will-change-transform"
                aria-hidden="true"
              >
                <defs>
                  <mask id={biteMaskId}>
                    <rect x="0" y="0" width="28" height="28" fill="#ffffff" />
                    {/* 3-scallop tooth-arc bite cutout along the top-right rim */}
                    <circle ref={biteCircleARef} cx="21.4" cy="5.0" r="0" fill="#000000" />
                    <circle ref={biteCircleBRef} cx="24.4" cy="8.8" r="0" fill="#000000" />
                    <circle ref={biteCircleCRef} cx="25.2" cy="13.0" r="0" fill="#000000" />
                  </mask>
                </defs>

                <g mask={`url(#${biteMaskId})`}>
                  {/* Two-tone matte baked biscuit: toasted crust edge + warm oat dough */}
                  <path d={COOKIE_OUTER_PATH} fill="#B88B56" />
                  <path d={COOKIE_INNER_PATH} fill="#DCBA8B" />

                  {/* Subtle baked crumb dimples */}
                  <circle cx="15.2" cy="13.2" r="0.85" fill="#C49A67" />
                  <circle cx="8.2" cy="13.6" r="0.7" fill="#C49A67" />
                  <circle cx="14.2" cy="21.6" r="0.75" fill="#C49A67" />

                  {/* Chip 1: Essential (always present, chunky cocoa chip) */}
                  <rect
                    x="7.6"
                    y="15.2"
                    width="4.2"
                    height="3.6"
                    rx="1.5"
                    fill="#3B2314"
                    transform="rotate(-14 9.7 17)"
                  />

                  {/* Chip 2: Analytics (springs in/out from its own center) */}
                  <g
                    ref={chip2Ref}
                    style={{ transformBox: "fill-box", transformOrigin: "center" }}
                  >
                    <rect
                      x="8.7"
                      y="7.1"
                      width="3.9"
                      height="3.4"
                      rx="1.4"
                      fill="#3B2314"
                      transform="rotate(18 10.65 8.8)"
                    />
                  </g>

                  {/* Chip 3: Preferences (springs in/out from its own center) */}
                  <g
                    ref={chip3Ref}
                    style={{ transformBox: "fill-box", transformOrigin: "center" }}
                  >
                    <rect
                      x="15.2"
                      y="16.2"
                      width="4.1"
                      height="3.5"
                      rx="1.45"
                      fill="#3B2314"
                      transform="rotate(24 17.25 17.95)"
                    />
                  </g>
                </g>
              </svg>

              {/* Micro biscuit & cocoa crumbs released when cookie is bitten */}
              {CRUMB_SEEDS.map((seed, idx) => (
                <span
                  key={idx}
                  ref={(el) => {
                    crumbRefs.current[idx] = el;
                  }}
                  aria-hidden="true"
                  className="pointer-events-none absolute top-0 left-0 rounded-[40%] opacity-0 will-change-transform"
                  style={{
                    width: `${seed.size}px`,
                    height: `${seed.size}px`,
                    backgroundColor: seed.color,
                  }}
                />
              ))}
            </div>

            <div className="flex min-w-0 flex-1 flex-col">
              <span className="truncate text-[12.5px] leading-[1.2] font-semibold tracking-[-0.015em] text-[#F5F5F5]">
                {headerTitle}
              </span>
              {!isSaved ? (
                <span className="mt-[2px] truncate text-[10.5px] leading-[1.15] font-normal text-[#858585] tabular-nums">
                  {headerSub}
                </span>
              ) : null}
            </div>
          </div>

          {/* Banner quick-action row (visible only in banner phase) */}
          <div
            aria-hidden={!isBanner}
            className={`absolute top-[46px] left-0 flex h-[46px] w-[256px] items-center gap-[6px] px-3.5 pb-3 transition-[opacity,transform] duration-180 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
              isBanner
                ? "pointer-events-auto translate-y-0 opacity-100"
                : "pointer-events-none translate-y-[4px] opacity-0"
            }`}
          >
            <button
              ref={manageBtnRef}
              type="button"
              data-testid="cookie-manage"
              disabled={!interactive || !isBanner}
              tabIndex={interactive && isBanner ? 0 : -1}
              onClick={(e) => {
                if (!interactive || !isBanner) return;
                e.stopPropagation();
                stopAutoDemo();
                setPhase("manage");
                setLiveMessage("Opened cookie settings");
              }}
              className="inline-flex h-[28px] flex-1 cursor-pointer items-center justify-center rounded-[9px] bg-[#282828] text-[11px] leading-none font-medium text-[#D0D0D0] transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-white/45 [@media(hover:hover)]:hover:bg-[#323232] [@media(hover:hover)]:hover:text-white"
            >
              Manage
            </button>
            <button
              type="button"
              data-testid="cookie-essential"
              disabled={!interactive || !isBanner}
              tabIndex={interactive && isBanner ? 0 : -1}
              onClick={(e) => {
                if (!interactive || !isBanner) return;
                e.stopPropagation();
                stopAutoDemo();
                savePreferences(false, false, { focusReset: e.detail === 0 });
              }}
              className="inline-flex h-[28px] flex-1 cursor-pointer items-center justify-center rounded-[9px] bg-[#282828] text-[11px] leading-none font-medium text-[#D0D0D0] transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-white/45 [@media(hover:hover)]:hover:bg-[#323232] [@media(hover:hover)]:hover:text-white"
            >
              Essential
            </button>
            <button
              type="button"
              data-testid="cookie-accept"
              disabled={!interactive || !isBanner}
              tabIndex={interactive && isBanner ? 0 : -1}
              onClick={(e) => {
                if (!interactive || !isBanner) return;
                e.stopPropagation();
                stopAutoDemo();
                savePreferences(true, true, { focusReset: e.detail === 0 });
              }}
              className="inline-flex h-[28px] flex-1 cursor-pointer items-center justify-center rounded-[9px] bg-[#FAFAFA] text-[11px] leading-none font-semibold text-[#141414] transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-white/60 [@media(hover:hover)]:hover:bg-[#E8E8E8]"
            >
              Accept
            </button>
          </div>

          {/* Manage panel: 3 live-linked preference rows + Save */}
          <div
            aria-hidden={!isManage}
            className={`absolute top-[46px] left-0 flex w-[256px] flex-col px-3.5 pb-3 transition-[opacity,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
              isManage
                ? "pointer-events-auto translate-y-0 opacity-100 delay-[55ms]"
                : "pointer-events-none translate-y-[6px] opacity-0 delay-0"
            }`}
          >
            <div className="flex flex-col gap-[6px] pt-0.5 pb-3">
              {/* Row 1: Essential (always active) */}
              <div className="flex h-[28px] items-center justify-between rounded-[9px] bg-[#242424] px-2.5">
                <span className="text-[11.5px] leading-none font-medium text-[#D4D4D4]">
                  Essential
                </span>
                <span className="inline-flex items-center gap-1 text-[10px] leading-none font-medium text-[#7E7E7E]">
                  <Lock className="h-[10px] w-[10px]" strokeWidth={2} aria-hidden="true" />
                  <span>Always on</span>
                </span>
              </div>

              {/* Row 2: Analytics -> Chip 2 */}
              <button
                type="button"
                role="switch"
                aria-checked={analytics}
                data-testid="cookie-toggle-analytics"
                disabled={!interactive || !isManage}
                tabIndex={interactive && isManage ? 0 : -1}
                onClick={(e) => {
                  if (!interactive || !isManage) return;
                  e.stopPropagation();
                  stopAutoDemo();
                  const next = !analytics;
                  setAnalytics(next);
                  setLiveMessage(`Analytics ${next ? "enabled" : "disabled"}`);
                }}
                className="flex h-[28px] w-full cursor-pointer items-center justify-between rounded-[9px] bg-[#242424] px-2.5 text-left transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-white/45 [@media(hover:hover)]:hover:bg-[#2A2A2A]"
              >
                <span className="text-[11.5px] leading-none font-medium text-[#E5E5E5]">
                  Analytics
                </span>
                <span
                  aria-hidden="true"
                  className="relative inline-flex h-[16px] w-[28px] items-center rounded-full p-[2px] transition-colors duration-180"
                  style={{ backgroundColor: analytics ? "#FAFAFA" : "#3A3A3A" }}
                >
                  <span
                    className="h-[12px] w-[12px] rounded-full transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
                    style={{
                      backgroundColor: analytics ? "#141414" : "#9A9A9A",
                      transform: analytics ? "translate3d(12px, 0, 0)" : "translate3d(0px, 0, 0)",
                    }}
                  />
                </span>
              </button>

              {/* Row 3: Preferences -> Chip 3 */}
              <button
                type="button"
                role="switch"
                aria-checked={preferences}
                data-testid="cookie-toggle-preferences"
                disabled={!interactive || !isManage}
                tabIndex={interactive && isManage ? 0 : -1}
                onClick={(e) => {
                  if (!interactive || !isManage) return;
                  e.stopPropagation();
                  stopAutoDemo();
                  const next = !preferences;
                  setPreferences(next);
                  setLiveMessage(`Preferences ${next ? "enabled" : "disabled"}`);
                }}
                className="flex h-[28px] w-full cursor-pointer items-center justify-between rounded-[9px] bg-[#242424] px-2.5 text-left transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-white/45 [@media(hover:hover)]:hover:bg-[#2A2A2A]"
              >
                <span className="text-[11.5px] leading-none font-medium text-[#E5E5E5]">
                  Preferences
                </span>
                <span
                  aria-hidden="true"
                  className="relative inline-flex h-[16px] w-[28px] items-center rounded-full p-[2px] transition-colors duration-180"
                  style={{ backgroundColor: preferences ? "#FAFAFA" : "#3A3A3A" }}
                >
                  <span
                    className="h-[12px] w-[12px] rounded-full transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
                    style={{
                      backgroundColor: preferences ? "#141414" : "#9A9A9A",
                      transform: preferences ? "translate3d(12px, 0, 0)" : "translate3d(0px, 0, 0)",
                    }}
                  />
                </span>
              </button>
            </div>

            <div className="flex items-center gap-[6px]">
              <button
                type="button"
                data-testid="cookie-back"
                disabled={!interactive || !isManage}
                tabIndex={interactive && isManage ? 0 : -1}
                onClick={(e) => {
                  if (!interactive || !isManage) return;
                  e.stopPropagation();
                  stopAutoDemo();
                  setPhase("banner");
                }}
                className="inline-flex h-[28px] cursor-pointer items-center justify-center rounded-[9px] bg-[#282828] px-3 text-[11px] leading-none font-medium text-[#C8C8C8] transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-white/45 [@media(hover:hover)]:hover:bg-[#323232] [@media(hover:hover)]:hover:text-white"
              >
                Back
              </button>
              <button
                type="button"
                data-testid="cookie-save"
                disabled={!interactive || !isManage}
                tabIndex={interactive && isManage ? 0 : -1}
                onClick={(e) => {
                  if (!interactive || !isManage) return;
                  e.stopPropagation();
                  stopAutoDemo();
                  savePreferences(analytics, preferences, { focusReset: e.detail === 0 });
                }}
                className="inline-flex h-[28px] flex-1 cursor-pointer items-center justify-center rounded-[9px] bg-[#FAFAFA] text-[11px] leading-none font-semibold text-[#141414] transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-white/60 [@media(hover:hover)]:hover:bg-[#E8E8E8]"
              >
                Save choices
              </button>
            </div>
          </div>
        </div>
      </div>

      <span role="status" aria-live="polite" aria-atomic="true" className="sr-only">
        {liveMessage}
      </span>
    </div>
  );
}
