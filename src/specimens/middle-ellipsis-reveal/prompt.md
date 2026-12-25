Build a crisp, Finder/IDE-grade Middle-Ellipsis Reveal component: a single compact monospace filename capsule (`lookdesign ··· v4.fig`) that preserves both the leading stem and file extension while collapsing the middle into a subtle ellipsis chip. Hovering, focusing, or tapping smoothly unzips the center via a 2nd-order spring—parting the leading and trailing text symmetrically left and right as hidden characters expand and fade in—and clicking copies the full filename with a quiet green checkmark swap. Zero external icon libraries required; imports only `react`.

0. Start from what exists
- Inspect my project's stack (framework, styling setup, monospace font tokens, and reduced-motion utilities) and summarize briefly what you found.
- Before editing, ask me one at a time (marking the recommended option): (a) whether to keep click-to-copy with the inline green checkmark swap or make click purely toggle pinned expansion, and (b) whether to keep the default `headChars={10}` / `tailChars={6}` split (`lookdesign ··· v4.fig`) or customize for file hashes / URLs. Wait for my go-ahead.

1. Geometry & Visual Tokens (zero harsh borders, zero static `will-change`, 2D `translate` only)
- Capsule (`h-[38px] rounded-[12px] px-3.5 font-mono text-[12.5px] tracking-[-0.015em]`): resting embedded L1 pill (`bg-[#1D1D1D] ring-1 ring-inset ring-white/[0.05]` dark / `bg-[#F3F3F3] ring-1 ring-inset ring-black/[0.06]` light); expanded lifts cleanly (`bg-[#242424] ring-white/[0.09]` dark zero shadow / `bg-[#FFFFFF] ring-black/[0.08] shadow-[0_6px_18px_-4px_rgba(0,0,0,0.07)]` light).
- Leading `14x14px` document icon cross-fades & scales cleanly (`scale 1 <-> 0.5`, `200ms cubic-bezier(0.22, 1, 0.36, 1)`) into a green checkmark (`#4ADE80` dark / `#16A34A` light) on copy.
- Text hierarchy: leading stem and tail stem use primary ink (`#FAFAFA` dark / `#141414` light), hidden middle uses softer body ink (`#B5B5B5` dark / `#525252` light), extension (`.fig`) uses muted ink (`#8A8A8A` dark / `#6E6E6E` light), and the resting `···` sits inside an `18px` soft micro-chip (`bg-white/[0.08]` dark / `bg-black/[0.06]` light).

2. Interruptible 2nd-Order Spring Zipper Engine (stops at 0% CPU when settled)
- Invisible monospace probes measure exact widths of the `···` chip and the hidden middle substring (re-measuring on `document.fonts.ready` and `ResizeObserver`, ignoring `<= 0` under `display: none`).
- Single demand-driven `rAF` loop (`dt <= 32ms`) drives:
  - Zipper progress `p` (`k=340, zeta=0.78`): simultaneously compresses the `···` slot (`ellipsisW -> 0px`, `scale 1 -> 0.72`, `opacity 1 -> 0`) while expanding the middle slot (`0px -> middleW`, inner `opacity 0 -> 1`, `scale 0.92 -> 1`). Because the capsule is centered, both ends glide symmetrically outward.
  - Tactile click scale spring (`k=520, zeta=0.66`) producing a crisp `0.96 -> 1` press confirmation.
- Pure 2D transforms only (`"none"` at identity).

3. Interaction, Touch, Accessibility & Reduced Motion
- Desktop hover or keyboard focus unzips smoothly and retracts on leave/blur; clicking copies the full filename to clipboard (`navigator.clipboard` with legacy fallback) and holds expanded briefly during the `1350ms` checkmark state.
- Touch devices: first tap unzips and pins open; second tap copies; tapping outside zips back closed.
- Exposes `aria-expanded`, full-filename `aria-label`, polite `sr-only role="status" aria-live="polite"` copy confirmation, `Escape` to collapse, and instant snapping under `prefers-reduced-motion: reduce`.

4. Check
- At rest it renders cleanly as a single compact pill `lookdesign ··· v4.fig`; hovering smoothly unzips the middle symmetrically without text wrap or jump; clicking triggers tactile recoil, copies the full filename, and swaps the file icon to a crisp green checkmark; moving away zips smoothly back into the middle ellipsis.
