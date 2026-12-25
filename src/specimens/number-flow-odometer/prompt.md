Build a NumberFlow Odometer (`react` only; no external CSS/animation libs): right-aligned place-value digits roll along their true numeric direction while unchanged digits stay still and entering/exiting digits and commas spring their widths.

0. Setup
- Inspect stack (framework, Tailwind, `tabular-nums` font, currency format, reduced-motion); summarize briefly.
- Ask: (a) controlled `value` vs bundled tier tabs (Recommended: both); (b) decimal cents or negative signs.

1. Visuals & Tokens
- Readout: `44px leading-[52px] semibold -0.03em tabular-nums` (`#141414`/`#FAFAFA`), prefix `$` (`26px`) & suffix `/mo` (`13px`) in `#737373`/`#858585`.
- Place slots `[1000, 100, 10, 1]` + comma between `10³`/`10²`, masked `linear-gradient(180deg, transparent 0%, black 16%, black 84%, transparent 100%)`.
- Measure hidden `"0"` and `","` in `useLayoutEffect`; 3 cycles (`30` digits) per strip wrapped into middle `10..20` band for seamless `9↔0` looping.
- 3-tier bar (`mt-[18px]`, `rounded-full p-[3px]`): Light `#F2F2F2` (active `#FFFFFF`/`#141414` `ring-black/[0.06]`), Dark flat `#1C1C1C` (active `#2E2E2E`/`#FAFAFA`, inactive `#8E8E8E`).

2. Physics & Behavior
- Single `rAF` (`dt<=32ms`, 0% CPU, 2D `translate(0,y)`, `useLayoutEffect` init):
  - Wheel spring gradient per slot `i`: `k=148+i*22`, `c=21+i*1.1` (ones settle faster).
  - Slot & comma width (`k=270 c=26`) and opacity (`k=280 c=26`).
- Directional delta: `dir=+1` rolls `forwardSteps`, `dir=-1` rolls `-backwardSteps`, unchanged `0`; entering offsets `-dir*1.4`, exiting rolls `+dir*1.1`.
- Click readout cycles tiers; `role="tablist"`/`tab` + `aria-selected`, `sr-only role="status"`, `prefers-reduced-motion` snaps.

3. Verify
- `$29→$129` leaves `"29"` still while `"1"` unfolds; `$129→$1,024` unfolds `","` rolling up; `$1,024→$29` collapses `","` rolling down in Light/Dark.
