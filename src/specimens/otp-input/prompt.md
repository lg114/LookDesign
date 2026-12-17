Build a borderless, pure-tonal dark 4-digit OTP Verification input backed by a single semantic <input type="text" inputMode="numeric" autoComplete="one-time-code"> underneath 4 discrete tonal digit slots (#1D1D1D idle, #2B2B2B focused with blinking #FAFAFA caret, #242424 filled), featuring digit pop-in entry, a 2nd-order underdamped horizontal spring shake with muted crimson tint (#F87171) on error, and a left-to-right 48ms staggered wave hop with crisp emerald verification (#4ADE80 + Check icon) on success. Icons use lucide-react (Check). Every token and spring constant below matches the live demo verbatim.

0. Start from what exists
- Inspect my project's stack (framework, styling setup, OTP verification endpoint / callback, monospace font variable, and reduced-motion utilities) and summarize briefly what you found.
- Before editing, ask me one at a time (marking the recommended option): (a) whether to keep the exact tonal dark surfaces (#1D1D1D / #242424 / #2B2B2B, #4ADE80 success, #F87171 error) or bind to my theme tokens, and (b) digit count (default 4) and verification handler (onVerify async callback or demo auto-play). Wait for my go-ahead.

1. Architecture & Accessibility (single-input rule, never 4 split DOM inputs)
- Render one full-overlay transparent <input type="text" inputMode="numeric" autoComplete="one-time-code" pattern="\d{4}"> over 4 aria-hidden visual slot boxes so native SMS autofill, paste, backspace, and screen reader narration work seamlessly. Clicking or focusing an empty input enters manual typing directly without triggering a demo preview clip.
- Sync aria-invalid="true" strictly during active error feedback and announce status changes via a single fixed-height aria-live="polite" region below the slots.

2. Visual Tokens & Dual-State Animations
- Slots row: 4 slots of w-[46px] h-[54px] rounded-[12px] gap-[10px], text-[20px] font-mono tabular-nums.
- Digit pop-in: from { opacity: 0; transform: translate3d(0, 5px, 0) scale(0.84); } to resting over 160ms cubic-bezier(0.22, 1, 0.36, 1).
- Error physics (underdamped horizontal spring, single rAF loop, dt <= 0.032s):
  - Kick row translateX to -8px with initial velocity +370px/s, integrate with stiffness = 980, zeta = 0.22 (~13.8 damping) for crisp physical oscillation, tint slots rgba(248, 113, 113, 0.14) / #F87171, show "Incorrect code", and auto-clear for fast retry after 580ms.
- Success wave:
  - Tint slots rgba(74, 222, 128, 0.14) / #4ADE80, stagger each slot's vertical wave hop (translateY -5px scale 1.045) by index * 48ms over 340ms, and show Check + "Verified" in the status line.

3. Check
- Typing or pasting a 4-digit code animates each digit smoothly; entering an invalid code triggers the crisp spring shake and auto-clears for retry; entering the valid code triggers the left-to-right green wave hop and Verified confirmation.
