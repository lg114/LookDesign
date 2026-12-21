Build a minimal, borderless, pure-flat dark Copy Button component (pill or `iconOnly` square) featuring a hovering back-sheet peek, a crisp single-stroke checkmark draw (`pathLength={1}`), a subtle emerald copied tint (`#4ADE80` on `#4ADE80/15`), a rolling label transition (`Copy` <-> `Copied`), and a spring-animated width morph measured from live text nodes. Zero external CSS or icon libraries required; imports only `react`.

0. Start from what exists
- Inspect my project's stack (framework, styling setup, existing copy/clipboard buttons, theme tokens, and reduced-motion utilities) and summarize briefly what you found.
- Before editing, ask me one at a time (marking the recommended option): (a) whether to use the default pill with `Copy` / `Copied` label or `iconOnly` square mode, and (b) whether to keep the exact dark neutral + emerald copied tokens (`#222222` idle / `#2B2B2B` hover / `#4ADE80/15` + `#4ADE80` copied) or bind to my theme tokens. Wait for my go-ahead.

1. Geometry & Visual Tokens (zero borders, zero shadows, mathematically centered 24x24 SVG)
- Capsule: `h-[40px]`, `rounded-[12px]`, `bg-[#222222] text-[#E6E6E6]`, hover `bg-[#2B2B2B] text-[#FAFAFA]`, copied `bg-[#4ADE80]/15 text-[#4ADE80]`. Optional `iconOnly` square mode fixes width to `40x40px`.
- Copy SVG (16x16 rendered, exact center `(12, 12)` in `viewBox="0 0 24 24"`, `strokeWidth="1.9"`):
  - Front sheet: `rect x="8.5" y="8.5" width="11.5" height="11.5" rx="2.6"`.
  - Back sheet: `M15.5 8.5V6.6A2.6 2.6 0 0 0 12.9 4H6.6A2.6 2.6 0 0 0 4 6.6v6.3A2.6 2.6 0 0 0 6.6 15.5h1.9`, nudging `(-1.15px, -1.15px)` on hover (`k=420, zeta=0.72`).
- Check SVG path: `M5.4 12.6L9.9 17.1L18.6 7.4` (`strokeWidth="2.2"`, `pathLength={1}`, `strokeDasharray={1}`), drawing cleanly via `strokeDashoffset: 1 -> 0` over `230ms` (35ms delay, ease-out cubic).
- Off-flow intrinsic label measurers (`invisible fixed`) track `label` and `copiedLabel` widths via `ResizeObserver` so horizontal padding (`14px` each side, `6px` gap) stays font-exact with zero hardcoded pixel widths.

2. Interruptible 2nd-Order Spring Engine (zero JSX transform conflicts)
- Single demand-driven `rAF` loop (`dt <= 32ms`, stops at 0% CPU) drives:
  - `morph` (`k=390, zeta=0.86`): scales/fades Copy icon out, reveals Check, and rolls labels vertically (`0 -> -62%` / `+62% -> 0`) inside a clipped grid slot (`h-[1.3em]`).
  - `width` (`k=620, zeta=0.86`): springs button width slightly ahead of the label roll so `"Copied"` never clips mid-transition.
  - `scale` (`k=520, zeta=0.62`): squeezes to `0.94` on press and pops softly (`scaleVel = 2.15`, `1.8` on re-click) upon confirmation.
  - `peek` (`k=420, zeta=0.72`): gently separates the back sheet on pointer hover while idle.
- Clicking while already copied resets the `copiedDurationMs` (`1700ms`) timer and re-draws the checkmark stroke cleanly.

3. Clipboard, Accessibility & Reduced Motion
- Uses `navigator.clipboard.writeText` with an offscreen `<textarea>` `execCommand("copy")` fallback when `text` is passed; exposes imperative `trigger()` / `reset()` handle for previews and controlled `copied` prop support.
- Updates `aria-label` dynamically, announces confirmation via `sr-only role="status" aria-live="polite"`, preserves crisp `focus-visible` outline, and snaps transitions under `prefers-reduced-motion: reduce`.

4. Check
- Hovering separates the back sheet slightly; clicking copies text, squeezes and pops the capsule, smoothly widens to `"Copied"`, shifts into soft emerald `#4ADE80`, draws the checkmark in one stroke, and returns calmly to `"Copy"` after `1700ms`; rapid re-clicks re-draw cleanly without stutter.
