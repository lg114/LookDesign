import type { SpecimenDocs } from "@/specimens/types";

export const docs: SpecimenDocs = {
  prompt: `Build a standalone Variable Weight Wave typography component that smoothly animates per-character variable-font weight ("wght" 260 → 880), monochrome luminance (#8C8C8C → #FAFAFA), and subtle optical lift (0 → -2.5px) via per-letter 2nd-order springs driven by pointer hover proximity and click/tap outward traveling ripples. Zero external CSS keyframes required; works with any variable sans-serif font (e.g. Google Sans Flex Variable, Inter Variable, Plus Jakarta Sans Variable).

0. Start from what exists
- Inspect my project's stack (framework, CSS setup, loaded variable font families and their supported wght range, and reduced-motion utilities) and summarize briefly what you found.
- Before editing, ask me one at a time (marking the recommended option): (a) which variable sans-serif font in my project to bind (or whether to load Google Sans Flex Variable / Inter Variable), (b) the display word/text and font size, and (c) whether to keep the exact monochrome darkroom palette (#8C8C8C → #FAFAFA) or bind to my existing text tokens. Wait for my go-ahead.

1. Visual & Typographic Tokens (strictly monochrome, pure sculptural sans-serif)
- Display typography: single centered word (e.g. "Kinetic"), leading-none, tracking-[-0.03em], font-family bound to a true variable sans-serif supporting continuous wght interpolation.
- Resting state (intensity 0): font-variation-settings "wght" 260, neutral gray #8C8C8C, translateY 0px.
- Wave crest (intensity 1): font-variation-settings "wght" 880, luminous white #FAFAFA, subtle optical lift translateY(-2.5px).
- Accessibility: wrap the word in a single focusable <button type="button"> with aria-label containing the full readable word and aria-hidden="true" on the per-letter <span> container so screen readers never spell the word letter by letter. Focus outline: focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white/40 rounded-[12px].

2. Feedback-Free Pointer Mapping, Outward Ripples & 2nd-Order Springs
- Feedback-free coordinate mapping: NEVER read per-letter getBoundingClientRect() during hover (since changing wght alters character advance width and causes feedback oscillation). Instead, measure only the parent word button's bounding box and map norm = clamp(0, 1, (clientX - rect.left) / rect.width) to continuous letter index norm * (chars.length - 1).
- Desktop non-touch hover wave (ignore e.pointerType === "touch"): Gaussian bell curve exp(-d^2 / (2 * sigma^2)) with sigma = 1.15 letters.
- Click/tap traveling ripple (desktop + touch): clicking any letter launches an outward traveling wave (speed = 7.5 letters/sec, Gaussian front width sigma = 0.85, duration = 760ms, envelope (1 - progress)^0.75) radiating from the clicked letter; keyboard Enter/Space (e.detail === 0) launches a full left-to-right sweep from origin -0.5. Support up to 4 overlapping ripples.
- Per-character 2nd-order spring simulation (demand-driven rAF, dt clamped <= 0.032s): stiffness = 220, damping = 2 * sqrt(220) * 0.78, updating fontVariationSettings, fontWeight, color, and transform directly on refs; sleep automatically when settled.
- Under prefers-reduced-motion: reduce, render a static crisp wght 500 in #FAFAFA with zero continuous animation.

3. Check
- Hovering across the word flows a buttery-smooth Gaussian weight + brightness wave with zero width-feedback jitter; clicking/tapping any letter ripples weight cleanly outward in both directions; keyboard Enter/Space sweeps left to right; screen readers announce the full word cleanly.`,
  code: `"use client";

import React, { useCallback, useEffect, useMemo, useRef } from "react";

export interface VariableWeightWaveProps {
  /** Word or short phrase to animate */
  text?: string;
  /** Resting font weight (requires a variable font supporting this range) */
  minWeight?: number;
  /** Peak wave font weight */
  maxWeight?: number;
  /** Optional CSS font-family override (defaults to inherited sans-serif variable font) */
  fontFamily?: string;
  className?: string;
}

const HOVER_SIGMA = 1.15;
const RIPPLE_SPEED = 7.5;
const RIPPLE_SIGMA = 0.85;
const RIPPLE_DURATION_MS = 760;

const CHAR_STIFFNESS = 220;
const CHAR_DAMP = 2 * Math.sqrt(CHAR_STIFFNESS) * 0.78;

interface ClickRipple {
  origin: number;
  startTs: number;
}

interface CharSpring {
  intensity: number;
  vel: number;
}

export function VariableWeightWave({
  text = "Kinetic",
  minWeight = 260,
  maxWeight = 880,
  fontFamily,
  className = "",
}: VariableWeightWaveProps) {
  const chars = useMemo(() => Array.from(text), [text]);
  const wordRef = useRef<HTMLButtonElement | null>(null);
  const charRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const springsRef = useRef<CharSpring[]>([]);
  const hoverFocusRef = useRef<number | null>(null);
  const ripplesRef = useRef<ClickRipple[]>([]);
  const wakeRef = useRef<() => void>(() => {});

  if (springsRef.current.length !== chars.length) {
    springsRef.current = chars.map(() => ({ intensity: 0, vel: 0 }));
  }

  const isReducedMotion = () =>
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const applyCharStyle = useCallback(
    (el: HTMLSpanElement, intensity: number) => {
      const clamped = Math.max(0, Math.min(1, intensity));
      const wght = minWeight + (maxWeight - minWeight) * clamped;
      const lum = Math.round(140 + (250 - 140) * clamped);
      const liftY = -2.5 * clamped;

      el.style.fontVariationSettings = \`"wght" \${wght.toFixed(1)}\`;
      el.style.fontWeight = \`\${Math.round(wght)}\`;
      el.style.color = \`rgb(\${lum}, \${lum}, \${lum})\`;
      el.style.transform = \`translate3d(0px, \${liftY.toFixed(2)}px, 0)\`;
    },
    [minWeight, maxWeight]
  );

  useEffect(() => {
    let rafId = 0;
    let lastTs = 0;

    const tick = (now: number) => {
      rafId = 0;
      const dt = lastTs ? Math.min(0.032, (now - lastTs) / 1000) : 0.016;
      lastTs = now;

      if (isReducedMotion()) {
        const midWeight = Math.round((minWeight + maxWeight) * 0.45);
        for (let i = 0; i < chars.length; i++) {
          const el = charRefs.current[i];
          if (!el) continue;
          el.style.fontVariationSettings = \`"wght" \${midWeight}\`;
          el.style.fontWeight = \`\${midWeight}\`;
          el.style.color = "#FAFAFA";
          el.style.transform = "translate3d(0px, 0px, 0)";
        }
        lastTs = 0;
        return;
      }

      if (ripplesRef.current.length > 0) {
        ripplesRef.current = ripplesRef.current.filter((r) => now - r.startTs < RIPPLE_DURATION_MS);
      }

      const hoverPos = hoverFocusRef.current;
      const ripples = ripplesRef.current;
      let anyActive = hoverPos !== null || ripples.length > 0;

      for (let i = 0; i < chars.length; i++) {
        let target = 0;

        if (hoverPos !== null) {
          const d = i - hoverPos;
          target = Math.max(target, Math.exp(-(d * d) / (2 * HOVER_SIGMA * HOVER_SIGMA)));
        }

        for (const r of ripples) {
          const elapsedSec = (now - r.startTs) / 1000;
          const progress = Math.min(1, (now - r.startTs) / RIPPLE_DURATION_MS);
          const radius = elapsedSec * RIPPLE_SPEED;
          const dFromFront = Math.abs(Math.abs(i - r.origin) - radius);
          const envelope = Math.pow(1 - progress, 0.75);
          const val = envelope * Math.exp(-(dFromFront * dFromFront) / (2 * RIPPLE_SIGMA * RIPPLE_SIGMA));
          if (val > target) target = val;
        }

        const sp = springsRef.current[i];
        if (!sp) continue;
        sp.vel += ((target - sp.intensity) * CHAR_STIFFNESS - sp.vel * CHAR_DAMP) * dt;
        sp.intensity += sp.vel * dt;

        const done = Math.abs(target - sp.intensity) < 0.002 && Math.abs(sp.vel) < 0.01;
        if (done) {
          sp.intensity = target;
          sp.vel = 0;
        } else {
          anyActive = true;
        }

        const el = charRefs.current[i];
        if (el) applyCharStyle(el, sp.intensity);
      }

      if (anyActive) {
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

    wakeRef.current();

    return () => {
      wakeRef.current = () => {};
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [chars, minWeight, maxWeight, applyCharStyle]);

  const computeLetterPos = (clientX: number): number | null => {
    const el = wordRef.current;
    if (!el || chars.length <= 1) return 0;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0) return null;
    const norm = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    return norm * (chars.length - 1);
  };

  return (
    <button
      ref={wordRef}
      type="button"
      aria-label={\`\${text} — interactive variable font weight wave\`}
      onPointerMove={(e) => {
        if (e.pointerType === "touch") return;
        hoverFocusRef.current = computeLetterPos(e.clientX);
        wakeRef.current();
      }}
      onPointerLeave={(e) => {
        if (e.pointerType === "touch") return;
        hoverFocusRef.current = null;
        wakeRef.current();
      }}
      onClick={(e) => {
        if (isReducedMotion()) return;
        const origin = e.detail === 0 ? -0.5 : (computeLetterPos(e.clientX) ?? (chars.length - 1) / 2);
        ripplesRef.current = [
          ...ripplesRef.current.slice(-3),
          { origin, startTs: performance.now() },
        ];
        wakeRef.current();
      }}
      className={\`inline-flex cursor-pointer items-center justify-center rounded-[12px] px-3 py-2 text-[48px] leading-none tracking-[-0.03em] select-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white/40 \${className}\`}
      style={fontFamily ? { fontFamily } : undefined}
    >
      <span aria-hidden="true" className="inline-flex items-baseline">
        {chars.map((ch, idx) => (
          <span
            key={idx}
            ref={(el) => {
              charRefs.current[idx] = el;
            }}
            className="inline-block will-change-transform"
            style={{
              fontVariationSettings: \`"wght" \${minWeight}\`,
              fontWeight: minWeight,
              color: "#8C8C8C",
            }}
          >
            {ch === " " ? "\\u00A0" : ch}
          </span>
        ))}
      </span>
    </button>
  );
}`,
};
