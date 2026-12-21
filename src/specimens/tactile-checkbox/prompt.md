Build a minimal, pure-flat dark Tactile Checkbox component — just a single clean rounded-square box with satisfying press compression, radial white ink bloom, single-stroke checkmark draw, and a crisp 2nd-order spring pop. Zero external libraries, icon packages, borders-on-cards, or extra chrome; imports only `react`.

0. Start from what exists
- Inspect my project's stack (framework, styling setup, existing checkbox/form primitives, and reduced-motion utilities) and summarize briefly what you found.
- Before editing, ask me one at a time (marking the recommended option): (a) whether to keep the crisp monochrome palette (`#FAFAFA` fill + `#141414` checkmark) or swap to a brand accent color, and (b) default box size (recommended `34px` standalone / `20px` inside dense forms). Wait for my go-ahead.

1. Visual & Tactile Motion
- Native `<button type="button" role="checkbox" aria-checked={indeterminate ? "mixed" : checked}>` wrapping a single `size × size` rounded-square visual box (`borderRadius = Math.round(size * 0.29)`), with `p-[6px]` invisible padding so hit area stays comfortable (`>= 44×44px` at default `34px`).
- Unchecked resting: flat `#1D1D1D` surface with crisp `inset 0 0 0 1.5px var(--cb-ring)` ring transitioning through 3 brightness tiers (`#525252` resting → `#727272` hover → `#949494` pressed via `data-pressed="true"`).
- Pointer press: demand-driven rAF 2nd-order spring (`k = 480, dampingRatio = 0.64`) compresses the box to `scale(0.86)` and releases back to `1.0` (0% CPU when settled); releasing outside the button (with `6px` slop) cancels the toggle cleanly without a stray state flip.
- Checked transition:
  - Toggle kicks spring velocity (`+2.4` checking for a crisp micro-pop, `-1.6` unchecking for a gentle recoil).
  - Pure circular `#FAFAFA` ink layer blooms seamlessly over the dark ring from `scale(0)` to `scale(1.28)` (`210ms cubic-bezier(0.22, 1, 0.36, 1)`), clipped by `overflow-hidden` rounded corners without animating `border-radius` or prematurely flashing a white border; the ring fades to `#FAFAFA` only after a `130ms` delay to eliminate any anti-aliased edge seam.
  - Inline SVG checkmark path (`M5.35 11.95L10.05 16.5L18.65 7.3`, optically nudged, `stroke="#141414"`, `strokeWidth="2.6"`, `strokeDasharray={20}`) draws in one stroke (`stroke-dashoffset 200ms cubic-bezier(0.22, 1, 0.36, 1) 55ms`) with the delay baked directly into the `transition` shorthand (never mix `transition` and `transitionDelay`).
  - Indeterminate (`indeterminate={true}`) state shares the same radial white fill and spring pop, sets `aria-checked="mixed"` / `data-state="indeterminate"`, draws a centered horizontal dash (`M6.2 12H17.8`, `strokeDasharray={11.6}`), and clicking transitions out toward `true`.
- Unchecked transition: checkmark retracts crisply (`100ms`), then ink shrinks back (`155ms` after `25ms` delay) revealing the resting `#525252` ring.

2. API & Accessibility
- Support controlled (`checked` / `onCheckedChange`), `indeterminate`, and uncontrolled (`defaultChecked`) modes, optional `label`, `ariaLabel`, `size`, `disabled`, and imperative `ref` handle (`toggle`, `setChecked`, `pressPulse`).
- Full keyboard toggle via `Enter`/`Space`, `focus-visible` ring, and instant zero-oscillation updates under `prefers-reduced-motion: reduce`.

3. Check
- Pressing down visibly compresses the box; releasing checks it with a radial white fill, delayed one-stroke black checkmark draw, and crisp subtle pop; clicking again retracts the checkmark cleanly before shrinking the fill back to the flat dark ring.
