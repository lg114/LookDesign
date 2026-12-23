"use client";

import React, {
  useCallback,
  useEffect,
  useId,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { Lock } from "lucide-react";

export interface CookiePreferences {
  essential: true;
  analytics: boolean;
  preferences: boolean;
}

export type CookieConsentPhase = "banner" | "manage" | "saved";

export interface CookieConsentPillHandle {
  setPhase: (phase: CookieConsentPhase) => void;
  setAnalytics: (next: boolean) => void;
  setPreferences: (next: boolean) => void;
  reset: () => void;
}

export interface CookieConsentLabels {
  bannerTitle: string;
  manageTitle: string;
  essentialTitle: string;
  essentialBadge: string;
  analyticsTitle: string;
  preferencesTitle: string;
  manageButton: string;
  essentialButton: string;
  acceptButton: string;
  backButton: string;
  saveButton: string;
  essentialOnly: string;
  formatSavedTitle: (enabledCount: number, totalCount: number) => string;
  formatManageSubtitle: (enabledCount: number, totalCount: number) => string;
  formatBannerSubtitle: (enabledCount: number, totalCount: number) => string;
}

export interface CookieConsentPillProps {
  /** Controlled visual phase (`"banner"` | `"manage"` | `"saved"`). */
  phase?: CookieConsentPhase;
  /** Initial uncontrolled visual phase (default `"banner"`). */
  defaultPhase?: CookieConsentPhase;
  onPhaseChange?: (phase: CookieConsentPhase) => void;
  /** Controlled analytics toggle state. */
  analytics?: boolean;
  defaultAnalytics?: boolean;
  onAnalyticsChange?: (enabled: boolean) => void;
  /** Controlled preferences toggle state. */
  preferences?: boolean;
  defaultPreferences?: boolean;
  onPreferencesChange?: (enabled: boolean) => void;
  /** Override UI copy for localization or custom terminology. */
  labels?: Partial<CookieConsentLabels>;
  /** Allow clicking the saved pill to reopen preferences (default `true`). */
  reopenable?: boolean;
  onSave?: (prefs: CookiePreferences) => void;
  disabled?: boolean;
  className?: string;
  ref?: React.Ref<CookieConsentPillHandle>;
}

const DEFAULT_LABELS: CookieConsentLabels = {
  bannerTitle: "Cookies",
  manageTitle: "Cookie settings",
  essentialTitle: "Essential",
  essentialBadge: "Always on",
  analyticsTitle: "Analytics",
  preferencesTitle: "Preferences",
  manageButton: "Manage",
  essentialButton: "Essential",
  acceptButton: "Accept",
  backButton: "Back",
  saveButton: "Save choices",
  essentialOnly: "Essential only",
  formatSavedTitle: (enabled, total) => `Saved · ${enabled} of ${total}`,
  formatManageSubtitle: (enabled, total) => `${enabled} of ${total} enabled`,
  formatBannerSubtitle: (enabled) => `Essential + ${enabled - 1} optional`,
};

const PHASE_DIMS: Record<CookieConsentPhase, { w: number; h: number; r: number }> = {
  banner: { w: 256, h: 92, r: 18 },
  manage: { w: 256, h: 188, r: 18 },
  saved: { w: 186, h: 46, r: 23 },
};

const MAX_STAGE_W = 256;
const MAX_STAGE_H = 188;

const SHELL_K = 330;
const SHELL_DAMP = 2 * Math.sqrt(SHELL_K) * 0.8;
const BITE_K = 480;
const BITE_DAMP = 2 * Math.sqrt(BITE_K) * 0.68;
const CHIP_K = 460;
const CHIP_DAMP = 2 * Math.sqrt(CHIP_K) * 0.64;
const CRUNCH_K = 520;
const CRUNCH_DAMP = 2 * Math.sqrt(CRUNCH_K) * 0.58;
const CRUMB_GRAVITY = 420;

const clamp = (v: number, min: number, max: number) => (v < min ? min : v > max ? max : v);
const stepDt = (now: number, lastTs: number) => (lastTs ? Math.min(0.032, (now - lastTs) / 1000) : 0.016);

const CRUMB_SEEDS = [
  { x: 21, y: 7, vx: 38, vy: -32, color: "#DCBA8B", size: 3.1 },
  { x: 24, y: 11, vx: 52, vy: -14, color: "#BA8E58", size: 2.5 },
  { x: 19, y: 5, vx: 22, vy: -46, color: "#52321D", size: 2.2 },
] as const;

const COOKIE_OUTER_PATH =
  "M14 2.2 C17.4 2.1, 20.6 3.5, 22.9 6.0 C25.1 8.4, 26.0 11.4, 25.6 14.7 C25.3 18.0, 23.8 21.1, 21.3 23.2 C18.7 25.3, 15.6 26.0, 12.4 25.7 C9.1 25.4, 6.2 23.8, 4.3 21.3 C2.4 18.7, 1.9 15.5, 2.4 12.2 C2.9 9.0, 4.5 6.0, 7.1 4.1 C9.3 2.6, 11.6 2.3, 14 2.2 Z";
const COOKIE_INNER_PATH =
  "M14 3.9 C16.9 3.8, 19.6 5.0, 21.5 7.1 C23.4 9.1, 24.2 11.8, 23.9 14.5 C23.6 17.3, 22.3 19.9, 20.2 21.7 C18.0 23.5, 15.3 24.1, 12.6 23.8 C9.8 23.6, 7.3 22.2, 5.7 20.1 C4.1 17.9, 3.7 15.2, 4.1 12.4 C4.5 9.7, 5.9 7.2, 8.1 5.6 C10.0 4.3, 11.9 4.0, 14 3.9 Z";

export function CookieConsentPill({
  phase: controlledPhase,
  defaultPhase = "banner",
  onPhaseChange,
  analytics: controlledAnalytics,
  defaultAnalytics = true,
  onAnalyticsChange,
  preferences: controlledPreferences,
  defaultPreferences = true,
  onPreferencesChange,
  labels,
  reopenable = true,
  onSave,
  disabled = false,
  className = "",
  ref,
}: CookieConsentPillProps) {
  const biteMaskId = useId();
  const [internalPhase, setInternalPhase] = useState<CookieConsentPhase>(defaultPhase);
  const [internalAnalytics, setInternalAnalytics] = useState(defaultAnalytics);
  const [internalPreferences, setInternalPreferences] = useState(defaultPreferences);
  const phase = controlledPhase ?? internalPhase;
  const analytics = controlledAnalytics ?? internalAnalytics;
  const preferences = controlledPreferences ?? internalPreferences;
  const [stageScale, setStageScale] = useState(1);
  const [reducedMotion, setReducedMotion] = useState(false);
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

  const reducedRef = useRef(false);
  const onSaveRef = useRef(onSave);
  const onPhaseChangeRef = useRef(onPhaseChange);
  const onAnalyticsChangeRef = useRef(onAnalyticsChange);
  const onPreferencesChangeRef = useRef(onPreferencesChange);
  const wakeRef = useRef<() => void>(() => {});

  const initialDims = PHASE_DIMS[phase];
  const phys = useRef({
    w: initialDims.w,
    wVel: 0,
    wTarget: initialDims.w,
    h: initialDims.h,
    hVel: 0,
    hTarget: initialDims.h,
    r: initialDims.r,
    rVel: 0,
    rTarget: initialDims.r,
    bite: phase === "saved" ? 1 : 0,
    biteVel: 0,
    biteTarget: phase === "saved" ? 1 : 0,
    crunchScale: 1,
    crunchScaleVel: 0,
    crunchRot: 0,
    crunchRotVel: 0,
    chip2: analytics ? 1 : 0,
    chip2Vel: 0,
    chip2Target: analytics ? 1 : 0,
    chip3: preferences ? 1 : 0,
    chip3Vel: 0,
    chip3Target: preferences ? 1 : 0,
  });

  const crumbsRef = useRef(
    CRUMB_SEEDS.map((s) => ({ active: false, x: s.x, y: s.y, vx: 0, vy: 0, op: 0 }))
  );

  useEffect(() => {
    onSaveRef.current = onSave;
    onPhaseChangeRef.current = onPhaseChange;
    onAnalyticsChangeRef.current = onAnalyticsChange;
    onPreferencesChangeRef.current = onPreferencesChange;
  }, [onSave, onPhaseChange, onAnalyticsChange, onPreferencesChange]);

  const updatePhase = useCallback(
    (next: CookieConsentPhase) => {
      if (controlledPhase === undefined) setInternalPhase(next);
      onPhaseChangeRef.current?.(next);
    },
    [controlledPhase]
  );

  const updateAnalytics = useCallback(
    (next: boolean) => {
      if (controlledAnalytics === undefined) setInternalAnalytics(next);
      onAnalyticsChangeRef.current?.(next);
    },
    [controlledAnalytics]
  );

  const updatePreferences = useCallback(
    (next: boolean) => {
      if (controlledPreferences === undefined) setInternalPreferences(next);
      onPreferencesChangeRef.current?.(next);
    },
    [controlledPreferences]
  );

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReducedMotion(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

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
    biteCircleARef.current?.setAttribute("r", (bite * 4.7).toFixed(2));
    biteCircleBRef.current?.setAttribute("r", (bite * 4.0).toFixed(2));
    biteCircleCRef.current?.setAttribute("r", (bite * 3.3).toFixed(2));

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
      el.style.transform = `translate(${c.x.toFixed(2)}px, ${c.y.toFixed(2)}px)`;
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
      crumbs[i] = { active: true, x: seed.x, y: seed.y, vx: seed.vx, vy: seed.vy, op: 1 };
    }
  }, []);

  useLayoutEffect(() => {
    paintVisuals();
  }, [paintVisuals]);

  useEffect(() => {
    reducedRef.current = reducedMotion;
    if (reducedMotion) snapAllToTargets();
  }, [reducedMotion, snapAllToTargets]);

  useEffect(() => {
    if (disabled) setLiveMessage("");
  }, [disabled]);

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
        if (Math.abs(target - nextVal) < posEps && Math.abs(nextVel) < velEps) return [target, 0];
        active = true;
        return [nextVal, nextVel];
      };

      [p.w, p.wVel] = step(p.w, p.wVel, p.wTarget, SHELL_K, SHELL_DAMP, 0.08, 0.5);
      [p.h, p.hVel] = step(p.h, p.hVel, p.hTarget, SHELL_K, SHELL_DAMP, 0.08, 0.5);
      [p.r, p.rVel] = step(p.r, p.rVel, p.rTarget, SHELL_K, SHELL_DAMP, 0.06, 0.3);
      [p.bite, p.biteVel] = step(p.bite, p.biteVel, p.biteTarget, BITE_K, BITE_DAMP, 0.002, 0.02);
      [p.crunchScale, p.crunchScaleVel] = step(p.crunchScale, p.crunchScaleVel, 1, CRUNCH_K, CRUNCH_DAMP, 0.001, 0.01);
      [p.crunchRot, p.crunchRotVel] = step(p.crunchRot, p.crunchRotVel, 0, CRUNCH_K, CRUNCH_DAMP, 0.05, 0.4);
      [p.chip2, p.chip2Vel] = step(p.chip2, p.chip2Vel, p.chip2Target, CHIP_K, CHIP_DAMP, 0.002, 0.015);
      [p.chip3, p.chip3Vel] = step(p.chip3, p.chip3Vel, p.chip3Target, CHIP_K, CHIP_DAMP, 0.002, 0.015);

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
      if (active) rafId = requestAnimationFrame(tick);
      else lastTs = 0;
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

  useImperativeHandle(
    ref,
    () => ({
      setPhase: (next: CookieConsentPhase) => updatePhase(next),
      setAnalytics: (next: boolean) => updateAnalytics(next),
      setPreferences: (next: boolean) => updatePreferences(next),
      reset: () => {
        updatePhase(defaultPhase);
        updateAnalytics(defaultAnalytics);
        updatePreferences(defaultPreferences);
      },
    }),
    [defaultPhase, defaultAnalytics, defaultPreferences, updatePhase, updateAnalytics, updatePreferences]
  );

  const text: CookieConsentLabels = labels ? { ...DEFAULT_LABELS, ...labels } : DEFAULT_LABELS;
  const enabledCount = 1 + (analytics ? 1 : 0) + (preferences ? 1 : 0);
  const isBanner = phase === "banner";
  const isManage = phase === "manage";
  const isSaved = phase === "saved";

  const headerTitle = isSaved
    ? enabledCount === 1
      ? text.essentialOnly
      : text.formatSavedTitle(enabledCount, 3)
    : isManage
      ? text.manageTitle
      : text.bannerTitle;

  const headerSub = isManage
    ? text.formatManageSubtitle(enabledCount, 3)
    : enabledCount === 1
      ? text.essentialOnly
      : text.formatBannerSubtitle(enabledCount, 3);

  const savePreferences = (
    nextAnalytics: boolean,
    nextPreferences: boolean,
    { focusReset = false } = {}
  ) => {
    updateAnalytics(nextAnalytics);
    updatePreferences(nextPreferences);
    updatePhase("saved");
    onSaveRef.current?.({ essential: true, analytics: nextAnalytics, preferences: nextPreferences });
    const count = 1 + (nextAnalytics ? 1 : 0) + (nextPreferences ? 1 : 0);
    setLiveMessage(
      count === 1 ? "Cookie preferences saved: essential only" : `Cookie preferences saved: ${count} of 3 enabled`
    );
    if (focusReset && reopenable) {
      requestAnimationFrame(() => resetBtnRef.current?.focus());
    }
  };

  const optionalRows = [
    {
      key: "analytics",
      testId: "cookie-toggle-analytics",
      label: text.analyticsTitle,
      checked: analytics,
      onToggle: () => {
        const next = !analytics;
        updateAnalytics(next);
        setLiveMessage(`${text.analyticsTitle} ${next ? "enabled" : "disabled"}`);
      },
    },
    {
      key: "preferences",
      testId: "cookie-toggle-preferences",
      label: text.preferencesTitle,
      checked: preferences,
      onToggle: () => {
        const next = !preferences;
        updatePreferences(next);
        setLiveMessage(`${text.preferencesTitle} ${next ? "enabled" : "disabled"}`);
      },
    },
  ] as const;

  return (
    <div
      ref={containerRef}
      className={`relative flex h-full w-full items-center justify-center overflow-hidden px-3 py-2 select-none ${className}`}
    >
      <div
        className="relative flex items-center justify-center"
        style={
          stageScale < 1
            ? { transform: `scale(${stageScale.toFixed(4)})`, transformOrigin: "center center" }
            : undefined
        }
      >
        <div
          ref={shellRef}
          data-testid="cookie-consent-pill"
          data-phase={phase}
          data-enabled-count={enabledCount}
          className="relative h-[92px] w-[256px] overflow-hidden rounded-[18px] bg-[#F4F4F4] dark:bg-[#1E1E1E]"
        >
          <button
            ref={resetBtnRef}
            type="button"
            data-testid="cookie-reopen"
            aria-label={`${headerTitle}. Click to change cookie preferences.`}
            disabled={disabled || !isSaved || !reopenable}
            tabIndex={!disabled && isSaved && reopenable ? 0 : -1}
            onClick={(e) => {
              if (disabled || !isSaved || !reopenable) return;
              e.stopPropagation();
              updatePhase("banner");
              setLiveMessage("Cookie preferences reopened");
              if (e.detail === 0) {
                requestAnimationFrame(() => manageBtnRef.current?.focus());
              }
            }}
            className={`absolute inset-0 z-30 rounded-[inherit] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-black/35 dark:focus-visible:outline-white/45 ${
              !disabled && isSaved && reopenable
                ? "cursor-pointer transition-colors duration-150 [@media(hover:hover)]:hover:bg-black/[0.03] dark:[@media(hover:hover)]:hover:bg-white/[0.03]"
                : "pointer-events-none"
            }`}
          />

          <div className="relative z-10 flex h-[46px] w-full items-center gap-2.5 px-3.5">
            <div className="relative flex h-[28px] w-[28px] shrink-0 items-center justify-center">
              <svg
                ref={cookieSvgRef}
                viewBox="0 0 28 28"
                className="h-[28px] w-[28px] overflow-visible"
                aria-hidden="true"
              >
                <defs>
                  <mask id={biteMaskId}>
                    <rect x="0" y="0" width="28" height="28" fill="#ffffff" />
                    <circle ref={biteCircleARef} cx="21.4" cy="5.0" r="0" fill="#000000" />
                    <circle ref={biteCircleBRef} cx="24.4" cy="8.8" r="0" fill="#000000" />
                    <circle ref={biteCircleCRef} cx="25.2" cy="13.0" r="0" fill="#000000" />
                  </mask>
                </defs>

                <g mask={`url(#${biteMaskId})`}>
                  <path d={COOKIE_OUTER_PATH} fill="#B88B56" />
                  <path d={COOKIE_INNER_PATH} fill="#DCBA8B" />
                  <circle cx="15.2" cy="13.2" r="0.85" fill="#C49A67" />
                  <circle cx="8.2" cy="13.6" r="0.7" fill="#C49A67" />
                  <circle cx="14.2" cy="21.6" r="0.75" fill="#C49A67" />

                  <rect
                    x="7.6"
                    y="15.2"
                    width="4.2"
                    height="3.6"
                    rx="1.5"
                    fill="#3B2314"
                    transform="rotate(-14 9.7 17)"
                  />

                  <g ref={chip2Ref} style={{ transformBox: "fill-box", transformOrigin: "center" }}>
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

                  <g ref={chip3Ref} style={{ transformBox: "fill-box", transformOrigin: "center" }}>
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

              {CRUMB_SEEDS.map((seed, idx) => (
                <span
                  key={idx}
                  ref={(el) => {
                    crumbRefs.current[idx] = el;
                  }}
                  aria-hidden="true"
                  className="pointer-events-none absolute top-0 left-0 rounded-[40%] opacity-0"
                  style={{
                    width: `${seed.size}px`,
                    height: `${seed.size}px`,
                    backgroundColor: seed.color,
                  }}
                />
              ))}
            </div>

            <div className="flex min-w-0 flex-1 flex-col">
              <span className="truncate text-[12.5px] leading-[1.2] font-semibold tracking-[-0.015em] text-[#141414] dark:text-[#F5F5F5]">
                {headerTitle}
              </span>
              {!isSaved ? (
                <span className="mt-[2px] truncate text-[10.5px] leading-[1.15] font-normal text-[#6E6E6E] tabular-nums dark:text-[#858585]">
                  {headerSub}
                </span>
              ) : null}
            </div>
          </div>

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
              disabled={disabled || !isBanner}
              tabIndex={!disabled && isBanner ? 0 : -1}
              onClick={(e) => {
                if (disabled || !isBanner) return;
                e.stopPropagation();
                updatePhase("manage");
                setLiveMessage("Opened cookie settings");
              }}
              className={`inline-flex h-[28px] flex-1 items-center justify-center rounded-[9px] bg-[#E8E8E8] text-[11px] leading-none font-medium text-[#333333] transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-black/35 [@media(hover:hover)]:hover:bg-[#DCDCDC] [@media(hover:hover)]:hover:text-[#141414] dark:bg-[#282828] dark:text-[#D0D0D0] dark:focus-visible:outline-white/45 dark:[@media(hover:hover)]:hover:bg-[#323232] dark:[@media(hover:hover)]:hover:text-white ${
                disabled ? "pointer-events-none" : "cursor-pointer"
              }`}
            >
              {text.manageButton}
            </button>
            <button
              type="button"
              data-testid="cookie-essential"
              disabled={disabled || !isBanner}
              tabIndex={!disabled && isBanner ? 0 : -1}
              onClick={(e) => {
                if (disabled || !isBanner) return;
                e.stopPropagation();
                savePreferences(false, false, { focusReset: e.detail === 0 });
              }}
              className={`inline-flex h-[28px] flex-1 items-center justify-center rounded-[9px] bg-[#E8E8E8] text-[11px] leading-none font-medium text-[#333333] transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-black/35 [@media(hover:hover)]:hover:bg-[#DCDCDC] [@media(hover:hover)]:hover:text-[#141414] dark:bg-[#282828] dark:text-[#D0D0D0] dark:focus-visible:outline-white/45 dark:[@media(hover:hover)]:hover:bg-[#323232] dark:[@media(hover:hover)]:hover:text-white ${
                disabled ? "pointer-events-none" : "cursor-pointer"
              }`}
            >
              {text.essentialButton}
            </button>
            <button
              type="button"
              data-testid="cookie-accept"
              disabled={disabled || !isBanner}
              tabIndex={!disabled && isBanner ? 0 : -1}
              onClick={(e) => {
                if (disabled || !isBanner) return;
                e.stopPropagation();
                savePreferences(true, true, { focusReset: e.detail === 0 });
              }}
              className={`inline-flex h-[28px] flex-1 items-center justify-center rounded-[9px] bg-[#141414] text-[11px] leading-none font-semibold text-white transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-black/45 [@media(hover:hover)]:hover:bg-[#262626] dark:bg-[#FAFAFA] dark:text-[#141414] dark:focus-visible:outline-white/60 dark:[@media(hover:hover)]:hover:bg-[#E8E8E8] ${
                disabled ? "pointer-events-none" : "cursor-pointer"
              }`}
            >
              {text.acceptButton}
            </button>
          </div>

          <div
            aria-hidden={!isManage}
            className={`absolute top-[46px] left-0 flex w-[256px] flex-col px-3.5 pb-3 transition-[opacity,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
              isManage
                ? "pointer-events-auto translate-y-0 opacity-100 delay-[55ms]"
                : "pointer-events-none translate-y-[6px] opacity-0 delay-0"
            }`}
          >
            <div className="flex flex-col gap-[6px] pt-0.5 pb-3">
              <div className="flex h-[28px] items-center justify-between rounded-[9px] bg-[#EAEAEA] px-2.5 dark:bg-[#242424]">
                <span className="text-[11.5px] leading-none font-medium text-[#333333] dark:text-[#D4D4D4]">
                  {text.essentialTitle}
                </span>
                <span className="inline-flex items-center gap-1 text-[10px] leading-none font-medium text-[#737373] dark:text-[#7E7E7E]">
                  <Lock className="h-[10px] w-[10px]" strokeWidth={2} aria-hidden="true" />
                  <span>{text.essentialBadge}</span>
                </span>
              </div>

              {optionalRows.map((row) => (
                <button
                  key={row.key}
                  type="button"
                  role="switch"
                  aria-checked={row.checked}
                  data-testid={row.testId}
                  disabled={disabled || !isManage}
                  tabIndex={!disabled && isManage ? 0 : -1}
                  onClick={(e) => {
                    if (disabled || !isManage) return;
                    e.stopPropagation();
                    row.onToggle();
                  }}
                  className={`flex h-[28px] w-full items-center justify-between rounded-[9px] bg-[#EAEAEA] px-2.5 text-left transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-black/35 [@media(hover:hover)]:hover:bg-[#E2E2E2] dark:bg-[#242424] dark:focus-visible:outline-white/45 dark:[@media(hover:hover)]:hover:bg-[#2A2A2A] ${
                    disabled ? "pointer-events-none" : "cursor-pointer"
                  }`}
                >
                  <span className="text-[11.5px] leading-none font-medium text-[#1A1A1A] dark:text-[#E5E5E5]">
                    {row.label}
                  </span>
                  <span
                    aria-hidden="true"
                    className={`relative inline-flex h-[16px] w-[28px] items-center rounded-full p-[2px] transition-colors duration-180 ${
                      row.checked
                        ? "bg-[#141414] dark:bg-[#FAFAFA]"
                        : "bg-[#CCCCCC] dark:bg-[#3A3A3A]"
                    }`}
                  >
                    <span
                      className={`h-[12px] w-[12px] rounded-full transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
                        row.checked
                          ? "bg-white dark:bg-[#141414]"
                          : "bg-white dark:bg-[#9A9A9A]"
                      }`}
                      style={{
                        transform: row.checked ? "translate(12px, 0)" : "translate(0px, 0)",
                      }}
                    />
                  </span>
                </button>
              ))}
            </div>

            <div className="flex items-center gap-[6px]">
              <button
                type="button"
                data-testid="cookie-back"
                disabled={disabled || !isManage}
                tabIndex={!disabled && isManage ? 0 : -1}
                onClick={(e) => {
                  if (disabled || !isManage) return;
                  e.stopPropagation();
                  updatePhase("banner");
                }}
                className={`inline-flex h-[28px] items-center justify-center rounded-[9px] bg-[#E8E8E8] px-3 text-[11px] leading-none font-medium text-[#3A3A3A] transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-black/35 [@media(hover:hover)]:hover:bg-[#DCDCDC] [@media(hover:hover)]:hover:text-[#141414] dark:bg-[#282828] dark:text-[#C8C8C8] dark:focus-visible:outline-white/45 dark:[@media(hover:hover)]:hover:bg-[#323232] dark:[@media(hover:hover)]:hover:text-white ${
                  disabled ? "pointer-events-none" : "cursor-pointer"
                }`}
              >
                {text.backButton}
              </button>
              <button
                type="button"
                data-testid="cookie-save"
                disabled={disabled || !isManage}
                tabIndex={!disabled && isManage ? 0 : -1}
                onClick={(e) => {
                  if (disabled || !isManage) return;
                  e.stopPropagation();
                  savePreferences(analytics, preferences, { focusReset: e.detail === 0 });
                }}
                className={`inline-flex h-[28px] flex-1 items-center justify-center rounded-[9px] bg-[#141414] text-[11px] leading-none font-semibold text-white transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-black/45 [@media(hover:hover)]:hover:bg-[#262626] dark:bg-[#FAFAFA] dark:text-[#141414] dark:focus-visible:outline-white/60 dark:[@media(hover:hover)]:hover:bg-[#E8E8E8] ${
                  disabled ? "pointer-events-none" : "cursor-pointer"
                }`}
              >
                {text.saveButton}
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
