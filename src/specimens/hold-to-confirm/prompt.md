Build a Hold-to-Confirm destructive button (`react` + `lucide-react` `Trash2`/`Check`, zero external CSS): split-contrast crimson `clip-path` sweep (`"Hold to delete"` → `"Deleted"`), scale squeeze/pop spring, late tremor, elastic retreat, and confirmation halo ring.

0. Setup
- Inspect stack (framework, styling, destructive callbacks, reduced-motion); confirm dark/light tokens (`#222/#CF3040` / `#EFEFEF/#DC2626`) vs theme tokens, `holdDurationMs` (`920`), labels, and auto-reset (`1450ms`) before editing.

1. Visuals & Tokens
- Button: `156×40px rounded-[11px]`, `touchAction: "none"`. Idle/hover: `#222/#2B1F21` (`#E5E5E5`) dark; `#EFEFEF/#F9E6E7` (`#141414`) light. `Trash2` (`14px`, `strokeWidth=1.85`): `#DF737B→#F49097` / `#C8323C→#DC2626`.
- Split-contrast overlay: absolute `inset-0` (`bg-[#CF3040]` / `bg-[#DC2626]`, `text-white`), clipped `inset(0 ${(1-p)*100}% 0 0 round 11px)` via default CSS class + `useLayoutEffect` (no JSX inline `clipPath`).
- Halo: `border-[1.5px] rounded-[11px]` (`#E5484D` / `#DC2626`).

2. Physics & Behavior
- Single demand-driven rAF (`dt<=32ms`, 0% idle CPU), 2D `translate(x,0) scale(s)`, no static `will-change`.
- Charge (`0.92s`): scale spring `480/0.62` targets `0.955`; tremor `sin(now*0.095)*0.65px` above `74%`. Early release retreats with `accel=9.5` (`v=0.65`).
- Confirm (`100%`): pop `scale=1.055, v=1.8`, halo `0.48s easeOutCubic` (`scaleX 1.09, scaleY 1.28, op 0.5→0`), cross-slide to `Check + confirmedLabel` (`180–220ms`), fires `onConfirm()`, auto-resets after `1450ms` (`v=1.4`).
- A11y: `setPointerCapture` + non-repeat `Space`/`Enter`; cancels on blur/hidden. Separate `sr-only role="progressbar"` (imperative `5%` steps) + `sr-only role="status" aria-live="polite"` (`Holding`/`50%`/`Cancelled`/confirmed). `prefers-reduced-motion: reduce` charges & confirms without squeeze/tremor/halo.

3. Verify
- Hold sweeps crimson cleanly; early release snaps back; 100% pops to `Check + "Deleted"` with single halo and auto-resets to 0% CPU.
