Build a Flip-Lid Trash icon button (`react` only, zero external CSS): centered trash SVG inside a square button (`28–64px`) whose hinged lid lifts on hover, anticipates on press, and snaps open-and-shut with volume-preserving squash and crimson wash on click.

0. Setup
- Inspect stack (framework, styling, delete buttons, reduced-motion); confirm direct `onDelete` vs undo/confirm flow and default `size` (`32–36px` toolbar / `48px` standalone) before editing.

1. Visuals & Tokens
- Square `<button>` (`size×size`, `borderRadius=Math.round(size*0.27)`), transparent rest bg. CSS vars: dark `--trash-danger:#F87171`/`--trash-rest:#9A9A9A`; light `#DC2626`/`#737373`; live `color-mix` tint/wash.
- `viewBox="0 0 64 64"` centered at `(32,32)` (`strokeWidth=2.6`, ribs `2.4`, round caps/joins): handle `y=17.3`, lid `y=22.8` (`x=17.8..46.2`, hinge `(43.0,22.8)`), tapered bin `y=26.8..46.7` + 2 ribs (`y=32..41.2`). Peak swing stays within button bounds.

2. Physics & Behavior
- Single demand-driven rAF (`dt<=32ms`, 0% idle CPU), no static `will-change`, initialized in `useLayoutEffect`.
- Springs (`k/zeta`): hover (non-touch) lid `16°` (`360/0.74`, tint `0.85`, bg `0.09`); press `scale 0.93` (`540/0.72`, lid `20°`, bg `0.14`).
- Click / `trigger()` (`0.48s`): `0..0.09s` opens to `30°` (`420/0.72`, `lidVel+=110`, tint `1`, bg `0.16`). At `0.09s` fires `onDelete()`, announces `"Deleted"`, snaps to `0°` (`600/0.62`, `lidVel-=95`, `0.2x` bounce if `lidVel<-16`), applies bottom-anchored squash (`bodySyVel-=1.05`, `sx=1/sqrt(sy)`, `520/0.66`), eases wash over `0.34s`. Fires `onAnimationComplete()` at `0.48s` (unmount list rows here). Latches closed until pointer leaves.
- A11y: `<button aria-label>`, `Enter`/`Space`, `sr-only role="status" aria-live="polite"`, `prefers-reduced-motion: reduce` (`320ms` flash + immediate `onDelete`).

3. Verify
- Dead-center icon; hover lifts lid with soft wash; press compresses; click snaps open-and-shut with squash, latches closed while hovered, settles at 0% CPU.
