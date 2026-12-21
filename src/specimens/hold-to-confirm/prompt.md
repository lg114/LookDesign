Build a borderless dark Hold-to-Confirm destructive action button ("Hold to delete" -> "Deleted") with a restrained rounded-rectangle silhouette, split-contrast crimson CSS clip-path sweep, 2nd-order scale squeeze/pop physics, late-stage tactile charge micro-tremor, elastic snap-back retreat on early release, and a single crisp confirmation halo ring. Icons use lucide-react (Trash2, Check). Zero external CSS required; every token and spring constant below matches the live demo verbatim.

0. Start from what exists
- Inspect my project's stack (framework, styling setup, destructive action callback, theme tokens, and reduced-motion utilities) and summarize briefly what you found.
- Before editing, ask me one at a time (marking the recommended option): (a) whether to keep the exact dark destructive palette (#222222 idle / #2B1F21 hover / #CF3040 crimson fill / #FFFFFF fill ink) or bind to my theme tokens, (b) hold duration in ms (default 920ms) and custom idle/confirmed copy (default "Hold to delete" / "Deleted"), and (c) whether it should trigger an onConfirm callback and reset automatically after confirmation. Wait for my go-ahead.

1. Visual & Split-Contrast Charge Mechanics
- Button geometry: h-[40px] w-[156px] rounded-[11px] bg-[#222222] (hover #2B1F21) with text-[#E5E5E5] and muted rose Trash2 icon (#DF737B resting / #F49097 hover or charging).
- Dual-layer split-contrast sweep:
  - Base layer holds Trash2 (14×14) + "Hold to delete".
  - Identical absolute inset-0 overlay layer with bg-[#CF3040] text-white clips cleanly from left-to-right via clip-path: inset(0 ${(1 - progress) * 100}% 0 0 round 11px) so the label and icon transition razor-sharply pixel-by-pixel along the fill boundary. Initialize clip-path imperatively via useLayoutEffect (paired with a default CSS clip-path class and zero JSX inline clipPath style) so hover/hold/confirm re-renders never flash live rAF progress back to 0%.

2. Physics Engine (single demand-driven rAF loop, dt clamped <= 0.032s)
- Holding charges progress 0 -> 1 over 0.92s while compressing button scale smoothly to 0.955 via a 2nd-order spring (stiffness = 480, zeta = 0.62, damping = 2 * sqrt(480) * 0.62).
- Subtle anticipation micro-tremor (±0.65px horizontal sine above 74% charge) builds tactile tension right before lock-in, snapping dead-still on confirm.
- Early release before 100% triggers an accelerating elastic snap-back (retreat acceleration = 9.5) back to 0% while spring scale rebounds cleanly.
- Reaching 100% pops scale to 1.055 (vel 1.8), triggers one expanding #E5484D outer rounded-[11px] halo ring (0.48s easeOutCubic, scaleX 1.09 / scaleY 1.28), swaps to Check + "Deleted", holds 1450ms, then smoothly resets.

3. Keyboard, Pointer & Accessibility
- Support both pointer hold (with safe try/catch pointer capture) and keyboard Space/Enter hold (ignoring e.repeat); cancel hold on blur, window blur, and visibilitychange.
- Expose hold progress via a visually hidden `role="progressbar"` (`aria-valuemin={0}`, `aria-valuemax={100}`, `aria-valuenow` updated imperatively in `5%` steps without extra re-renders — never put `aria-valuenow` directly on `<button>`), announce `"Holding"`, `"50%"`, `"Cancelled"`, and `confirmedLabel` via `sr-only role="status" aria-live="polite" aria-atomic="true"`, and respect `prefers-reduced-motion: reduce` (skip squeeze, tremor, and halo; hold still charges and swaps cleanly).

4. Check
- Pressing and holding sweeps deep crimson cleanly across the dark rounded-rectangle button with crisp icon/text contrast along the fill edge; releasing early snaps back elastically; reaching 100% pops the button into Check + "Deleted" with a single halo ring and auto-resets cleanly.
