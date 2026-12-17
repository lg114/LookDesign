Build a standalone borderless monochrome Continuous Hold Like button that fires an immediate +1 on press down and streams an airy, anti-collision S-curve fountain of floating "+1" glyphs for as long as the user holds—zero outer progress rings, zero shockwave circles, zero external CSS keyframes required. Every token and physics constant below matches the live demo verbatim.

0. Start from what exists
- Inspect my project's stack (framework, styling setup, existing clap/like/upvote buttons, theme tokens, and reduced-motion utilities) and summarize briefly what you found.
- Before editing, ask me one at a time (marking the recommended option): (a) whether to keep the exact borderless pure-monochrome styling (#222222 button + #FAFAFA icon and floating +1s) or bind to my existing accent tokens, (b) whether there should be a per-user clap cap (default unlimited), and (c) whether total count should be controlled externally or managed locally. Wait for my go-ahead.

1. Visual & Material Tokens (strictly neutral R = G = B, flat borderless surfaces, zero outer rings or strokes)
- Main circle button: 56×56px rounded-full bg-[#222222] (desktop non-touch hover bg-[#2B2B2B]), touch-action: none, focus-visible 2px outline-white/40 outline-offset-4.
- Thumbs-up icon (20×20px in viewBox="0 0 24 24"): strokeWidth 1.75; muted outline #A3A3A3 at rest, crisp solid #FAFAFA fill with #222222 cuff separator line once engaged or holding.
- Floating "+1" glyphs: pure typography (font-semibold tracking-[-0.02em] tabular-nums) with subtle depth variation across 3 monochrome tints (#FAFAFA, #E4E4E4, #CCCCCC) and 13px–15px sizes; zero background pills or rings.
- Minimal centered total counter below (mt-3.5, 12.5px font-medium tabular-nums, #8A8A8A idle → #D4D4D4 engaged) with compact K formatting for >= 1,000.

2. Instant Press, Accelerating Hold Stream & Anti-Collision S-Curve +1 Fountain
- On pointerdown (with setPointerCapture) or non-repeating Space/Enter keydown: fire clap #1 immediately (+1) with zero pointerup delay.
- If held past 210ms, schedule continuous repeating claps accelerating smoothly from 162ms down to 95ms (max(95, 162 - step * 10)ms) until pointerup, pointercancel, or keyup—fast enough to feel gratifying while giving every floating "+1" clean breathing room.
- Rhythmic 2nd-order button & icon springs (demand-driven rAF, dt <= 0.032s):
  - Button spring (stiffness 520, ratio 0.58): settles at 0.94 while held, 1.00 when released, pulsing on every clap.
  - Icon spring (stiffness 460, ratio 0.50): lively bounce + alternating playful wrist tilt (-12° / -16°) on each clap.
- Anti-collision S-curve floating "+1" lifecycle (780ms, up to 12 concurrent glyphs, driven by a single persistent demand-driven rAF loop that wakes on spawn and sleeps once empty without tearing down between claps):
  - Cycle through a deterministic alternating horizontal lane table ([-20, 18, -6, 24, -14, 10, -24, 15, 2, -11, 21]) so consecutive "+1"s never stack on top of one another.
  - Trajectory: decelerating vertical rise (-26px to -92..-113px via easeOutCubic) + smooth horizontal fan-out + subtle sinusoidal air sway + gentle lean tilt (-8°..+8°).
  - 3-phase optical curve: crisp pop-in (0..14%: scale 0.55 → 1.08, opacity 0 → 1, blur 2px → 0px), weightless float (14..58%: scale settles 1.08 → 1.0), and soft mid-air dissolve (58..100%: opacity 1 → 0, scale 1.0 → 0.88, blur 0 → 1.5px).
- Accessibility: keep the button's aria-label synced to the committed post-release count (announcedCount), hide the fast-ticking visible counter with aria-hidden="true", and announce the final count once on release via a separate sr-only <span role="status" aria-live="polite" aria-atomic="true">.
- Under prefers-reduced-motion: reduce, disable springs and floating glyphs while keeping instant +1 and continuous hold increments active.

3. Check
- Tapping immediately increments +1 and floats a single crisp "+1" upward; holding continuously streams an airy, readable S-curve fountain of non-overlapping "+1"s with zero outer rings or clutter; releasing stops cleanly immediately.
