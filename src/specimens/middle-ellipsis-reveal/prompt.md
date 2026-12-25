Build a Middle-Ellipsis Reveal capsule (`react` only; no external CSS/icons): monospace filename pill (`lookdesign ··· v4.fig`) that unzips its middle symmetrically via a 2nd-order spring and copies on click with a green check swap.

0. Setup
- Inspect stack (framework, Tailwind, monospace tokens, reduced-motion); summarize briefly.
- Ask: (a) click-to-copy + check swap (Recommended) vs click-to-pin; (b) `headChars={10}` / `tailChars={6}` vs custom split.

1. Visuals & Tokens
- Capsule (`h-[38px]`, `rounded-[12px]`, `px-3.5`, `font-mono 12.5px -0.015em`):
  - Rest: Light `#F3F3F3` `ring-black/[0.06]`, Dark flat `#1F1F1F`.
  - Expanded: Light `#FFFFFF` `ring-black/[0.08]` soft shadow, Dark flat `#262626`.
- Leading `14×14` file icon (`#737373`/`#8A8A8A`) swaps (`scale 1↔0.5`, `200ms cubic-bezier(0.22,1,0.36,1)`) to check (`#16A34A`/`#4ADE80`) on copy.
- Text: head/tail stem `#141414`/`#FAFAFA`, middle `#525252`/`#B5B5B5`, ext `#6E6E6E`/`#8A8A8A`, `···` `18px` chip `black/[0.06]`/`white/[0.08]`.

2. Physics & Behavior
- Hidden monospace probes measure `···` & middle widths (re-measured on `document.fonts.ready` & `ResizeObserver` `<=0` guard).
- Single `rAF` (`dt<=32ms`, 0% CPU, 2D `scale`, `"none"` at identity):
  - Zipper `p` (`k=340 ζ=0.78`): shrinks `···` (`ellipsisW→0`, `scale 1→0.72`, `op 1→0`), expands middle (`0→middleW`, inner `op 0→1`, `scale 0.92→1`).
  - Click recoil (`k=520 ζ=0.66`): `s=0.96, vs=-1.2`.
- Hover/focus unzips; click copies (`navigator.clipboard` + textarea fallback) holding `1350ms`. Touch: 1st tap pins, 2nd tap copies, outside tap closes.
- ARIA: `aria-expanded`, full `aria-label`, `sr-only role="status"`, `Escape` closes, `prefers-reduced-motion` snaps; `ref` (`previewExpanded`, `previewCopied`, `reset`).

3. Verify
- Compact `head ··· tail` at rest; hover unzips symmetrically without wrap; click recoils, copies, swaps to check in Light/Dark.
