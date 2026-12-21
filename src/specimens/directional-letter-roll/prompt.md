Build a borderless, pure-typography Directional Letter Roll component where each character sits inside its own vertically feathered overflow-hidden slot with a stacked muted resting glyph (#B8B8B8) and bright active glyph (#FAFAFA). Entering from the left side launches a left-to-right staggered 2nd-order spring roll (26ms per letter), entering from the right reverses the wave right-to-left, leaving rolls smoothly back down, and clicking cycles words letter-by-letter from the clicked side. Zero external CSS required; every token and spring constant below matches the live demo verbatim.

0. Start from what exists
- Inspect my project's stack (framework, styling setup, target navigation links / headings / buttons, font family, and reduced-motion utilities) and summarize briefly what you found.
- Before editing, ask me one at a time (marking the recommended option): (a) whether to apply Directional Letter Roll as a single-label hover link/button or a multi-word cycling display trigger, and (b) which existing copy and font size to preserve. Wait for my go-ahead.

1. Dual-Layer Per-Character Masked Grid (zero baseline shift or focus clipping)
- Keep the outer <button> (or <a>) unmasked so focus-visible outlines are never cropped; place the vertical feather mask (linear-gradient transparent 0% -> #000 12% -> #000 88% -> transparent 100%) on the inner aria-hidden character row.
- Render each character cell as relative inline-grid h-[1.24em] place-items-center overflow-hidden with two overlapping col-start-1 row-start-1 spans:
  - Top glyph (resting #B8B8B8) translates 0% -> -108% and fades 1 -> 0.1 as progress moves 0 -> 1.
  - Bottom glyph (active #FAFAFA) translates +108% -> 0% and fades 0.1 -> 1 as progress moves 0 -> 1.
- Initialize per-letter transforms imperatively inside useLayoutEffect (with zero JSX inline transform style and no Tailwind v4 translate-y-* utility, since CSS translate stacks with inline style.transform; start bottom glyph at opacity-0 so SSR stays clean) so React re-renders never overwrite live rAF spring frames.

2. Direction-Aware Staggered 2nd-Order Spring Engine
- Compute wave direction from pointer X relative to element midpoint (clientX < rect.left + rect.width / 2 ? "ltr" : "rtl").
- Drive each character's scalar progress inside one demand-driven rAF loop (stiffness = 310, dampingRatio = 0.72, dt clamped <= 32ms; stops cleanly when all letters settle) with per-letter start timestamps staggered by 26ms on enter and 22ms on exit.
- When cycling between words on click, reset pos = 0 synchronously inside useLayoutEffect with top = outgoing word and bottom = incoming word so letters transform smoothly with zero 1-frame flash; once settled at pos = 1 (top clipped off-screen), silently normalize top to the settled word in #B8B8B8 so hover-out rolls back down seamlessly.

3. Accessibility & Reduced Motion
- Give the interactive trigger a clear aria-label and announce manual word switches via a dedicated sr-only role="status" aria-live="polite" node. Under prefers-reduced-motion: reduce, jump progress immediately without oscillation.

4. Check
- Sweeping the cursor from the left ripples letters left-to-right into crisp white with subtle spring overshoot; sweeping from the right ripples right-to-left; clicking flips letters smoothly into the next word from the clicked side with zero flicker.
