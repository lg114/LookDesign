Build a minimal, tactile Expandable Breadcrumb Path component: a quiet single-line path (`Studio / ··· / Specs`) where clicking the collapsed `···` ellipsis smoothly springs open the hidden middle levels (`Design / Motion`) horizontally while pushing neighbors apart with zero layout snap. A single shared soft pill glides smoothly behind hovered items, clicking any ancestor cleanly folds away deeper levels and surfaces a compact restore button, and clicking outside or re-clicking the full leaf smoothly refolds into `···`. Zero external icon libraries required; imports only `react`.

0. Start from what exists
- Inspect my project's stack (framework, styling setup, existing breadcrumb/router components, and reduced-motion utilities) and summarize briefly what you found.
- Before editing, ask me one at a time (marking the recommended option): (a) whether to keep the 4-level default path (`Studio / Design / Motion / Specs`) or bind dynamically to my route segments, and (b) whether clicking an ancestor should trim the preview in place (with the inline restore icon) or trigger router navigation via `onNavigate`. Wait for my go-ahead.

1. Geometry & Visual Tokens (zero harsh borders, zero static `will-change`, 2D `translate` only)
- Typography & items: `13px` crisp sans (`tracking-[-0.01em]`, `h-[26px]`, `px-2`, `rounded-[7px]`). Root segment carries a subtle `12.5x12.5px` folder glyph; ancestors use muted `#969696` dark / `#666666` light (`hover -> #FAFAFA / #141414`); active current page uses `font-medium #FAFAFA` dark / `#141414` light. Separators are `11x11px` muted chevrons (`#4D4D4D` dark / `#B8B8B8` light).
- Single shared gliding hover pill: `h-[26px] rounded-[7px] bg-white/[0.08]` dark / `bg-black/[0.055]` light, gliding horizontally and morphing width behind the hovered button with zero per-button background flicker.
- Inline restore icon: `22x22px` flat neutral circle (`bg-white/[0.07]` dark / `bg-black/[0.05]` light) that springs open smoothly only when navigated to a shallower ancestor (`activeDepth < maxDepth`).

2. Interruptible 2nd-Order Spring Engine (stops at 0% CPU when settled)
- Intrinsic widths for `···` and every segment slot are measured via invisible probes (ignoring `<= 0` readings under `display: none`).
- Single demand-driven `rAF` loop (`dt <= 32ms`) drives:
  - Width/opacity/shift springs (`k=340, zeta=0.78`) for the `···` slot, each middle/trailing segment slot (`translate(-6px -> 0px, 0px)` on reveal), and the restore button.
  - Shared hover pill `(pillX, pillW)` (`k=480, zeta=0.82`) and `pillVis` (`k=520, zeta=0.80`), reading live button rects after width updates on the exact same frame so the hover pill stays glued smoothly during expand/collapse.
- Always use pure 2D `translate(x, y)` and `"none"` at identity.

3. Interaction, Accessibility & Reduced Motion
- Clicking `···` unfolds all hidden middle levels smoothly; clicking outside or clicking the active final leaf while expanded folds them back into `···`. Clicking any ancestor smoothly collapses deeper segments and fires `onNavigate(segment, index)`.
- Semantic `<nav aria-label="Breadcrumb">`, `aria-current="page"` on the active level, `aria-expanded` on `···`, polite `sr-only role="status" aria-live="polite"` announcements, non-focusable hidden slots (`tabIndex={-1}`), and immediate snapping under `prefers-reduced-motion: reduce`.

4. Check
- At rest it renders cleanly as `Studio / ··· / Specs`; hovering sweeps one shared soft pill smoothly across segments; clicking `···` fans out `Design / Motion` horizontally with zero jump; clicking `Design` trims deeper levels smoothly and reveals the restore icon; clicking outside refolds back to `···`.
