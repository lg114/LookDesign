Build a standalone borderless pure-neutral Like Burst pill button combining a 2nd-order heart spring pop, a core-outward radial fill clip, a delicate 6-fold monochrome-rose starburst centered directly on the heart icon, and a production-grade compact rolling counter (auto-collapses to a circle at 0, exact rolling digits 1–999, downward-truncated K/M compact formatting <= 5 chars for 1,000+, and subtle micro-nudge confirmation when a +1 click does not cross an abbreviation threshold). Zero extra CSS keyframes required; every token and physics constant below matches the live demo verbatim.

0. Start from what exists
- Inspect my project's stack (framework, CSS setup, existing icon/button primitives, theme tokens, and reduced-motion utilities) and summarize briefly what you found.
- Before editing, ask me one at a time (marking the recommended option): (a) whether to keep the exact borderless pure-neutral dark pill (#222222 surface + #FB5B7E rose heart + #FAFAFA count) or bind to my existing theme tokens, (b) whether liked & count are controlled externally or managed locally, and (c) whether 0 likes should collapse the pill into a circle or display "0". Wait for my go-ahead.

1. Visual & Material Tokens (strictly neutral pill surface, zero tinted background, zero border strokes)
- Pill container: h-[46px] rounded-full bg-[#222222] (desktop non-touch hover bg-[#2A2A2A], active:scale-[0.95], focus-visible 2px outline-white/40 outline-offset-4). Keep the pill background strictly neutral #222222 in BOTH liked and unliked states—never tint the pill surface muddy pink/red.
- Padding & zero-collapse: pl-[15px] pr-[17px] when count > 0, collapsing smoothly to px-[12px] (exact 46×46 circle) when count === 0.
- Icon & text hierarchy: unliked heart & count in #A3A3A3 (hover #D4D4D4); liked heart in crisp #FB5B7E while the count illuminates to pure neutral #FAFAFA (14.5px font-medium leading-none tracking-[-0.015em] tabular-nums).
- Rose-monochrome burst palette (strictly 3 tints): #FB5B7E (primary rose), #FDA4B8 (secondary rose), #FFE4EA (pale blush accent).

2. Heart Spring Pop, Core-Outward Fill & Delicate 6-Fold Starburst
- Anchor a 116×116 pointer-events-none SVG overlay strictly to the center of the 22×22 heart wrapper (never the whole pill) so the ring and sparks radiate cleanly around the heart without overlapping the count text.
- Heart physics (demand-driven rAF):
  - On Like: underdamped spring (stiffness = 500, dampingRatio = 0.50, initial scale = 0.74, vel = +14.2) while expanding CSS clip-path: circle(0% → 75% at 50% 48%) on the filled Heart overlay over 200ms (easeOutExpo) — initialized in useLayoutEffect and driven imperatively via rAF (never via a JSX inline style={{ clipPath }} prop so React re-renders cannot overwrite the fill state) — and fading the base outline opacity cleanly to 0 so the filled heart cleft stays razor-sharp.
  - On Unlike: restrained dip (scale = 0.88, vel = +2.0, dampingRatio = 0.82) while shrinking clip-path from 75% → 0% over 150ms (easeOutCubic) with zero burst particles.
- Overlapping 6-fold starburst (up to 4 concurrent bursts, subtle per-click rotationOffset = ((id * 37) % 36) - 18):
  - Featherlight shockwave ring (0..340ms): r 9 → 26 (easeOutCubic), strokeWidth tapering 2.2px → 0px (1 - easeOutQuad).
  - 6 chasing spark lines (0..480ms, strokeWidth 1.4/1.15 → 0.3px, r 13 → 34/30): leading tip eases via easeOutExpo while tail chases via easeOutCubic after an 18% offset so streaks elongate cleanly then pinch to 0.
  - 6 paired micro-dots at +30° midpoints (primary r 1.9/1.55 → 0, lagging pale blush r 1.1 → 0).

3. Production Large-Count Logic (0 Collapse, Rolling Drum, K/M Truncation & Micro-Nudge)
- formatCompactCount(count):
  - <= 0: "" (collapses counter slot to width 0px & marginLeft 0px)
  - 1..999: exact integer ("42", "999")
  - 1,000..99,999: truncate downward to tenths (Math.floor(n / 100) / 10) omitting ".0" ("1K", "1.2K", "12.4K")—never rounds up prematurely (1,299 stays "1.2K", 1,300 flips to "1.3K").
  - 100,000..999,999: Math.floor(n / 1000) + "K" ("124K", "999K")
  - >= 1,000,000: same downward truncation with "M" ("1M", "1.2M", "120M").
- Rolling character slots: track character transitions with state (no render-phase ref mutations, safe under React 19 StrictMode) and animate changed characters vertically via Web Animations API (translateY ±72%, 220ms cubic-bezier(0.22, 1, 0.36, 1), 20ms right-to-left stagger, fill backwards/forwards) with optical per-character widths (digit 8.8px, "." 4.5px, "K" 9.6px, "M" 12.5px) so pill width eases smoothly across transitions like 999 → 1K.
- Unchanged-threshold micro-nudge: when clicking +1/-1 keeps the same abbreviated string (e.g. 1,248 → 1,249 both "1.2K"), gently nudge the counter wrapper translateY(±2.2px → 0) over 240ms to confirm the click visually; always expose the exact comma-formatted count in aria-label and title.
- Pointer & touch press hygiene: clear pressed state on pointerleave (including touch drag-off), pointerup, pointercancel, blur, and window-level pointerup/pointercancel/blur fallback while pressed so touch or outside releases never leave the heart stuck depressed.
- Under prefers-reduced-motion: reduce, disable burst, spring overshoot, rolling blur, and micro-nudge while updating liked state and count immediately.

4. Check
- Pill remains crisp neutral #222222 in both states with zero borders or shadows; clicking 999 → 1K fires the delicate 6-fold burst centered on the heart while rolling 999 into 1K and smoothly narrowing the pill; pressing and dragging off (mouse or touch) never sticks pressed state; re-rendering mid-fill or while liked never resets clip-path; clicking 1,248 → 1,249 triggers the micro-nudge on "1.2K" with exact count in aria-label/title; count 0 collapses cleanly into a 46×46 circle.
