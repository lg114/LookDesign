Build an Expandable Search pill (`react` only, zero external CSS): `40×40px` circular search button that springs into a `228px` search capsule (fluidly clamped), pops a circular `×` clear button while typing, and retracts on empty blur or `Escape`.

0. Setup
- Inspect stack (framework, styling, search/header controls, reduced-motion); confirm centered pill (`40→228px`) vs flush-right anchor and neutral tokens (`#222/#2B2B2B/#242424` dark; `#EFEFEF/#E5E5E5` light) vs theme tokens before editing.

1. Visuals & Tokens
- Collapsed: `40×40px rounded-full`, `#222222` (hover `#2B2B2B`) dark / `#EFEFEF` (hover `#E5E5E5`) light; `16px` search SVG (`strokeWidth=1.9`, `#E6E6E6→#FAFAFA` / `#303030→#111`).
- Expanded: `min(expandedWidth, avail)` (default `228px`, min `120px`), `#242424` (`inset 1px white/18` focus, `white/10` open) dark / `#EFEFEF` (`black/14` / `black/08`) light. `40px` trigger keeps icon at natural `12px` left padding.
- Input (`13.5px -0.01em`, `#F2F2F2/#737373` dark; `#141414/#8A8A8A` light) reveals over `progress 0.16..0.78` (`op 0→1`, `translate(6→0px,0)`).
- Clear `×`: `22px` circle (`white/08→16` dark; `black/07→14` light), `9.5px` SVG, pops when expanded & non-empty (`scale 0.62→1`).

2. Physics & Behavior
- Single demand-driven rAF (`dt<=32ms`, 0% idle CPU), 2D transforms (`"none"` at identity), no static `will-change`, `ResizeObserver` ignores `clientWidth<=0`.
- Springs (`k/zeta`): `progress` `390/0.78`, `scale` `520/0.64` (`0.93` press, `+1.6` open kick), `clearP` `480/0.72`.
- Focus & A11y: `preventDefault` on clear `pointerdown` keeps focus; non-empty blur stays open; empty blur or `Escape` collapses (`Escape` refocuses trigger); `Enter` fires `onSubmit`. Controlled/uncontrolled `value`/`expanded`, `aria-expanded`, `sr-only role="status" aria-live="polite"`, snaps on `prefers-reduced-motion: reduce`.

3. Verify
- Rests as `40px` circle; click opens & focuses; typing pops `×`; `×` clears without closing; empty blur/`Esc` glides back to circle at 0% idle CPU.
