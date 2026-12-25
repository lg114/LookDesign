Build an Ink Highlight Sweep inline typography component (`react` only, zero external CSS): keywords invert pixel-by-pixel via CSS `clip-path` and a 2nd-order rAF spring sweeping left-to-right while departing highlights peel forward left-to-right.

0. Setup
- Inspect stack (framework, styling, headline/quote copy, reduced-motion).
- Confirm before editing: (a) target sentence + 2–3 highlightable keywords, (b) controlled (`activeIndex`/`onSelect`) vs uncontrolled state.

1. Visuals & Tokens
- Prose (`w-[248px] max-w-full`, `16px leading-[1.78] -0.018em`): `#7E7E7E` dark / `#6E6E6E` light.
- Keyword (`<button role="radio">`, `px-[6px] py-[1px] rounded-[6px] mx-[1px]`): `#1E1E1E/#C4C4C4` (hover `#282828/#F0F0F0`) dark; `#EFEFEF/#333` (hover `#E2E2E2/#141414`) light.
- Inverted overlay (`aria-hidden absolute inset-0 rounded-[6px]`): `#FAFAFA/#141414` dark; `#141414/#FFF` light.
  - Sweep IN (`0→1`): `inset(0 ${(1-p)*100}% 0 0 round 6px)`.
  - Peel OUT (`1→0`): `inset(0 0 0 ${(1-p)*100}% round 6px)`.
  - Default Tailwind `[clip-path:...]` class + `useLayoutEffect` init (zero JSX inline `clipPath`).

2. Physics & Behavior
- Single demand-driven rAF (`dt<=32ms`, 0% idle CPU), zero static `will-change`.
- Critically damped spring: `k=260, zeta=0.88`. Clicking the active keyword cycles to the next.
- A11y: `role="radiogroup"` + `role="radio"`, roving `tabIndex`, Arrow/`Home`/`End` keys, `sr-only role="status" aria-live="polite"`, instant snap under `prefers-reduced-motion: reduce`.

3. Verify
- Clicking or arrowing peels the previous highlight left-to-right while brushing crisp inverted ink across the new keyword with zero reflow or flicker at 0% idle CPU.
