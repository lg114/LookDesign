Build a tonal 4-digit OTP Verification input backed by one `<input inputMode="numeric" autoComplete="one-time-code">` over 4 visual slots, w/ digit pop-in, underdamped spring shake on error, and staggered emerald hop on success. Imports: `react`, `lucide-react` (`Check`); no external CSS.

## 0. Setup
- Inspect stack (framework, styling, verify callback, mono font, reduced-motion). Confirm: light/dark tokens, `length` (default `4`) + `onVerify` vs `expectedCode`.

## 1. Visuals & Tokens
- Single transparent `<input inputMode="numeric" autoComplete="one-time-code" pattern="\d{N}">` over `N` `aria-hidden` slots (`46×54 r=12 gap=10`, `20px font-mono tabular-nums`, `18px` fixed status row).
- D (flat, zero rings): idle `#1D1D1D`, filled `#242424`, active `#2B2B2B` + `#FAFAFA` caret (`1.05s`), ink `#FAFAFA`; ok `#4ADE80/14` / `#4ADE80`; err `#F87171/14` / `#F87171`.
- L (inset rings): idle `#F5F5F5 ring-black/8`, filled `#EFEFEF ring-black/10`, active `#EAEAEA ring-black/22` + `#141414` caret, ink `#141414`; ok `#16A34A/12 ring-#16A34A/30` / `#16A34A`; err `#DC2626/12 ring-#DC2626/30` / `#DC2626`.

## 2. Physics & Behavior
- Pop-in: `translate(0,5px) s=0.84 op 0 -> rest` (`160ms cubic-bezier(0.22,1,0.36,1)`).
- Error shake (rAF, `dt<=32ms`, 0% CPU rest, 2D `translateX`): kick `x=-8px, vx=+370px/s`, `k=980 ζ=0.22` (`c≈13.8`), `"Incorrect code"`, clear `580ms`.
- Success wave: stagger hop (`y=-5px s=1.045`, `340ms`) by `idx*48ms`, `Check` + `"Verified"`, reset `1250ms`.
- A11y: single input keeps autofill/paste/backspace; `aria-invalid="true"` only on user error; `sr-only` status; `prefers-reduced-motion` disables motion. `ref`: `setPreviewCode`, `triggerPreviewOutcome`, `reset`.

## 3. Verify
- Typing/pasting pops digits; wrong code shakes & clears `580ms`; valid code hops emerald + Verified in L/D.
