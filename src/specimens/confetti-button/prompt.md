Build a drop-in Confetti Button (`react` only; zero external CSS/libraries): a clean `40px` pill button with a spring-cocking party-popper icon that immediately fires a symmetrical 50/50 Retina `<canvas>` burst behind the pill — combining a pill-hugging shockwave halo, glowing firework sparks with 2nd-beat mid-air crackle blooms, and 3D depth confetti + sinuous serpentine streamers.

0. Setup
- Inspect stack (framework, Tailwind/CSS, reduced-motion); confirm custom `children`/`label` and `onClick`/`onCelebrate` callbacks vs default (`"Celebrate"`).

1. Visuals & Tokens (2D transforms, no static `will-change`)
- Button (`h-[40px] rounded-full px-[18px] gap-[8px] text-[13.5px] z-10`): Light obsidian `#141414` (`#FFF` text, `shadow-[0_2px_8px_-2px_rgba(0,0,0,0.24)]`, hover `#242424`); Dark flat matte `#F2F2F2` (`#141414` text, zero ring/shadow, hover `#FFF`). Minimal `15×15px` inline geometric party-popper SVG cocks back on hover (`-7°`) and press (`-14°`), then kicks forward (`+14°`) on fire.
- Overflowing Retina `<canvas>` layered behind button (`z-0` inside `isolate`, `-inset-x-[152px] -top-[144px] -bottom-[110px]`, `dpr<=2`, `ResizeObserver` `w>0` using untransformed `offsetWidth/offsetHeight`):
  - Light palette: confetti `#F43F5E`/`#F59E0B`/`#3B82F6`/`#10B981`/`#8B5CF6`/`#EC4899`; rich sparks `#EA580C`/`#E11D48`/`#D97706`/`#2563EB`/`#059669`.
  - Dark palette: confetti `#FCD34D`/`#FB7185`/`#38BDF8`/`#34D399`/`#C084FC`/`#F4F4F5`; luminous sparks `#FEF08A`/`#FBBF24`/`#FB7185`/`#7DD3FC`/`#FFF` with soft `2.9×` outer glow stroke.

2. Physics & Behavior (single demand-driven rAF, `dt<=32ms`, 0% idle CPU)
- Button Springs (`k/ζ`): press compression (`640/0.76`), upward recoil pop (`520/0.56`), icon cock-back (`440/0.78`), fire kick (`500/0.52`).
- 50/50 2-Beat Celebration (`MAX_PARTICLES=260`; rapid clicks within `900ms` escalate combo energy `1.0× → 1.13× → 1.26×`):
  - Pill-hugging stadium shockwave halo expanding uniformly off the exact `btnW×btnH` outline (`maxPad=24px`, `300ms`).
  - Beat 1 Firework Sparks (`22`, `0.32–0.54s`): focused upper-arc fan (`180–340px/s`, `drag=0.055^dt`, `g=130`), velocity-tapered trails + bright tip + late twinkle; Beat 2 (`145–245ms`): 3–4 mid-air apex crackle blooms (4-point glint flash + 7 radial micro-sparks each).
  - 3D Depth Confetti (`28`, `1.15–1.9s`): depth scale `z ∈ [0.76..1.18]`, sinuous curved serpentine streamers (`32%`), 3D flipping ribbons with darkened back-face (`40%`), diamonds (`16%`), dots (`12%`), `drag=0.082^dt`, buoyant flutter drift (`72–84px/s`).
- A11y: native `<button>`, keyboard `Enter`/`Space`, `sr-only role="status"`; `prefers-reduced-motion` skips particles for a quiet capsule halo pulse.

3. Verify
- Hover/press cocks the popper icon; clicking fires a pill-hugging halo + upper spark fan + mid-air apex crackles + curved streamers & 3D confetti cleanly behind the label; rapid clicks escalate smoothly; rAF halts at 0% idle CPU once settled in Light & Dark mode.
