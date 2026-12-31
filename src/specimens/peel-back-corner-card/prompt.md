Build a Peel-Back Corner Card (`react` only; zero external CSS/icons): a minimalist `228×140px` (`16px` radius) Studio Pass whose bottom-right corner rests subtly curled (`30×28px`); dragging in any direction computes live 2D perpendicular-bisector paper-folding geometry to reveal a hidden invite key underneath, smoothly peeling off past `42%` area (or fast flick) and snapping back like stiff cardstock otherwise.

0. Setup
- Inspect stack (framework, Tailwind/CSS, reduced-motion); confirm custom `eyebrow`, `title`, `subtitle`, `serial`, `inviteCode` (`LD-042-K9`), `defaultPeeled`, `onPeeledChange`, and `onCopyCode`.

1. Visuals & Tokens (3-layer paper stack, zero SVG blur filters)
- Layer 1 (Hidden Base Cavity): Light recessed `#ECECEC` (`ring-1 ring-black/[0.07]`, soft L2 shadow); Dark flat matte `#1E1E1E` (zero rings/shadows). Shows emerald dot + `INVITE KEY`, mono `LD-042-K9`, working `Copy key` (`✓ Copied`), `VALID 24H` + corner hint dot, and a quiet `Fold` action.
- Layer 2 (Peelable Top Pass): Light `#FFFFFF` (`ring-1 ring-inset ring-black/[0.07]`); Dark flat matte `#282828` (zero rings). Left-aligned Swiss typography (`STUDIO PASS`, `042`, `Private Preview`, `Autumn · Zurich`) keeping the bottom-right corner clean. Dynamically clipped via CSS `clip-path: polygon(...)` against the half-plane `(X - M) · n <= 0`.
- Layer 3 (Real-Time 2D Fold Overlay SVG, `overflow-visible`, unique `useId()` defs):
  - Precomputed rounded-rect polygon (`4 × 9` arc vertices) clipped by `(X - M) · n >= 0` gives the exact exposed region `E`; reflecting `E` across crease bisector `L` (`X - 2((X-M)·n)n`) produces the exact rounded back-flap `B`.
  - Cylindrical paper shading: `userSpaceOnUse` `<linearGradient>` aligned from midpoint `M` to lifted tip `P` (crease trough -> bright cylindrical ridge at `18%` -> matte reverse -> tip lip; Light `#DCDCD9 -> #FCFCFB -> #F0F0ED -> #E6E6E3`, Dark flat `#212121 -> #3D3D3D -> #313131 -> #2B2B2B`), plus a `0.85px` crease highlight line.
  - Zero-filter shadows clipped strictly inside the card rounded rect: crease occlusion gradient onto `E` + three affine lift-scaled gradient-feathered penumbra layers under `B` pinned flush (`0px` offset) at the crease.

2. Physics & Tactile Feel (single demand-driven rAF, `dt<=32ms`, 0% idle CPU)
- Hover anticipation: desktop mouse proximity within `118px` of `(W, H)` gently curls the corner open toward the cursor (`230/0.82`).
- Direct 2D drag (`touch-none` + pointer capture): grabbing near the corner pins the tip 1:1 under pointer; grabbing mid-card blends relative delta; constrains outward pull past `(W, H)`. Tapping without dragging toggles open.
- Release decision: computes exact shoelace peeled area `area(E) / area(R)`. Past `0.42` (or inward flick `>= 520px/s` with `>= 0.14` area), sweeps smoothly past top-left (`205/0.86`, fading retreating flap over `0.86..1.0`); otherwise snaps back to resting curl with stiff cardstock elasticity (`360/0.62`, velocity inherited). Clicking `Fold` or base surface sweeps the sheet back down (`245/0.72`).
- A11y & Perf: focusable front pass (`role="button"`, `aria-expanded`, `Enter`/`Space`), `Escape` folds back, `sr-only role="status"`, `ResizeObserver` zero-width guard, `prefers-reduced-motion` instant snap, 0% idle CPU when settled.

3. Verify
- Curled corner invites grabbing at rest; dragging horizontally, vertically, or diagonally renders seamless zero-gap rounded folds with live crease shading; releasing early snaps back crisply; peeling past threshold reveals and copies `LD-042-K9`, and Dark Mode stays flat matte with zero outer shadow or white ring.
