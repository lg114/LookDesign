Build a borderless, pure-flat dark NumberFlow Odometer display typography component (Stripe / Vercel pricing & Robinhood metrics feel) where each place-value digit rolls independently along its true numeric direction (upward when value increases, downward when value decreases), unchanged digits remain rock-solid still, and entering/exiting digits and thousands commas smoothly spring their horizontal widths so the entire currency readout stays optically centered with zero jump. Zero external CSS or animation libraries required; every token and spring constant below matches the live demo verbatim.

0. Start from what exists
- Inspect my project's stack (framework, styling setup, font family/tabular-nums support, currency/locale formatting, and reduced-motion utilities) and summarize briefly what you found.
- Before editing, ask me one at a time (marking the recommended option): (a) whether to drive the counter from a controlled numeric prop (value) or bundle a plan/billing toggle, and (b) whether decimal cents (e.g. .00) or negative sign support is needed. Wait for my go-ahead.

1. Display Typography, Right-Aligned Place-Value Slots & Soft Edge Mask (zero borders)
- Display readout (44px leading-[52px] font-semibold tracking-[-0.03em] tabular-nums text-[#FAFAFA]) flanked by muted prefix "$" (26px #858585) and suffix "/mo" (13px #858585, WCAG AA):
  - Key slots strictly by right-aligned place value (10^3, 10^2, 10^1, 10^0) so when $29 changes to $129, the "2" and "9" stay untouched while the hundreds "1" smoothly opens its slot from 0 -> digitW on the left; when $129 changes to $1,024, the thousands comma unfolds cleanly (0 -> commaW) between 10^3 and 10^2.
  - Measure actual rendered tabular "0" and "," glyph widths synchronously in useLayoutEffect so slot widths match the loaded font to sub-pixel precision.
  - Wrap the digit cluster in a soft vertical mask ([mask-image:linear-gradient(180deg,transparent_0%,black_16%,black_84%,transparent_100%)]) and render 3 consecutive 0..9 cycles (30 glyphs) per slot mapped into the middle 10..20 band so rolling past 9 -> 0 or 0 -> 9 loops seamlessly without end-of-strip jumps.
- Pure-flat 3-tier segmented bar below (rounded-full bg-[#1C1C1C] p-[3px], active tab bg-[#2E2E2E] text-[#FAFAFA], inactive #8E8E8E).

2. Per-Place 2nd-Order Spring Cascade & Accessibility
- Single demand-driven rAF loop drives each slot's wheel offset (subtle mechanical gradient: stiffness 148 + i*22, damping 21 + i*1.1 so ones settle slightly faster than thousands), slot width (k=270 c=26), slot opacity (k=280 c=26), and comma width/opacity (dt clamped <= 32ms; stops at 0% CPU when settled). Initialize imperative widths/transforms in useLayoutEffect with zero JSX inline style conflicts.
- Directional roll delta: when value increases (dir = +1), compute forwardSteps = ((next - current) % 10 + 10) % 10; when value decreases (dir = -1), compute -backwardSteps; when next === current, delta is 0 so unchanged digits never twitch.
- Keyboard & a11y: clicking the display number cycles tiers, role="tablist"/role="tab" supports standard tab selection, dedicated sr-only role="status" aria-live="polite" announces formatted price changes, and prefers-reduced-motion snaps cleanly without rolling.

3. Check
- Switching $29 -> $129 leaves "29" completely stationary while "1" unfolds smoothly on the left; $129 -> $1,024 unfolds the comma and rolls changed digits upward while keeping "2" still; $1,024 -> $29 collapses the comma and thousands slot while rolling downward.
