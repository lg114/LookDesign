Build a Ghost-Text Tab Accept composer (`react` only; zero external CSS/icons): tonal inline writing surface where AI ghost completions unfurl like mist ahead of a gliding physics caret, `Tab` triggers keycap press recoil + a caret-surfing left-to-right ink-wash wave, `ArrowRight` swallows one word with hover target highlight, and live typing consumes matching prefixes.

0. Setup
- Inspect stack (framework, Tailwind/CSS, completion API/stream, reduced-motion); confirm wiring live AI predictions vs 3-stage editorial defaults (`"Good interfaces feel "` → `"quietly inevitable"` → `", responding at the speed of thought"` → `" without asking for attention."`) and word-by-word `ArrowRight` accept (recommended).

1. Visuals & Tokens (2D transforms, no static `will-change`)
- Composer (`w-[294px] max-w-full rounded-[16px] px-[15px] pt-[14px] pb-[11px]`): Light `#F4F4F4 ring-black/[0.05]` → focused `#FFF ring-black/[0.14] shadow-[0_6px_20px_-6px_rgba(0,0,0,0.08)]`; Dark pure flat `#1C1C1C` → focused `#222222` (zero ring/shadow). CSS vars `--gt-ink:#141414/#FAFAFA`, `--gt-ghost:#A3A3A3/#555555`, `--gt-key-bg:#EAEAEA/#2B2B2B`, `--gt-key-fg:#575757/#9E9E9E`, `--gt-bg:#FFFFFF/#141414`.
- Writing block (`min-h-[76px] text-[15px] leading-[1.6] tracking-[-0.015em]`): committed text + word-grouped per-char wave spans + zero-width caret anchor + absolute gliding `1.5px` caret (`1.05s` blink at rest, solid while surfing) + inline ghost (zero wrap jump; hovering `→ Word` tints/underlines next word) + inline `Tab` keycap (`19px rounded-[5px] font-mono 10px`).
- Footer (`mt-[10px] h-[22px]`): clickable `→ Word` + `Reset`/`Replay` left; 3 morphing stage dots (`4.5px` / active `12px`, `240ms cubic-bezier(0.22,1,0.36,1)`) right.

2. Physics & Behavior
- Demand-driven single rAF (`dt<=32ms`, 0% idle CPU):
  - Ink-wash wave (`dur=clamp(210+chars*13, 230, 470)ms`, ease `1-(1-t)^1.55`): snapshots character boxes once in `useLayoutEffect` (no per-frame reflow); caret surfs leading edge across characters & line wraps while each glyph transitions `color-mix` ghost→ink with a `13%` translucent ink-wash sheen & `-1.7px` Gaussian crest lift (`exp(-((front-i-0.9)/2.2)^2)`), merging into plain text on settle.
  - Springs: `ghostP` (`260/0.88`, staggered reading-order per-word inline opacity + `2.2px→0` blur unfurl across multi-line wraps), `tabScale`/`wordScale` (`620/0.56`, recoil `0.84`/`0.88`), `tabFlash`/`wordFlash` (`300/0.88`, inverted ink flash), `tabVis` (`380/0.86`, stays mounted during wave).
- Typing & A11y: sr-only `<textarea>` (`preventScroll: true`, IME-safe, `ResizeObserver` `w>0` + `fonts.ready` caret sync); prefix typing consumes ghost, diverged typing proposes continuation after `320ms`; `Tab` / `ArrowRight` / `Escape` / `Enter` + `sr-only role="status"`; reduced motion commits instantly.

3. Verify
- Caret physically glides across ghost letters & wraps cleanly without teleporting; ink-wash sheen & keycap flash feel crisp; hovering `→ Word` highlights next word; ghost mist unfurls with 0px reflow; Light & Dark clean at 0% idle CPU.
