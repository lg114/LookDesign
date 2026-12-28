Build a Dual-Thumb Histogram Range Slider (`react` only; zero external CSS/icons): a `264px` distribution filter with 28 vertical bars lighting up smoothly inside the active range, two sculpted thumbs + middle-window pan drag, rolling matching-item count, and floating value pills that merge seamlessly (`$110–$130`) before colliding.

0. Setup
- Inspect stack (framework, Tailwind/CSS, reduced-motion); confirm custom `bins`, `min/max/step/minGap`, `formatValue`, `label`/`unitLabel` vs defaults (`$0–$300`, `step=10`, `minGap=10`, `defaultValue=[50, 210]`, 28 right-skewed bins).

1. Visuals & Tokens (2D transforms, no static `will-change`)
- Header: quiet `11.5px` label left (`#737373`/`#7C7C7C`) + live tabular-nums match count right (`#171717`/`#EAEAEA`).
- Floating Callout Lane (`h-[21px] mb-[7px]`): two `21px rounded-[6px] px-[7px] 10.5px tabular-nums` pills + one merged pill. Rest: Light `#EFEFEF`/`#262626`, Dark `#242424`/`#D4D4D4`; active drag: inverted `#141414`/`#FFF` (Light), `#F2F2F2`/`#111` (Dark) with `-2.5px` spring lift.
- Histogram (`h-[54px] gap-[2px] px-[9px]`): 28 `origin-bottom rounded-t-[2px]` bars (`#E6E6E6`/`#242424`) each with an inner active fill (`#1A1A1A`/`#E8E8E8`) whose opacity equals exact fractional bin coverage `[0..1]` plus a `scaleY` micro-bounce as thumbs cross.
- Rail & Thumbs: `3px` track (`#E5E5E5`/`#262626`) + draggable active segment (`#141414`/`#F0F0F0`); two `18×18px` knobs (`36×36px` hit targets, `4px` inner dot) — Light `#FFF ring-black/[0.14] shadow-[0_1px_3px_rgba(0,0,0,0.16)]`, Dark flat `#F2F2F2` (zero ring/shadow). Quiet `10px` min/mid/max ticks below.

2. Physics & Behavior (single demand-driven rAF, `dt<=32ms`, 0% idle CPU)
- Springs (`k/ζ`): thumbs (`420/0.84` idle, `760/0.92` dragging), thumb scale/lift (`560/0.72`), pill merge (`440/0.82`), collision bump (`520/0.58`), count roll (`340/0.90`), bar sweep pop (`380/0.72`).
- Anti-collision pill merge: cache rendered `offsetWidth` only when text changes; clamp `loTipX`/`hiTipX` inside `[w/2, trackW-w/2]`; trigger merge with hysteresis (`edgeGap < 8px` enter, `> 16px` exit) so separate pills glide toward `midTipX` & scale down (`1→0.84`) while the unified pill (`$lo–$hi`) pops in (`0.84→1`).
- Gestures & A11y: `touch-none` + `setPointerCapture`; click histogram/track moves nearest thumb; drag active rail pans window when gap `>= 28px`; pushing past `minGap` triggers tactile impulse bump on neighbor thumb. Two `role="slider"` buttons (`Arrow`, `Shift+Arrow` 5×, `Home`, `End`) + `sr-only role="status"`; reduced motion snaps.

3. Verify
- Thumbs never cross; pills merge smoothly before touching and split cleanly apart; histogram bars illuminate smoothly and matching count rolls accurately; Light & Dark clean at 0% idle CPU.
