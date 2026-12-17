Build a borderless, pure-flat dark Tear-Off Ticket check-in motion component (Event Pass: "Admit One" -> "Checked in") modeled after real-world vertical paper-shearing biomechanics: dragging the right stub downward (or upward) unzips the vertical perforation seam tooth-by-tooth while pivoting the stub around the unbroken opposite hinge corner into a crisp V-shaped paper wedge (0 -> 22deg), delivering subtle ratchet micro-torque on the main pass as each of the 8 perforation stitches snaps open, until the final tooth breaks and the stub tumbles away under gravity while the checked-in main pass recoils and springs cleanly to center. Icons use lucide-react (ArrowDown, Check). Zero external CSS required; every token and physics constant below matches the live demo verbatim.

0. Start from what exists
- Inspect my project's stack (framework, styling setup, check-in / pass / voucher data, icon library, and reduced-motion utilities) and summarize briefly what you found.
- Before editing, ask me one at a time (marking the recommended option): (a) what ticket copy (eyebrow, title, seat/meta, tear label, confirmed label) and onCheckIn callback to connect, and (b) whether the torn pass should stay permanently checked in or allow click-to-reset. Wait for my go-ahead.

1. Ticket Silhouette & True Transparent Notches (pure flat, zero borders/shadows)
- Fixed logical stage 252×114px (with ResizeObserver proportional scaling clamped 0.72..1 only for narrow containers):
  - Left main ticket (178×114px, rounded-l-[14px] rounded-r-[4px], bg-[#212121] -> #242424 when checked in): transparent semicircular 7px cutouts at top-right and bottom-right via CSS radial-gradient mask-image (mask-composite: intersect) so the notches work over any background.
  - Right tear stub (74×114px, rounded-l-[4px] rounded-r-[14px], bg-[#292929], hover #313131): matching transparent top-left and bottom-left 7px notches, "Tear" + ArrowDown cue, touchAction: "none".
  - 8 vertical micro perforation stitches (1.5×5.5px bg-[#454545]) along the seam that brighten right ahead of the rip line (#7A7A7A, scaleX 1.35) and snap open sequentially top-to-bottom (or bottom-to-top when pulled upward).

2. Vertical Shearing Unzip, Hinge V-Wedge & Ballistic Detachment Physics
- Drive all transforms inside a single demand-driven rAF loop (dt clamped <= 32ms; stops cleanly when settled) and initialize imperatively inside useLayoutEffect (zero JSX inline transform/opacity on animated elements):
  - Pulling down sets stub transformOrigin = "0% 100%" (bottom-left unbroken hinge) and opens a clockwise V-wedge (peelX 0 -> 9.5px, peelY 0 -> +11px, rot 0 -> +22deg) over 68px vertical travel (with slight diagonal pull contributing 0.35x); pulling up mirrors cleanly around "0% 0%" (top-left hinge, counter-clockwise -22deg).
  - Each perforation stitch crossed injects a subtle vertical/rotational ratchet impulse (mainVy ±18, mainVRot ∓4.5) while the main pass leans slightly against the pull (mainY ±4.2px, mainRot ∓1.4deg).
  - Releasing early elastically springs the peel wedge back flush (stiffness 360, dampingRatio 0.74).
  - Completing the unzip (progress >= 1 or velocity-projected >= 0.88) snaps the final hinge: stub detaches seamlessly from its exact V-wedge pose with ballistic gravity (720 px/s²), angular spin, and fade, while the main pass recoils counter-directionally and springs (stiffness 270, dampingRatio 0.74) into optical center (x = 37px) revealing emerald Check + "Checked in" (#4ADE80).
- Clicking/tapping the stub (or pressing Enter/Space) plays a smooth 390ms top-to-bottom progressive unzip -> rip automatically so non-drag users get the exact same tactile sensation.

3. Accessibility & Reduced Motion
- Keep the tear stub <button> and post-tear reset <button> as independent siblings (never nested buttons), manage focus across tear/reset, announce outcomes via a dedicated sr-only role="status" aria-live="polite" node, and snap immediately without oscillation under prefers-reduced-motion: reduce.

4. Check
- Pulling the stub downward (or upward) peels a realistic V-shaped paper gap as the 8 perforation stitches snap open sequentially with tactile resistance; tearing through drops the stub away under gravity while the main pass springs level and centered into "Checked in"; clicking the stub triggers the full unzip cleanly.
