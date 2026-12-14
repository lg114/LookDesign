import type { SpecimenDocs } from "@/specimens/types";

export const docs: SpecimenDocs = {
  prompt: `Build a standalone restrained monochrome Theme Eclipse Toggle button pairing a continuous geometric SVG sun-to-moon eclipse morph (with hover anticipation and micro-staggered radial rays) and an edge-start, rapid-click-interruptible concentric radial reveal between pure dark and pure light themes. Every SVG coordinate, neutral color token, micro-shadow, and timing curve below matches the live demo verbatim — zero extra CSS keyframes required; adapt colors only if I explicitly ask to match a different theme.

0. Start from what exists
- Inspect my project's stack (framework, CSS setup, existing dark/light theme provider or CSS class toggle, theme tokens, and reduced-motion preferences) and summarize briefly what you found.
- Before editing, ask me one at a time (marking the recommended option): (a) whether clicking should drive my app's whole-page theme via View Transitions API (with fallback) or stay scoped to a container, (b) whether to keep the exact pure-neutral monochrome styling (#141414 canvas / #222222 button dark ↔ #EAEAEA canvas / #FFFFFF button light) or bind to my existing theme tokens, and (c) button size (default 56×56px showcase or compact 36–40px header button). Wait for my go-ahead.

1. Visual & Material Tokens (strictly neutral R = G = B, tactile monochrome disc with restrained inner highlight & grounded micro-shadow, zero decorative chrome)
- Dark surface: #141414 canvas, #222222 disc button with subtle top highlight + hairline inner rim + grounded contact shadow (inset 0 1px 0 rgba(255,255,255,0.09), inset 0 0 0 1px rgba(255,255,255,0.07), 0 1px 2px rgba(0,0,0,0.45), 0 6px 16px rgba(0,0,0,0.32)), hover #2B2B2B with slightly lifted shadow on hover-capable devices, active seated shadow, #FAFAFA icon, focus-visible 2px outline-white/40 outline-offset-4.
- Light surface: #EAEAEA canvas, #FFFFFF disc button with hairline inner rim + top specular edge + grounded micro-shadow (inset 0 0 0 1px rgba(0,0,0,0.06), inset 0 1px 0 rgba(255,255,255,0.9), 0 1px 2px rgba(0,0,0,0.08), 0 4px 12px rgba(0,0,0,0.06)), hover #F5F5F5 with slightly lifted shadow on hover-capable devices, active seated shadow, #111111 icon, focus-visible 2px outline-black/40 outline-offset-4.
- Button geometry: 56×56px rounded-full (active:scale-[0.91], transition-[background-color,color,box-shadow,transform] 260ms cubic-bezier(0.22, 1, 0.36, 1)). Place the focusable button on z-10 above any clipped backdrop layer so its focus-visible outline is never clipped.

2. Continuous Geometric Eclipse SVG Morph + Hover Anticipation (single 24×24 SVG, unique useId() mask)
- Non-touch desktop hover anticipation (ignore e.pointerType === "touch"):
  - Whole SVG rotation (480ms cubic-bezier(0.22, 1, 0.36, 1)): Dark -16deg (hover -6deg) ↔ Light 0deg (hover +15deg).
  - Mask <circle cx="16.8" cy="7.2" r="6.2" fill="black"> inside <mask>: translates (0, 0) in dark mode (hover (0.9px, -0.9px)) to carve a crisp crescent, and translates (10px, -10px) in light mode to uncover the full disc (480ms).
  - Central disc <circle cx="12" cy="12" r="7.4" fill="currentColor" mask="url(#...)">: Dark scale(1) (pressed 0.94) ↔ Light scale(0.58) (hover 0.61, pressed 0.54) over 460ms around transformOrigin "12px 12px".
- 8 staggered radial rays (each inside <g transform="rotate(deg 12 12)"> with <line x1="12" y1="2.2" x2="12" y2="4.1" />, strokeWidth="1.75", strokeLinecap="round", transformOrigin "12px 3.15px"):
  - Light (bloom): opacity 1, translateY(0px) scaleY(1) (hover translateY(-0.55px)), staggered clockwise by 14ms per ray (opacity 240ms delay 55+idx*14ms, transform 380ms delay 45+idx*14ms, cubic-bezier(0.22, 1, 0.36, 1)).
  - Dark (collapse): opacity 0, translateY(4.2px) scaleY(0.35), collapsing swiftly inward behind the disc (150ms opacity, 260ms transform, 0ms delay).

3. Edge-Start Interruptible Concentric Reveal & Reduced Motion
- Scoped container mode (zero external CSS keyframes): render ONE single #EAEAEA <rect> masked by ONE single SVG <mask> (viewBox="0 0 100 100", preserveAspectRatio="xMidYMid slice"):
  - Keep baseLight and active waves in one atomic state ({ baseLight, waves }); mask base <rect> uses fill={baseLight ? "white" : "black"}.
  - Append each click's wave { id, toLight, startTs } up to 4 concurrent waves; if the queue exceeds 4, evict the oldest wave(s) and atomically advance baseLight to the evicted wave's toLight so the outer surface never jumps or flashes.
  - Omit the JSX r attribute on <circle cx="50" cy="50" fill={wave.toLight ? "white" : "black"}> and initialize r via ref only when !el.hasAttribute("r") so React re-renders during rapid clicks never reset in-flight wave radii back to 6.2.
  - Drive all active circles with ONE single demand-driven rAF loop (kept alive across rapid wave appends without tearing down/recreating the loop, synced via useEffect with zero render-phase ref writes) from r = 6.2 (right at the 56px button edge — zero hidden dead-zone delay) to r = 76 using easeOutExpo over 520ms. Unmounting the SVG when settled dark guarantees zero white corner bleed.
- Full-page theme mode: wrap the theme class update in document.startViewTransition when available and animate ::view-transition-new(root) from circle(28px at x y) (button radius) to circle(maxRadius at x y).
- Under prefers-reduced-motion: reduce, disable SVG transitions (motion-reduce:!transition-none) and swap baseLight instantaneously.

4. Check
- Clicking immediately launches the ripple from the button edge on frame 1, rapid multi-clicking produces smooth concentric rings with zero mid-flight shrink, frame drop, or outer-surface flash, desktop hovering gives crisp moon/sun anticipation and restrained disc lift, 8 rays bloom radially with subtle clockwise stagger, and reduced motion swaps instantaneously.`,
  code: `"use client";

import React, { useCallback, useEffect, useId, useRef, useState } from "react";

const RAY_ANGLES = [0, 45, 90, 135, 180, 225, 270, 315] as const;

const WAVE_START_R = 6.2;
const WAVE_END_R = 76;
const WAVE_DURATION_MS = 520;
const MAX_CONCURRENT_WAVES = 4;

interface RadialWave {
  id: number;
  toLight: boolean;
  startTs: number;
}

interface SurfaceState {
  baseLight: boolean;
  waves: RadialWave[];
}

function easeOutExpo(t: number): number {
  return t >= 1 ? 1 : 1 - Math.pow(2, -10 * t);
}

function computeWaveRadius(startTs: number, now: number): number {
  const t = Math.max(0, Math.min(1, (now - startTs) / WAVE_DURATION_MS));
  return WAVE_START_R + (WAVE_END_R - WAVE_START_R) * easeOutExpo(t);
}

export interface ThemeEclipseToggleProps {
  /** Controlled light/dark state (true = light mode, false = dark mode) */
  isLight?: boolean;
  defaultLight?: boolean;
  /** Enable full-page View Transitions circular reveal starting from the button edge */
  viewTransition?: boolean;
  onChange?: (nextIsLight: boolean) => void;
  className?: string;
}

export function ThemeEclipseToggle({
  isLight: controlledLight,
  defaultLight = false,
  viewTransition = false,
  onChange,
  className = "",
}: ThemeEclipseToggleProps) {
  const [internalLight, setInternalLight] = useState(defaultLight);
  const [isHovered, setIsHovered] = useState(false);
  const [isPressed, setIsPressed] = useState(false);
  const isLight = controlledLight !== undefined ? controlledLight : internalLight;
  const maskId = useId();

  const handleToggle = useCallback(
    (e: React.MouseEvent<HTMLButtonElement>) => {
      const next = !isLight;
      const commit = () => {
        if (controlledLight === undefined) setInternalLight(next);
        onChange?.(next);
      };

      const doc = document as Document & {
        startViewTransition?: (cb: () => void) => { ready: Promise<void> };
      };
      const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

      if (!viewTransition || reduced || typeof doc.startViewTransition !== "function") {
        commit();
        return;
      }

      const rect = e.currentTarget.getBoundingClientRect();
      const x = rect.left + rect.width / 2;
      const y = rect.top + rect.height / 2;
      const startR = rect.width / 2;
      const maxR = Math.hypot(
        Math.max(x, window.innerWidth - x),
        Math.max(y, window.innerHeight - y)
      );

      const transition = doc.startViewTransition(commit);
      transition.ready
        .then(() => {
          document.documentElement.animate(
            {
              clipPath: [\`circle(\${startR}px at \${x}px \${y}px)\`, \`circle(\${maxR}px at \${x}px \${y}px)\`],
            },
            {
              duration: 560,
              easing: "cubic-bezier(0.22, 1, 0.36, 1)",
              pseudoElement: "::view-transition-new(root)",
            }
          );
        })
        .catch(() => {});
    },
    [controlledLight, isLight, onChange, viewTransition]
  );

  const svgRotate = isLight
    ? isHovered ? 15 : 0
    : isHovered ? -6 : -16;

  const maskTranslate = isLight
    ? "translate3d(10px, -10px, 0)"
    : isHovered
      ? "translate3d(0.9px, -0.9px, 0)"
      : "translate3d(0px, 0px, 0)";

  const discScale = isLight
    ? isPressed ? 0.54 : isHovered ? 0.61 : 0.58
    : isPressed ? 0.94 : 1;

  return (
    <button
      type="button"
      aria-pressed={isLight}
      aria-label={isLight ? "Switch to dark mode" : "Switch to light mode"}
      onPointerEnter={(e) => {
        if (e.pointerType !== "touch") setIsHovered(true);
      }}
      onPointerLeave={(e) => {
        if (e.pointerType !== "touch") {
          setIsHovered(false);
          setIsPressed(false);
        }
      }}
      onPointerDown={() => setIsPressed(true)}
      onPointerUp={() => setIsPressed(false)}
      onPointerCancel={() => setIsPressed(false)}
      onClick={(e) => {
        setIsPressed(false);
        handleToggle(e);
      }}
      className={\`relative z-10 inline-flex h-[56px] w-[56px] shrink-0 cursor-pointer items-center justify-center rounded-full select-none transition-[background-color,color,box-shadow,transform] duration-260 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.91] motion-reduce:transition-none \${
        isLight
          ? "bg-[#FFFFFF] text-[#111111] shadow-[inset_0_0_0_1px_rgba(0,0,0,0.06),inset_0_1px_0_rgba(255,255,255,0.9),0_1px_2px_rgba(0,0,0,0.08),0_4px_12px_rgba(0,0,0,0.06)] [@media(hover:hover)]:hover:bg-[#F5F5F5] [@media(hover:hover)]:hover:shadow-[inset_0_0_0_1px_rgba(0,0,0,0.08),inset_0_1px_0_rgba(255,255,255,0.85),0_2px_4px_rgba(0,0,0,0.09),0_6px_14px_rgba(0,0,0,0.07)] active:shadow-[inset_0_0_0_1px_rgba(0,0,0,0.08),0_1px_1px_rgba(0,0,0,0.08)] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-black/40"
          : "bg-[#222222] text-[#FAFAFA] shadow-[inset_0_1px_0_rgba(255,255,255,0.09),inset_0_0_0_1px_rgba(255,255,255,0.07),0_1px_2px_rgba(0,0,0,0.45),0_6px_16px_rgba(0,0,0,0.32)] [@media(hover:hover)]:hover:bg-[#2B2B2B] [@media(hover:hover)]:hover:shadow-[inset_0_1px_0_rgba(255,255,255,0.12),inset_0_0_0_1px_rgba(255,255,255,0.09),0_2px_4px_rgba(0,0,0,0.5),0_8px_18px_rgba(0,0,0,0.36)] active:shadow-[inset_0_1px_0_rgba(255,255,255,0.06),inset_0_0_0_1px_rgba(255,255,255,0.06),0_1px_2px_rgba(0,0,0,0.45)] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white/40"
      } \${className}\`}
    >
      <svg
        viewBox="0 0 24 24"
        fill="none"
        aria-hidden="true"
        className="h-[22px] w-[22px] overflow-visible motion-reduce:!transition-none"
        style={{
          transform: \`rotate(\${svgRotate}deg)\`,
          transition: "transform 480ms cubic-bezier(0.22, 1, 0.36, 1)",
        }}
      >
        <defs>
          <mask id={maskId}>
            <rect x="0" y="0" width="24" height="24" fill="white" />
            <circle
              cx="16.8"
              cy="7.2"
              r="6.2"
              fill="black"
              className="motion-reduce:!transition-none"
              style={{
                transform: maskTranslate,
                transition: "transform 480ms cubic-bezier(0.22, 1, 0.36, 1)",
              }}
            />
          </mask>
        </defs>

        <circle
          cx="12"
          cy="12"
          r="7.4"
          fill="currentColor"
          mask={\`url(#\${maskId})\`}
          className="motion-reduce:!transition-none"
          style={{
            transformOrigin: "12px 12px",
            transform: \`scale(\${discScale})\`,
            transition: "transform 460ms cubic-bezier(0.22, 1, 0.36, 1)",
          }}
        />

        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round">
          {RAY_ANGLES.map((deg, idx) => (
            <g key={deg} transform={\`rotate(\${deg} 12 12)\`}>
              <line
                x1="12"
                y1="2.2"
                x2="12"
                y2="4.1"
                className="motion-reduce:!transition-none"
                style={{
                  transformOrigin: "12px 3.15px",
                  opacity: isLight ? 1 : 0,
                  transform: isLight
                    ? \`translateY(\${isHovered ? "-0.55px" : "0px"}) scaleY(1)\`
                    : "translateY(4.2px) scaleY(0.35)",
                  transition: isLight
                    ? \`opacity 240ms cubic-bezier(0.22, 1, 0.36, 1) \${55 + idx * 14}ms, transform 380ms cubic-bezier(0.22, 1, 0.36, 1) \${45 + idx * 14}ms\`
                    : "opacity 150ms ease-out 0ms, transform 260ms cubic-bezier(0.32, 0.72, 0, 1) 0ms",
                }}
              />
            </g>
          ))}
        </g>
      </svg>
    </button>
  );
}

/** Optional scoped-stage demo matching the LookDesign card (edge-start, rapid-click-interruptible concentric waves) */
export function ThemeEclipseStageDemo() {
  const [isLight, setIsLight] = useState(false);
  const [surface, setSurface] = useState<SurfaceState>({ baseLight: false, waves: [] });
  const revealMaskId = useId();
  const nextIdRef = useRef(1);
  const wavesRef = useRef<RadialWave[]>([]);
  const rafIdRef = useRef(0);
  const circleRefs = useRef(new Map<number, SVGCircleElement>());

  const runWaveLoop = useCallback(() => {
    if (rafIdRef.current !== 0) return;

    const tick = (now: number) => {
      const current = wavesRef.current;
      if (current.length === 0) {
        rafIdRef.current = 0;
        return;
      }

      let latestDone: RadialWave | null = null;
      for (const wave of current) {
        const t = Math.max(0, Math.min(1, (now - wave.startTs) / WAVE_DURATION_MS));
        const r = WAVE_START_R + (WAVE_END_R - WAVE_START_R) * easeOutExpo(t);
        circleRefs.current.get(wave.id)?.setAttribute("r", r.toFixed(2));
        if (t >= 1) latestDone = wave;
      }

      if (latestDone) {
        const doneId = latestDone.id;
        const doneLight = latestDone.toLight;
        const remaining = current.filter((w) => w.id > doneId);
        wavesRef.current = remaining;
        setSurface((prev) => {
          const hasOlder = prev.waves.some((w) => w.id <= doneId);
          return hasOlder
            ? { baseLight: doneLight, waves: prev.waves.filter((w) => w.id > doneId) }
            : prev;
        });
        if (remaining.length === 0) {
          rafIdRef.current = 0;
          return;
        }
      }

      rafIdRef.current = requestAnimationFrame(tick);
    };

    rafIdRef.current = requestAnimationFrame(tick);
  }, []);

  useEffect(() => {
    wavesRef.current = surface.waves;
    if (surface.waves.length > 0) {
      runWaveLoop();
    } else if (rafIdRef.current !== 0) {
      cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = 0;
    }
  }, [surface.waves, runWaveLoop]);

  useEffect(() => {
    return () => {
      if (rafIdRef.current !== 0) {
        cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = 0;
      }
    };
  }, []);

  const { baseLight, waves } = surface;
  const showLightLayer = baseLight || waves.length > 0;

  return (
    <div className="relative isolate flex h-[320px] w-full items-center justify-center overflow-hidden rounded-[20px] bg-[#141414]">
      {showLightLayer ? (
        <svg
          viewBox="0 0 100 100"
          preserveAspectRatio="xMidYMid slice"
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full"
        >
          {waves.length > 0 ? (
            <>
              <defs>
                <mask id={revealMaskId}>
                  <rect x="0" y="0" width="100" height="100" fill={baseLight ? "white" : "black"} />
                  {waves.map((wave) => (
                    <circle
                      key={wave.id}
                      ref={(el) => {
                        if (el) {
                          if (!el.hasAttribute("r")) {
                            el.setAttribute("r", computeWaveRadius(wave.startTs, performance.now()).toFixed(2));
                          }
                          circleRefs.current.set(wave.id, el);
                        } else {
                          circleRefs.current.delete(wave.id);
                        }
                      }}
                      cx="50"
                      cy="50"
                      fill={wave.toLight ? "white" : "black"}
                    />
                  ))}
                </mask>
              </defs>
              <rect x="0" y="0" width="100" height="100" fill="#EAEAEA" mask={\`url(#\${revealMaskId})\`} />
            </>
          ) : (
            <rect x="0" y="0" width="100" height="100" fill="#EAEAEA" />
          )}
        </svg>
      ) : null}
      <ThemeEclipseToggle
        isLight={isLight}
        onChange={(next) => {
          setIsLight(next);
          if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
            setSurface({ baseLight: next, waves: [] });
            return;
          }
          const wave: RadialWave = {
            id: nextIdRef.current++,
            toLight: next,
            startTs: performance.now(),
          };
          setSurface((prev) => {
            const nextWaves = [...prev.waves, wave];
            if (nextWaves.length > MAX_CONCURRENT_WAVES) {
              const dropCount = nextWaves.length - MAX_CONCURRENT_WAVES;
              const evicted = nextWaves[dropCount - 1];
              return {
                baseLight: evicted.toLight,
                waves: nextWaves.slice(dropCount),
              };
            }
            return {
              baseLight: prev.baseLight,
              waves: nextWaves,
            };
          });
        }}
      />
    </div>
  );
}`,
};
