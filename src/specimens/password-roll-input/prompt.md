Build an ultra-minimal, borderless pure-flat dark Password Roll Input component (just a single clean input bar—no outer labels, borders, or light beams) featuring a staggered per-character vertical roll transition between masked dots and cleartext, native newly-typed character auto-masking, a living SVG eye trigger with flexible Bezier eyelids and gaze-tracking pupil, and a dual-mode "Click to lock · Hold to peek" interaction. Zero external CSS required; every token and spring constant below matches the live demo verbatim.

0. Start from what exists
- Inspect my project's stack (framework, styling setup, existing password/form input primitives, and reduced-motion utilities) and summarize briefly what you found.
- Before editing, ask me one at a time (marking the recommended option): (a) whether to bind this to a controlled form field (value/onChange or react-hook-form) or keep it standalone, and (b) whether to enable the native 450ms newly-typed character peek while typing in hidden mode. Wait for my go-ahead.

1. Ultra-Minimal Pure-Flat Housing & Per-Character Vertical Roll (zero borders, zero beams)
- Single clean field: h-[48px] w-[264px] max-w-full rounded-[14px] pl-[16px] pr-[8px], pure-flat tonal shift bg-[#1B1B1B] -> bg-[#222222] on focus or reveal (zero 1px borders, zero drop shadows, zero header/footer chrome).
- Monospace 1:1 roll viewport: real accessible <input> (font-mono 14.5px text-transparent caret-[#FAFAFA]) overlaid pixel-for-pixel above a row of w-[1ch] h-[26px] vertical roll cells wrapped in a soft vertical edge mask ([mask-image:linear-gradient(180deg,transparent_0%,black_22%,black_78%,transparent_100%)]).
  - Each character slot holds a 5px muted dot (#8A8A8A) and the corresponding cleartext glyph (#FAFAFA).
  - Revealing rolls each slot independently with a crisp 17ms left-to-right stagger (dot translates 0 -> -17px & fades out; cleartext springs +17px -> 0 & fades in). Hiding reverses cleanly right-to-left with a 14ms stagger.
  - Native typing feel: while hidden, each newly typed character appears immediately as cleartext for 450ms, then rolls smoothly down into a dot (typing another character rolls the previous one immediately).
- Right-hand living 24x24 cubic-Bezier SVG eye (Lucide/SF-Symbols proportions, strokeWidth 1.75) inside a 32x32 rounded-[10px] trigger: gracefully closed downward arc with 3 delicate retractable short lashes at rest (zero jagged slash or background mask artifacts); smoothly lifts into a symmetrical almond aperture revealing a clean single gaze-tracking pupil clipped cleanly by the eyelids.

2. Dual-Mode Hold-to-Peek / Click-to-Lock Physics & Accessibility
- Single demand-driven rAF loop drives 2nd-order springs for every active character slot (k=290, c=25), eyeOpen (k=280, c=23), button press scale (k=420, c=28), and pupilX/Y gaze (k=170, c=21), stopping cleanly at 0% CPU when settled (dt clamped <= 32ms). Initialize imperative transforms/opacities synchronously in useLayoutEffect.
- Dual pointer state machine (setPointerCapture): pointerdown enters "peeking" immediately (zero latency); pointerup checks hold duration—if < 230ms upgrades to locked "visible", if >= 230ms snaps cleanly back to "hidden". Clicking while locked "visible" closes back to "hidden".
- Accessibility: real <input type="password"|"text" aria-label="Password">, Enter/Space keyboard toggle with aria-pressed and descriptive aria-label, sr-only role="status" aria-live="polite" mode announcements, and prefers-reduced-motion support (snaps characters instantly without roll or gaze motion).

3. Check
- Clicking the eye ripples dots cleanly into cleartext left-to-right and locks open; holding peeks and rolls cleanly back to dots on release; typing while hidden briefly shows the latest character before rolling it into a dot.
