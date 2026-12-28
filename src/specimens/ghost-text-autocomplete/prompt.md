Build a boxless Ghost-Text Tab Accept inline composer (`react` only; zero external CSS/icons): pure editable editorial prose where AI ghost completion unfurls word-by-word ahead of a gliding physics caret with a single inline `Tab` keycap, `Tab` triggers keycap recoil + a caret-surfing left-to-right ink-wash wave, `ArrowRight` swallows one word at a time, and typing consumes matching prefixes — zero toolbars, boxes, or indicator chrome.

0. Setup
- Inspect stack (framework, Tailwind/CSS, completion API/stream, reduced-motion); confirm wiring live AI predictions vs 3-stage defaults (`"Great software feels "` → `"calm and direct"` → `", never rushing"` → `" and never in the way."`) and silent `ArrowRight` word-by-word accept (recommended).

1. Visuals & Tokens (2D transforms, no static `will-change`)
- Boxless prose (`min-h-[84px] w-[286px] max-w-full text-[18px] leading-[1.52] tracking-[-0.02em]`): CSS vars `--gt-ink:#141414/#FAFAFA`, `--gt-ghost:#A8A8A8/#525252`, `--gt-key-bg:#EFEFEF/#242424`, `--gt-key-fg:#666666/#969696`, `--gt-bg:#FFFFFF/#141414`.
- Inline flow: committed text + word-grouped per-char wave spans + zero-width caret anchor + absolute gliding `1.75px` caret (`1.05s` blink at rest, solid while surfing) + pure-inline ghost word spans (0px wrap jump) + single inline `Tab` keycap (`20px rounded-[5px] px-[6px] font-mono 10.5px`, Light `ring-black/[0.07]`, Dark flat `ring-0`; swaps to a `20×20` inline replay icon only once complete).

2. Physics & Behavior
- Demand-driven single rAF (`dt<=32ms`, 0% idle CPU):
  - Ink-wash wave (`dur=clamp(220+chars*14, 240, 480)ms`, ease `1-(1-t)^1.55`): snapshots character rects once in `useLayoutEffect`; caret surfs the exact leading edge across characters & line wraps while each glyph transitions `color-mix` ghost→ink with a `13%` ink-wash highlight sheen & `-1.8px` Gaussian crest lift (`exp(-((front-i-0.9)/2.2)^2)`), merging back into native text on settle.
  - Springs: `ghostP` (`260/0.88`, reading-order per-word inline opacity + `2.2px→0` blur unfurl), `tabScale` (`620/0.56`, recoil `0.84`, `v=-1.8`), `tabFlash` (`300/0.88`, inverted ink flash), `tabVis` (`380/0.86`, stays mounted during wave to display press & dissolve).
- Typing & A11y: sr-only `<textarea>` (`preventScroll: true`, IME-safe, `ResizeObserver` `w>0` + `fonts.ready` caret sync); prefix typing consumes ghost seamlessly, diverged typing proposes continuation after `320ms`. `Tab` accepts all, `ArrowRight` at end accepts next word, `Escape` dismisses, `Enter` replays at end; `sr-only role="status"`; reduced motion commits instantly.

3. Verify
- Pure boxless prose with only the inline `Tab` keycap; caret surfs across ghost letters & wraps cleanly with ink-wash sheen; `→` swallows one word; typing consumes prefix; Light & Dark clean at 0% idle CPU.
