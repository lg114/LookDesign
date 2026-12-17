Add a borderless, pure-flat Ink Highlight Sweep inline typography emphasis effect where keywords inside a dark-mode editorial sentence smoothly invert pixel-by-pixel as a crisp #FAFAFA highlight mask sweeps left-to-right across the active keyword via CSS clip-path and a 2nd-order rAF spring, while the previously highlighted keyword peels off forward from left-to-right. Zero external CSS required; every token and spring constant below matches the live demo verbatim.

0. Start from what exists
- Inspect my project's stack (framework, styling setup, existing headline/quote/citation copy, theme tokens, and reduced-motion utilities) and summarize briefly what you found.
- Before editing, ask me one at a time (marking the recommended option): (a) which sentence or copy block should adopt the inline ink highlight sweep and which 2–3 keywords should be highlightable, and (b) whether active highlight state should be controlled (activeIndex/onSelect) or managed internally. Wait for my go-ahead.

1. Dual-Layer Split-Contrast Inline Clip-Path Mechanics (pure flat, zero borders/shadows)
- Surrounding prose: muted neutral ink (#7E7E7E) with generous leading (1.78) so inline highlight pills never collide vertically.
- Each highlightable keyword is an inline <button type="button" role="radio"> with flat recessed background (#1E1E1E resting / #282828 hover), muted silver ink (#C4C4C4 / #F0F0F0 hover), px-[6px] py-[1px] rounded-[6px].
- Overlay layer (aria-hidden="true", pointer-events-none absolute inset-0 flex items-center justify-center rounded-[6px] bg-[#FAFAFA] text-[#141414]):
  - Sweeping IN (0 -> 1): left-to-right mask inset(0 ${(1 - progress) * 100}% 0 0 round 6px).
  - Sweeping OUT (1 -> 0): forward left-to-right peel-off inset(0 0 0 ${(1 - progress) * 100}% round 6px) so departing ink continues moving in the reading direction.
- Initialize clip-path imperatively inside useLayoutEffect (paired with default CSS clip-path classes and zero JSX inline clipPath style) so React re-renders never overwrite live rAF progress.

2. 2nd-Order Spring Physics & Accessibility
- Drive each keyword's scalar progress inside one demand-driven rAF loop (stiffness = 260, dampingRatio = 0.88, dt clamped <= 32ms; stops cleanly when settled) so the sweep feels like a calm, critically damped highlighter stroke with zero ugly overshoot.
- Use role="radiogroup" + role="radio" with roving tabIndex, ArrowLeft/ArrowRight/ArrowUp/ArrowDown/Home/End keyboard navigation, and a dedicated sr-only role="status" aria-live="polite" node announcing manual changes. Snap clip-paths immediately under prefers-reduced-motion: reduce.

3. Check
- Clicking or arrowing between keywords smoothly peels the old white highlight away left-to-right while brushing crisp #FAFAFA / #141414 inverted ink across the newly focused keyword with zero reflow or flicker.
