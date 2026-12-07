import type { SpecimenDocs } from "@/specimens/types";

export const docs: SpecimenDocs = {
  prompt: `Build a standalone flat monochrome Theme Eclipse Toggle button pairing a continuous geometric SVG sun-to-moon eclipse morph with a smooth radial circular reveal (clip-path: circle(...) expanding from the button center) between pure dark and pure light themes. Every SVG coordinate, neutral color token, and timing curve below matches the live demo verbatim — adapt colors only if I explicitly ask to match a different theme.

0. Start from what exists
- Inspect my project's stack (framework, CSS setup, existing dark/light theme provider or CSS class toggle, theme tokens, and reduced-motion preferences) and summarize briefly what you found.
- Before editing, ask me one at a time (marking the recommended option): (a) whether clicking should drive my app's whole-page theme via View Transitions API (with fallback) or stay scoped to a container, (b) whether to keep the exact pure-neutral monochrome styling (#0C0C0C / #141414 dark ↔ #FFFFFF / #F2F2F2 light) or bind to my existing theme tokens, and (c) button size (default 56×56px showcase or compact 36–40px header button). Wait for my go-ahead.

1. Visual & Material Tokens (strictly neutral R = G = B, flat planar surfaces, zero 3D bevels)
- Dark surface: #141414 canvas, #0C0C0C button (hover #191919), 0 0 0 1px rgba(255,255,255,0.10) hairline ring, #FAFAFA icon, focus-visible 2px outline-white/40 outline-offset-4.
- Light surface: #F2F2F2 canvas, #FFFFFF button (hover #FAFAFA), 0 0 0 1px rgba(0,0,0,0.08) hairline ring, #111111 icon, focus-visible 2px outline-black/40 outline-offset-4.
- Button geometry: 56×56px rounded-full (active:scale-[0.93], transition 220ms cubic-bezier(0.22, 1, 0.36, 1)). Place the focusable button on z-10 above any clipped backdrop layer so its focus-visible outline is never clipped.

2. Continuous Geometric Eclipse SVG Morph (single 24×24 SVG, unique useId() mask)
- Whole SVG rotates from -16deg (dark moon) to 0deg (light sun) over 520ms cubic-bezier(0.22, 1, 0.36, 1).
- Mask <circle cx="16.8" cy="7.2" r="6.2" fill="black"> inside <mask>: translates (0, 0) in dark mode to carve a crisp crescent, and translates (10px, -10px) in light mode to uncover the full disc (520ms cubic-bezier(0.22, 1, 0.36, 1)).
- Central disc <circle cx="12" cy="12" r="7.4" fill="currentColor" mask="url(#...)">: scale(1) in dark mode → scale(0.58) in light mode around transformOrigin "12px 12px" (520ms cubic-bezier(0.22, 1, 0.36, 1)).
- 8 radial rays (<line x1="12" y1="2.2" x2="12" y2="4.1" /> rotated at 0°, 45°, …, 315°, strokeWidth="1.75", strokeLinecap="round"):
  - Light: opacity 1, scale(1) rotate(0deg), entering after a subtle 60–100ms delay (520ms transform, 320ms opacity) so rays bloom cleanly out from behind the shrinking disc.
  - Dark: opacity 0, scale(0.45) rotate(-45deg), collapsing swiftly (180ms opacity, 340ms transform) as the eclipse forms.

3. Radial Circular Reveal & Reduced Motion
- Scoped container mode (as in the card demo): overlay a pointer-events-none absolute inset-0 bg-[#F2F2F2] layer transitioning clip-path between circle(0% at 50% 50%) and circle(100% at 50% 50%) over 620ms cubic-bezier(0.22, 1, 0.36, 1).
- Full-page theme mode: wrap the theme class update in document.startViewTransition when available and animate ::view-transition-new(root) from circle(0px at x y) to circle(maxRadius at x y) where x, y is the button center and maxRadius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y)).
- Opt into motion under @media (prefers-reduced-motion: no-preference) (or disable clip-path/transform transitions when reduced motion is preferred) while keeping instant accessible theme swaps and aria-pressed state.

4. Check
- Clicking the button smoothly morphs Moon ↔ Sun with zero icon pop/cross-fade artifact, sweeps the neutral radial reveal cleanly from the button center, keeps focus outlines unclipped, and swaps instantaneously with reduced motion enabled.`,
  code: `"use client";

// Recommended CSS (add to globals.css — opts into motion only when reduced motion is off):
// @media (prefers-reduced-motion: no-preference) {
//   .eclipse-reveal {
//     transition: clip-path 620ms cubic-bezier(0.22, 1, 0.36, 1);
//   }
// }
// @media (prefers-reduced-motion: reduce) {
//   .eclipse-anim,
//   .eclipse-reveal {
//     transition: none !important;
//   }
// }

import React, { useCallback, useId, useState } from "react";

const RAY_ANGLES = [0, 45, 90, 135, 180, 225, 270, 315] as const;

export interface ThemeEclipseToggleProps {
  /** Controlled light/dark state (true = light mode, false = dark mode) */
  isLight?: boolean;
  defaultLight?: boolean;
  /** Enable full-page View Transitions circular reveal from click point */
  viewTransition?: boolean;
  onChange?: (nextIsLight: boolean) => void;
}

export function ThemeEclipseToggle({
  isLight: controlledLight,
  defaultLight = false,
  viewTransition = false,
  onChange,
}: ThemeEclipseToggleProps) {
  const [internalLight, setInternalLight] = useState(defaultLight);
  const isLight = controlledLight ?? internalLight;
  const maskId = useId();

  const handleToggle = useCallback(
    (e: React.MouseEvent<HTMLButtonElement>) => {
      const next = !isLight;
      const commit = () => {
        if (controlledLight === undefined) setInternalLight(next);
        onChange?.(next);
      };

      const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const doc = document as Document & {
        startViewTransition?: (cb: () => void) => { ready: Promise<void> };
      };

      if (!viewTransition || reduced || typeof doc.startViewTransition !== "function") {
        commit();
        return;
      }

      const rect = e.currentTarget.getBoundingClientRect();
      const x = rect.left + rect.width / 2;
      const y = rect.top + rect.height / 2;
      const maxR = Math.hypot(
        Math.max(x, window.innerWidth - x),
        Math.max(y, window.innerHeight - y)
      );

      const transition = doc.startViewTransition(() => commit());
      transition.ready
        .then(() => {
          document.documentElement.animate(
            {
              clipPath: [\`circle(0px at \${x}px \${y}px)\`, \`circle(\${maxR}px at \${x}px \${y}px)\`],
            },
            {
              duration: 620,
              easing: "cubic-bezier(0.22, 1, 0.36, 1)",
              pseudoElement: "::view-transition-new(root)",
            }
          );
        })
        .catch(() => {});
    },
    [controlledLight, isLight, onChange, viewTransition]
  );

  return (
    <button
      type="button"
      aria-pressed={isLight}
      aria-label={isLight ? "Switch to dark mode" : "Switch to light mode"}
      onClick={handleToggle}
      className={\`relative z-10 inline-flex h-[56px] w-[56px] shrink-0 cursor-pointer items-center justify-center rounded-full select-none transition-[background-color,color,box-shadow,transform] duration-220 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.93] \${
        isLight
          ? "bg-[#FFFFFF] text-[#111111] hover:bg-[#FAFAFA] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-black/40"
          : "bg-[#0C0C0C] text-[#FAFAFA] hover:bg-[#191919] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white/40"
      }\`}
      style={{
        boxShadow: isLight
          ? "0 0 0 1px rgba(0, 0, 0, 0.08)"
          : "0 0 0 1px rgba(255, 255, 255, 0.10)",
      }}
    >
      <svg
        viewBox="0 0 24 24"
        fill="none"
        aria-hidden="true"
        className="h-[22px] w-[22px] overflow-visible"
        style={{
          transform: isLight ? "rotate(0deg)" : "rotate(-16deg)",
          transition: "transform 520ms cubic-bezier(0.22, 1, 0.36, 1)",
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
              className="eclipse-anim"
              style={{
                transform: isLight ? "translate3d(10px, -10px, 0)" : "translate3d(0px, 0px, 0)",
                transition: "transform 520ms cubic-bezier(0.22, 1, 0.36, 1)",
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
          className="eclipse-anim"
          style={{
            transformOrigin: "12px 12px",
            transform: isLight ? "scale(0.58)" : "scale(1)",
            transition: "transform 520ms cubic-bezier(0.22, 1, 0.36, 1)",
          }}
        />

        <g
          stroke="currentColor"
          strokeWidth="1.75"
          strokeLinecap="round"
          className="eclipse-anim"
          style={{
            transformOrigin: "12px 12px",
            opacity: isLight ? 1 : 0,
            transform: isLight ? "scale(1) rotate(0deg)" : "scale(0.45) rotate(-45deg)",
            transition: isLight
              ? "opacity 320ms cubic-bezier(0.22, 1, 0.36, 1) 100ms, transform 520ms cubic-bezier(0.22, 1, 0.36, 1) 60ms"
              : "opacity 180ms ease-out, transform 340ms cubic-bezier(0.32, 0.72, 0, 1)",
          }}
        >
          {RAY_ANGLES.map((deg) => (
            <line key={deg} x1="12" y1="2.2" x2="12" y2="4.1" transform={\`rotate(\${deg} 12 12)\`} />
          ))}
        </g>
      </svg>
    </button>
  );
}

/** Container-scoped preview wrapper matching the LookDesign specimen box */
export function ThemeEclipseCard() {
  const [isLight, setIsLight] = useState(false);

  return (
    <div className="relative flex h-[320px] w-full items-center justify-center overflow-hidden rounded-[12px] bg-[#141414]">
      <div
        aria-hidden="true"
        className="eclipse-reveal pointer-events-none absolute inset-0 rounded-[inherit] bg-[#F2F2F2]"
        style={{
          clipPath: isLight ? "circle(100% at 50% 50%)" : "circle(0% at 50% 50%)",
        }}
      />
      <ThemeEclipseToggle isLight={isLight} onChange={setIsLight} />
    </div>
  );
}`,
  skillMd: `# Theme Eclipse Toggle

## When to Use
- Dark/light mode switchers needing a continuous geometric SVG sun-moon eclipse morph paired with a smooth radial circular reveal.

## Visual & Motion Tokens
- **Flat Neutral Palette**: Dark \`#141414\` canvas / \`#0C0C0C\` button / \`#FAFAFA\` icon / \`rgba(255,255,255,0.10)\` ring; Light \`#F2F2F2\` canvas / \`#FFFFFF\` button / \`#111111\` icon / \`rgba(0,0,0,0.08)\` ring.
- **Eclipse SVG (\`24×24\`)**: Mask circle \`(16.8, 7.2, r=6.2)\` translates \`(0,0) ↔ (10px,-10px)\`, central disc \`r=7.4\` scales \`1 ↔ 0.58\`, whole SVG rotates \`-16deg ↔ 0deg\` over \`520ms cubic-bezier(0.22, 1, 0.36, 1)\`, and 8 radial rays bloom with \`60–100ms\` stagger.
- **Circular Reveal**: \`clip-path: circle(0% at 50% 50%) ↔ circle(100% at 50% 50%)\` over \`620ms cubic-bezier(0.22, 1, 0.36, 1)\` inside \`@media (prefers-reduced-motion: no-preference)\`, or View Transitions API \`::view-transition-new(root)\` for full-page theme toggles.`,
};
