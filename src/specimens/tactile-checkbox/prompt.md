Build a Tactile Checkbox (`react` only; no icons/CSS): rounded-square box with 2nd-order spring press compression & pop, radial ink bloom, and single-stroke SVG check / indeterminate dash.

0. Setup
- Inspect stack (framework, CSS, checkbox primitives, reduced-motion); confirm monochrome Light/Dark vs brand accent, and `size` (`34px` standalone recommended / `20px` forms).

1. Visuals & Tokens (monochrome, 2D transforms, `touch-none`)
- Button: `<button type="button" role="checkbox" aria-checked={indeterminate?"mixed":checked}>`, `p-[6px]` hit area (`>=44px` at `34px`) + `touch-none`.
- Box (`size×size`, `borderRadius=Math.round(size*0.29)`, `overflow-hidden`):
  - Light: `#F4F4F4`(hover `#ECECEC`), `--cb-fill:#141414`, `--cb-ink:#FAFAFA`, `--cb-ring:#C4C4C4→#9A9A9A→#737373`.
  - Dark: `#1D1D1D`(hover `#242424`), `--cb-fill:#FAFAFA`, `--cb-ink:#141414`, `--cb-ring:#525252→#727272→#949494`.
  - Ring: `inset 0 0 0 1.5px var(--cb-ring)` (fades to `--cb-fill` after `130ms` delay when filled).
- Ink (`rounded-full bg-[var(--cb-fill)]`): `scale(0→1.28)` (`210ms cubic-bezier(0.22,1,0.36,1)` in; `155ms`+`25ms` out).
- SVG (`round(size*0.64)px`, `strokeWidth=2.6`, `strokeLinecap=round`): check `M5.35 11.95L10.05 16.5L18.65 7.3` (`len=20`, `200ms+55ms` in/`100ms` out); dash `M6.2 12H17.8` (`len=11.6`, `160ms+50ms` in). Bake delays into `transition`.

2. Physics & Behavior
- Demand rAF (`dt<=32ms`, 0% idle): `k=480,ζ=0.64` on box `scale`; `pointerdown` captures & squeezes `0.86`, `pointerup` releases to `1.0` (`6px` slop cancels outside release).
- Toggle kicks velocity `+2.4` (fill pop) / `-1.6` (uncheck recoil).
- Controlled/uncontrolled + `indeterminate`, optional `label`, ref (`toggle`/`setChecked`/`pressPulse`), `Enter`/`Space`, snaps on reduced motion.

3. Verify
- Press compresses; release blooms ink + draws check with pop; uncheck retracts stroke first; `indeterminate` draws dash; 0% idle CPU in Light & Dark.
