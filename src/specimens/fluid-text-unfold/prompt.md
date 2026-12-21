Build a boxless, surface-agnostic dark Fluid Text Unfold typography component that replaces abrupt CSS line-clamp snapping with 2nd-order spring height expansion, a pure CSS `mask-image` fade cutout (zero hard-coded solid background curtain, so it blends seamlessly on any surface color at rest and on hover), and a single continuous riding "more / less" button (with a rotating chevron) anchored at the bottom-right baseline that glides smoothly down with the expanding edge without ever colliding with the final word. Zero external CSS required; every parameter below matches the live demo verbatim.

0. Start from what exists
- Inspect my project's stack (framework, styling setup, typography scale, and reduced-motion utilities) and summarize briefly what you found.
- Before editing, ask me one at a time (marking the recommended option): (a) whether to accept arbitrary text + configurable `collapsedLines` (default `2`) or wire it into an existing comment/AI summary block, and (b) whether clicking anywhere on the paragraph should toggle unfold or only the `"more / less"` button. Wait for my go-ahead.

1. Boxless Editorial Typography & Surface-Agnostic Alpha Mask
- Render pure floating typography (`w-[258px] max-w-full`, zero card wrapper box or background fill) so it integrates effortlessly onto any host card, dark hover tone, or modal surface.
- Spring-clipped viewport (`overflow-hidden`, collapsed height `collapsedLines * measuredLineH` read live from `getComputedStyle(textRef.current).lineHeight` with `fontSize * 1.6` fallback so custom font sizes work automatically, expanded height measured live via `textRef.scrollHeight` and kept synced with `ResizeObserver`):
  - Paragraph (`13.5px leading-[22px] tracking-[-0.012em] text-[#DEDEDE]`) appends an inline trailing spacer (`<span className="inline-block w-[56px]" />`) so the riding bottom-right `"less"` button never overlaps the final word at any width.
  - Drive a two-layer additive CSS `mask-image` on an inner `h-full w-full overflow-hidden` wrapper around the paragraph (with `-webkit-` mirror, keeping the `"more / less"` button as a sibling outside the mask): top layer keeps lines above the visible bottom `lineH` row fully opaque; bottom `lineH` layer smoothly fades text out before the right-aligned `"more"` button (fade offsets scaled proportionally to `lineH`: `shift = veil * lineH * 4.91`, `fadeStart = shift - lineH * 4.36`, `fadeEnd = shift - lineH * 2.64`) while subtly softening alpha mid-travel (`1 - sin(heightProg * PI) * 0.55`). Clears `mask-image` to `"none"` once fully expanded at rest.
  - Single continuous toggle button (`absolute right-0 bottom-0 h-[22px] bg-transparent text-[#FAFAFA]`, rotating `11.5px` `ChevronDown` `0 -> 180deg`) rides smoothly from Line 2 down to the last line while switching `"more" <-> "less"`.

2. Synchronized 2nd-Order Spring Physics & Accessibility
- Single demand-driven `rAF` loop drives viewport height (`k=240, c=25`) and mask/chevron progress `veil` (`k=280, c=26`; `dt <= 32ms`; stops cleanly at `0% CPU` when settled). Initialize imperative height/mask/rotation inside `useLayoutEffect`.
- Skip click-to-toggle when the user is dragging a text selection (`window.getSelection()?.toString()`), carry `aria-expanded` and `aria-controls` linked via `useId()`, announce expand/collapse state via `sr-only role="status" aria-live="polite"`, and snap cleanly under `prefers-reduced-motion: reduce`.

3. Check
- Collapsed state floats cleanly with zero outer box, softly masking the end of Line 2 right before `"more"` with zero surface color seam on rest or hover; clicking springs height open while sweeping the alpha mask rightward and riding the toggle down to `"less"` with zero text overlap.
