Build a Dynamic Island–style Morphing Action Pill (`react`, `lucide-react` `ArrowUpRight`/`X`; no external CSS): one button morphing width, scale, and flat tonal surface across `idle → loading → success | error → idle` via 2nd-order `rAF` springs.

0. Setup
- Inspect stack (framework, Tailwind, submit/mutation buttons); summarize briefly.
- Ask: (a) target CTA & labels (`"Deploy"`/`"Deployed"`/`"Failed"`); (b) controlled `status` vs uncontrolled async `onAction()` (Recommended: both).

1. Visuals & Tokens
- `<button>` (`h-[44px]`, `rounded-full`, `overflow-hidden`, borderless, `13.5px -0.015em`):
  - Idle (`120px`): `#141414`/`#FFFFFF` (hover `#2A2A2A`) Light, `#FAFAFA`/`#141414` (hover `#EAEAEA`) Dark; label + `14px` `ArrowUpRight`.
  - Loading (`44px`): `#EBEBEB`/`#141414` Light, `#232323`/`#FAFAFA` Dark; `18×18` orbital SVG (`r=8.5`, track `0.16`, arc `"17 38"`, `0.85s` linear spin).
  - Success (`132px`): `#E6F6EC`/`#14532D` Light, `#183224`/`#E6FAEE` Dark; `15×15` check SVG (`#16A34A`/`#4ADE80`, `dasharray=18`, `dashoffset 18→0`, `280ms` + `110ms` delay).
  - Error (`116px`): `#FDECEC`/`#7F1D1D` Light, `#32191D`/`#FEE2E2` Dark; `14px` `X` (`#DC2626`/`#F87171`).
- Overlays (`pointer-events-none absolute inset-0 whitespace-nowrap`): exit fast (`130ms`, `scale 0.84/0.88`, `blur 2px`), enter `75–85ms` delayed (`220ms cubic-bezier(0.22,1,0.36,1)`).

2. Physics & Behavior
- Single `rAF` (`dt<=32ms`, 0% CPU, 2D `translate`/`scale`, `useLayoutEffect` init, no JSX inline `width`):
  - Width (`k=340 ζ=0.74`): `120 / 44 / 132 / 116px`.
  - Scale (`k=420 ζ=0.66`): `0.94` on idle press; impulses `-0.65` loading, `+1.15` success/error.
  - Error shake: `sin(t*46)*exp(-t*8.5)*6` over `0.42s`.
- Uncontrolled catches thrown errors to `"error"`, resets after `resetDelayMs` (`1550ms`).
- `aria-busy`, `aria-label`, `sr-only role="status"`, `prefers-reduced-motion` disables springs/spin/shake/draw.

3. Verify
- Click compresses to `44×44` spinner with zero text wrap, blooms to check pill (or shakes on error), and returns to idle in Light/Dark.
