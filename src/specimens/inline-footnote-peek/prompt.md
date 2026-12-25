Build an editorial Inline Footnote Peek component: 3 clean lines of borderless prose (`max-w-[306px]`) containing two compact superscript citation buttons (`1`, `2`). Hovering, focusing, or clicking a citation subtly underlines the linked phrase, inverts the superscript dot, and pops a single persistent floating footnote micro-card anchored above it. Moving between citations glides the exact same card smoothly in 2D `(x, y)` while morphing its `(width, height)` and tracking caret to fit the next note—zero flickering popover remounts. Zero external icon libraries required; imports only `react`.

0. Start from what exists
- Inspect my project's stack (framework, styling setup, existing prose/popover tokens, and reduced-motion utilities) and summarize briefly what you found.
- Before editing, ask me one at a time (marking the recommended option): (a) whether to keep the 2 default inline editorial footnotes inside the sample paragraph or expose a reusable `<FootnoteRef>` wrapper for arbitrary MDX/blog articles, and (b) whether hovering the linked phrase itself should also trigger the footnote peek alongside the superscript badge. Wait for my go-ahead.

1. Geometry & Visual Tokens (zero harsh borders, zero static `will-change`, 2D `translate` only)
- Prose stage (`15px`, `leading-[1.72]`, `tracking-[-0.015em]`, `text-[#D4D4D4]` dark / `text-[#2C2C2C]` light). Linked phrases brighten and draw a `1px` underline (`scaleX(0 -> 1)`, `200ms cubic-bezier(0.22, 1, 0.36, 1)`) while their footnote is active.
- Superscript badges: `16x16px` rounded-full (`-top-[5px]`, `9.5px` semibold tabular numerals), resting flat `bg-white/[0.11] text-[#BDBDBD]` dark / `bg-black/[0.075] text-[#575757]` light, inverting smoothly to `#FAFAFA / #0A0A0A` dark or `#141414 / #FFFFFF` light with `scale(1.12)` when active.
- Single persistent footnote micro-card + independent caret: `rounded-[13px] bg-[#222222] ring-1 ring-white/[0.07]` dark (zero shadow) / `bg-[#FFFFFF] ring-1 ring-black/[0.06] shadow-[0_8px_22px_-4px_rgba(0,0,0,0.09)]` light. Displays mono index + title, concise 2-line body (`11.5px`), and muted source footer (`10px`). Content slides directionally `±6px -> 0px` (`175ms cubic-bezier(0.22, 1, 0.36, 1)`) when switching notes. A `7x7px` rotated caret stays locked above the active superscript even when the card clamps inside container edges.

2. Interruptible 2nd-Order Spring Flight Engine (stops at 0% CPU when settled)
- Invisible size probes measure each footnote's intrinsic `(width, height)` synchronously (ignoring `<= 0` readings under `display: none`).
- Single demand-driven `rAF` loop (`dt <= 32ms`) drives:
  - 2D flight coordinates `(x, y)`, adaptive `(width, height)`, and independent `caretX` (`k=440, zeta=0.80`), snapping on first entrance so the card opens cleanly above the hovered note and flying smoothly across lines when moving from `1` to `2`.
  - Visibility spring `vis` (`k=500, zeta=0.78`) driving `opacity 0 -> 1`, `liftY 7px -> 0px`, and `scale 0.92 -> 1`.
- Pure 2D `translate(x, y)` only; `ResizeObserver` re-anchors cleanly.

3. Interaction, Hover Grace, Accessibility & Reduced Motion
- `140ms` pointer-leave grace timer bridges movement from superscript to the floating card or across to the next citation without accidental collapse; clicking pins/unpins for touch and reading; outside click or `Escape` dismisses.
- Exposes `aria-expanded`, `aria-pressed` when pinned, `role="tooltip"`, polite `sr-only role="status" aria-live="polite"` announcements, and snaps immediately under `prefers-reduced-motion: reduce`.

4. Check
- At rest only 3 quiet lines of prose with two subtle superscript circles appear; hovering `1` underlines `"physical mass"` and pops the footnote card cleanly above it; sweeping to `2` flies the exact same card diagonally down/across while morphing its width & height with zero flicker; clicking pins open and `Escape` or outside click dismisses cleanly.
