Build a Staged Status Pill (`react` only; zero external CSS/icons): a compact `38px` live loading capsule that springs its width to exact label typography across multi-stage copy (`Connecting` -> `Analyzing` -> `Generating` -> `Ready`), rolls labels through a vertically feathered slot with subtle active shimmer, morphs its `16px` ring spinner into a drawn emerald checkmark or damped-shake crimson `Failed · Retry` state.

0. Setup
- Inspect stack (framework, Tailwind/CSS, reduced-motion); confirm custom `stages` (`["Connecting", "Analyzing", "Generating"]`), `successLabel` (`"Ready"`), `errorLabel` (`"Failed"`), `retryLabel` (`"Retry"`), `stageDurationMs` (`1050ms`), and `autoRun` (`true`).

1. Visuals & Tokens (2D transforms, no static `will-change`)
- Capsule (`h-[38px] rounded-full px-[14px]`):
  - `loading`: Light `#FFFFFF ring-1 ring-black/[0.08] shadow-[0_1px_2px_rgba(0,0,0,0.04)]`, Dark flat `#1E1E1E` (zero ring/shadow).
  - `success`: Light `#EAF7EE text-[#14532D] ring-[#16A34A]/[0.18]`, Dark flat `#14271D text-[#86EFAC]` (zero ring/shadow).
  - `error`: Light `#FDECEC text-[#881337] ring-[#DC2626]/[0.18]`, Dark flat `#2B1519 text-[#FCA5A5]` (zero ring/shadow), revealing an inline `Retry` pill chip.
- Left `16×16` SVG icon (all 3 layers permanently mounted to prevent DOM reuse bugs): orbiting arc + stage progress track (`r=5.6`), emerald ring + drawn checkmark (`stroke-dashoffset`), crimson ring + drawn cross.
- Label slot (`h-[22px] overflow-hidden` with vertical alpha `mask-image` `18%..82%`): outgoing text slides up (`-12px`, blurs `1.6px`, fades out) while incoming rolls in from `+12px`; subtle horizontal shimmer sweeps while active.

2. Physics & Behavior (single demand-driven rAF, `dt<=32ms`, 0% idle CPU)
- Auto-measured width via off-flow mirror + `ResizeObserver` + `document.fonts.ready` (`w > 0` guard), animated by 2nd-order spring (`k=340, ζ=0.78`).
- Springs (`k/ζ`): text roller (`360/0.84`), icon layer crossfade/scale (`420/0.76`), check/cross draw (`460/0.80`), stage ring progress (`280/0.86`), press squish (`540/0.72`), plus damped horizontal error shake (`6.2px * exp(-10.5t) * sin(48t)` over `420ms`).
- Click interaction: clicking mid-run triggers `Failed · Retry` shake; clicking `Failed` retries immediately; clicking `Ready` replays cleanly.
- A11y & Perf: focusable `<button>` with contextual `aria-label` + `sr-only role="status"`; halts rAF at 0% CPU when settled, hidden, or under `prefers-reduced-motion: reduce`.

3. Verify
- Capsule width springs smoothly to hug each stage word with zero clipping; labels roll vertically with soft edge feather; `Ready` turns emerald with drawn check; clicking mid-run shakes into `Failed · Retry` and clicking again retries cleanly in Light & Dark at 0% idle CPU.
