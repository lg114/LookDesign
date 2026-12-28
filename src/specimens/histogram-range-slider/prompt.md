Build a Dual-Thumb Histogram Range Slider (`react` only; zero external CSS/icons): a `264px` distribution filter with 28 vertical bars lighting up smoothly inside the active range, two sculpted thumbs + discoverable middle-window pan rail, rolling match count, and floating value pills that fuse seamlessly (`$110–$130`) before colliding.

0. Setup
- Inspect stack (framework, Tailwind/CSS, reduced-motion); confirm custom `bins`, `min/max/step/minGap`, `formatValue`, `label`/`unitLabel` vs defaults (`$0–$300`, `step=10`, `minGap=10`, `defaultValue=[50, 210]`, 28 right-skewed bins).

1. Visuals & Tokens (2D transforms, no static `will-change`)
- Header (`mb-[8px]`): quiet `11.5px` label left (`#737373`/`#7C7C7C`) + live tabular-nums match count right (`#171717`/`#EAEAEA`).
- Floating Callout Lane (`h-[21px] mb-[7px]`): two `21px rounded-[6px] px-[7px] 10.5px tabular-nums` pills + one fused pill. Rest: Light `#EFEFEF`/`#262626`, Dark `#242424`/`#D4D4D4`; active/focused: inverted `#141414`/`#FFF` (Light), `#F2F2F2`/`#111` (Dark) with `-2.5px` spring lift.
- Histogram (`h-[54px] gap-[2px] px-[9px]`): 28 `origin-bottom rounded-t-[2.5px]` bars (`#E8E8E8`/`#232323`) with mid-tone active fill (`#3A3A3A`/`#A6A6A6`) so the foreground rail stays crisp; opacity equals fractional bin coverage (or `0.24` hover preview) + `scaleY` micro-lift on hover/sweep.
- Rail & Thumbs (`mt-[4px]`): `3px` track (`#E5E5E5`/`#262626`) + draggable active segment (`#141414`/`#F2F2F2`, springs `scaleY(1→1.68)` on hover/pan); two `18×18px` knobs (`36×36px` hit targets, `4px` inner dot scaling to `1.35×` on press) — Light `#FFF ring-black/[0.14] shadow-[0_1px_3px_rgba(0,0,0,0.16)]`, Dark flat `#F2F2F2` (zero ring/shadow). Quiet `9.5px` min/max ticks below (`#A3A3A3`/`#555555`).

2. Physics & Behavior (single demand-driven rAF, `dt<=32ms`, 0% idle CPU)
- Springs (`k/ζ`): thumbs (`420/0.84` idle, `780/0.92` drag), scale/dot/lift (`560/0.72`), pill fusion (`480/0.76`), collision bump (`520/0.58`), rail swell (`460/0.80`), count roll (`340/0.90`), bar bounce (`380/0.74`).
- Anti-collision pill fusion: cache rendered `offsetWidth` only on text change; clamp displayed `lo <= hi - minGap` (zero overshoot glitch); trigger fusion with hysteresis (`edgeGap < 8px` enter, `> 16px` exit) pulling separate pills into `midTipX ± mergedW*0.22` while the unified pill (`$lo–$hi`) blooms `scaleX(0.76→1)`.
- Gestures & A11y: `touch-none` + `setPointerCapture`; click histogram/track moves nearest thumb; drag active rail pans window when gap `>= 28px`; double-click resets; pushing past `minGap` bumps neighbor thumb. Two `role="slider"` buttons (`Arrow`, `Shift+Arrow` 5×, `Home`, `End`, focus lifts pill) + `sr-only role="status"`; reduced motion snaps.

3. Verify
- Thumbs never cross or flash equal values; pills fuse smoothly before touching; hovering histogram bars & middle rail previews interactivity; Light & Dark hierarchy crisp at 0% idle CPU.
