Build an Elastic Pill Switch (`react` only, zero external CSS): pressing elongates the circular thumb inward (`28→37px`), releasing launches it with 2nd-order spring physics, and horizontal drag scrubs thumb + track color with velocity flick projection.

0. Setup
- Inspect stack (framework, styling, settings rows, reduced-motion); confirm flat dark/emerald (`#262626`/`#22C55E`) & light (`#D8D8D8`/`#16A34A`) tokens vs theme tokens, and controlled vs uncontrolled state before editing.

1. Visuals & Tokens
- Track (`<button role="switch">`): `62×34px rounded-full`, `touchAction: "none"`. Live `color-mix(in srgb, var(--track-on) pct%, var(--track-off))`: dark `#262626 → #22C55E` (flat); light `#D8D8D8 → #16A34A`.
- Thumb (`aria-hidden`): `h-[28px] top-[3px] rounded-full`, `3px` inset (`baseTravel=28px`), widths `28px` rest / `37px` press / `33px` drag. Dark `#FAFAFA` flat; light `bg-white ring-1 ring-black/[0.06] shadow-[0_1px_2px_rgba(0,0,0,0.08)]`.
- Edge-anchored stretch: `x = 3 + t * (62 - 6 - w)` keeps outer edge anchored while stretching inward.

2. Physics & Behavior
- Single demand-driven rAF (`dt<=32ms`, 0% idle CPU), 2D `translate(x,0)`/`scale`, no static `will-change`; init styles in `useLayoutEffect` (no JSX inline width/transform/bg).
- Springs (`k/zeta`): pos `t` `360/0.76` (`±3.4` tap impulse), width `w` `460/0.78`, track scale `420/0.80` (`0.975` press, `1` rest).
- Drag: `setPointerCapture`, `>4px` threshold, `0.18x` end rubber-band, `0.5/0.5` vel filter, flick `t + velT * 0.08 >= 0.5` (`tVel = clamp(velT * 0.45, -10, 10)`). Tap within `rect ±12px` toggles; outside cancels.
- A11y: `role="switch"`, `aria-checked`, `Space`/`Enter`, snaps on `prefers-reduced-motion: reduce`.

3. Verify
- Press stretches inward; release springs cleanly with live color blend; drag scrubs with midline velocity snap; idles at 0% CPU.
