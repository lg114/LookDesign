Build a flat, borderless monochrome Theme Eclipse Toggle w/ geometric SVG sun-to-moon morph, hover anticipation, staggered rays, and edge-start concentric radial reveal (View Transitions or scoped). Imports: `react`, `react-dom` (`flushSync`); no external CSS.

## 0. Setup
- Inspect stack (framework, CSS, theme toggle, reduced-motion). Confirm: `startViewTransition` vs scoped ripple, neutral vs app tokens, `size` (`md` 56/`sm` 32) & `variant` (`solid`/`subtle`).

## 1. Visuals & Tokens
- Monochrome, no borders/shadows, `z-10` circle (`active:scale-[0.91]`, `260ms cubic-bezier(0.22,1,0.36,1)`):
  - D: canvas `#141414`, solid `#222222` (`hover #2B2B2B`) / subtle `white/6` (`white/11`), ink `#FAFAFA`, `outline-white/40`.
  - L: canvas `#EAEAEA`, solid `#FFFFFF` (`#F5F5F5`/`#EAEAEA`) / subtle `black/4.5` (`black/9`), ink `#111111`, `outline-black/40`.
- `24×24` SVG (`useId()` `<mask>`):
  - Mask `<circle cx=16.8 cy=7.2 r=6.2>`: D `0,0` (hover `0.9,-0.9`), L `10,-10` (`480ms`).
  - Disc `<circle cx=12 cy=12 r=7.4>` (`origin 12 12`, `460ms`): D `1` (press `0.94`), L `0.58` (hover `0.61`, press `0.54`).
  - Rotate (`480ms`): D `-16°` (`-6°`), L `0°` (`+15°`); ignore touch.
  - 8 rays (`0..315°`, `y 2.2..4.1`, `sw 1.75`, `origin 12 3.15`): L `op 1 ty 0|-0.55px sy 1` (`240ms @ 55+i*14ms`, `380ms @ 45+i*14ms`); D `op 0 ty 4.2px sy 0.35` (`150/260ms`).

## 2. Physics & Behavior
- Full-page (`viewTransition`): `startViewTransition(() => flushSync(commit))`, `::view-transition-new(root)` `clipPath` `circle(r->maxR at x y)` (`560ms`).
- Scoped: `100×100` SVG `<mask>`, atomic `{baseLight,waves}` (max 4; evict->`baseLight`), rAF `r:6.2->76` (`520ms`, `easeOutExpo`), init `r` once.
- A11y: `aria-pressed`, `aria-label`, `motion-reduce:!transition-none`, instant swap on `prefers-reduced-motion`.

## 3. Verify
- Click ripples from edge frame 1; rapid clicks layer rings; hover anticipates; rays stagger; reduced motion snaps.
