import type { SpecimenDocs } from "@/specimens/types";

export const docs: SpecimenDocs = {
  prompt: `Build a standalone tactile pill number stepper (default range 0–14, initial 5) with ±1 taps, accelerating hold-to-repeat, rubber-band horizontal drag scrubbing, 2nd-order damped spring snap-back, and per-digit vertical rolling transitions. Every value below comes from the working demo and is a sensible default, not a rigid lock — match my project's theme and controls where they already exist.

0. Start from what exists
- Inspect my project's stack (framework, CSS setup, icon library, existing form/slider/button primitives, theme tokens, and reduced-motion helper) and tell me briefly what you found.
- Before editing, ask me one at a time (marking the recommended option): (a) which existing numeric inputs to upgrade vs keeping standalone, (b) min/max bounds and default value, and (c) whether the stepper should update a companion display (e.g., goal ring, total, or counter). Wait for my go-ahead.

1. Geometry, Theme & States
- Apple Light Mode surface defaults (adapt to host surface if dark): grouped canvas #F2F2F7, card surface #FFFFFF, secondary ink #8E8E93; keep the stepper self-contained so it drops cleanly into any layout.
- Pill track: 166×46px rounded-full (p-[3px], bg-[rgba(118,118,128,0.12)]), scaling proportionally in compact (92×28px) or medium (126×36px) slots; focus-visible 2px #007AFF outline.
- ± buttons: 42×40px rounded-full with 16px stroke-2 icons — #000000 default, #C7C7CC disabled at bounds, #007AFF active/dragging, #FF3B30 320ms flash when blocked at bounds, hover bg-black/[0.035], pressed bg-black/[0.06].
- Elevated white thumb: min-w-[58px] h-[40px] px-3.5 rounded-full bg-white, touch-action: none, triple shadow idle (0 3px 8px rgba(0,0,0,0.12), 0 3px 1px rgba(0,0,0,0.04), 0 0 0 0.5px rgba(0,0,0,0.04)), deepening on drag (0 6px 16px rgba(0,0,0,0.14) + subtle layers).

2. Interaction, Timing & Physics (defaults: stiffness 300, resistance 1.0, rate 1.0)
- Run a rAF simulation with dt clamped <= 0.032s. Support ±1 tap, hold-to-repeat (320ms initial delay, next interval max(58, 170 - stepCount * 14) / rate ms, while leaning thumb ±1.4px and track ±2.2px), mouse wheel (axis |dx|>|dy|?dx:-dy, ignore |delta| < 2), Arrow keys, and double-click toggle (3 ↔ 0).
- Horizontal drag: call setPointerCapture on pointerdown and prime lastRatchetTs = now - 160ms. Map pointer delta dx to rubber = sign(dx) * 26 * |dx| / (|dx| + 26 * resistance * 1.15); smooth chase thumbX += (rubber - thumbX) * min(1, dt * 28); pull outer track 16% (targetShellX = rubber * 0.16). Beyond a 10px deadzone, step every (320 - min(1, (|dx| - 10) / 86)^1.3 * 255) / rate ms.
- Release & secondary impulses: snap thumb back via 2nd-order spring (ratio = 0.58 + ((k - 140) / 320) * 0.2, damping = 2 * sqrt(k) * ratio, settle < 0.03px); track spring shellK = 0.9 * k (damping ratio 0.78, settle < 0.02px). Each step adds shellVel += dir * 30 and thumb tickVel += 1.8 against spring (1 - scale) * (360 + 0.6 * k) - tickVel * 28.
- Glyph avoidance & bounds: fade inactive opposing ± opacity to 1 - pull * 0.65 while nudging active ± outward ±1.5px and scale 1 - pull * 0.08. On blocked step at min/max, shake track via sin(t * 48) * exp(-t * 12) * 4.5 * dir over 0.34s.
- Autonomous showcase (when idle in preview): smoothly run a 4400ms cycle and yield permanently on the user's first pointer/key/wheel interaction.

3. Digit Rolling Drum
- Render digits right-to-left keyed by place value (ones=0, tens=1) inside 12×28px overflow-hidden slots (19px font-semibold tracking-[-0.025em] tabular-nums). Animate container width (count * 12px) over 220ms cubic-bezier(0.22, 1, 0.36, 1) so 9 ↔ 10 expands seamlessly.
- Vertical mask: linear-gradient(to bottom, transparent 0%, black 18%, black 82%, transparent 100%). Track {current, previous, dir, version} per slot with 24ms carry stagger and roll duration clamp(130, 320, round(360 - k * 0.52))ms cubic-bezier(0.22, 1, 0.36, 1): dir=1 enters translateY(72%→0%) & exits 0%→-72%; dir=-1 swaps signs, with opacity 0↔1, scale 0.92↔1, and blur 2.5px↔0.

4. Keep it cheap & Fallbacks
- Animate only transform and opacity/filter on composited elements; never mutate layout geometry inside rAF. Clear all hold/blocked timers and cancel rAF on unmount or pointercancel/blur.
- Expose role="spinbutton" with aria-valuemin, aria-valuemax, aria-valuenow. Keep the pill as the single focusable tab stop: Arrow keys step the value, while the ± buttons stay pointer affordances (tabIndex = -1) so keyboard users never tab through redundant duplicate controls. Under prefers-reduced-motion: reduce, disable auto-play, blur, and spring overshoot while keeping instant numeric steps and ± bounds.

5. Check
- Tapping ±, holding to accelerate, wheeling, Arrow keys, and dragging far outside the 58px thumb all step cleanly and snap smoothly to center.
- 9 ↔ 10 rolls tens/ones with staggered 24ms timing and smooth width breathing without clipping; hitting 0 or 14 flashes #D70015 and shakes gently.
- Zero active timers/rAF work after unmount, single-tab-stop Arrow-key stepping on the pill (the ± buttons are intentionally not tab stops), and crisp behavior with reduced motion on.`,
  skillMd: `# Tactile Number Stepper

## When to Use
- Any numeric input, quantity selector, quota picker, or compact control where a standalone pill needs both crisp \`±1\` taps and fluid horizontal scrubbing.

## Visual & Material Tokens
- **Surface Tokens (Apple Light Mode)**: Grouped canvas \`#F2F2F7\`, card surface \`#FFFFFF\`, primary ink \`#000000\`, secondary label \`#8E8E93\`, accent \`#007AFF\` (or \`#34C759\` when a goal threshold is reached).
- **Pill Track**: \`166×46px\` \`rounded-full\` (\`rgba(118, 118, 128, 0.12)\`) with \`3px\` inset padding and \`focus-visible\` \`#007AFF\` outline.
- **± Buttons**: \`42×40px\` \`rounded-full\` buttons with \`16×16px\` \`2\`-stroke icons (\`#000000\` default, \`#C7C7CC\` disabled at min/max, \`#007AFF\` while dragging/pressing, \`#FF3B30\` for \`320ms\` on blocked step, \`bg-black/[0.035]\` hover, \`bg-black/[0.06]\` active).
- **Elevated Thumb**: \`min-w-[58px] h-[40px] px-3.5\` \`bg-white rounded-full\` (\`touch-action: none\`).
  - Idle: \`0 3px 8px rgba(0, 0, 0, 0.12), 0 3px 1px rgba(0, 0, 0, 0.04), 0 0 0 0.5px rgba(0, 0, 0, 0.04)\`.
  - Dragging: \`0 6px 16px rgba(0, 0, 0, 0.14), 0 3px 1px rgba(0, 0, 0, 0.04), 0 0 0 0.5px rgba(0, 0, 0, 0.04)\`.
- **Typography**: Crisp geometric \`tabular-nums\` (\`19px\` \`font-semibold tracking-[-0.025em] text-[#1D1D1F]\`), each digit in a \`12×28px\` slot; counter wrapper animates width \`count * 12px\` over \`220ms cubic-bezier(0.22, 1, 0.36, 1)\`.

## Physics & Rolling Number Grammar
- **Rubber-band Drag (\`resistance = 1.0\`)**: Capture pointer on \`pointerdown\`, prime \`lastRatchetTs = now - 160\`, clamp \`dt <= 0.032s\`, map \`dx\` via \`rubber = sign(dx) * 26 * |dx| / (|dx| + 26 * resistance * 1.15)\` with fast chase (\`dt * 28\`) and coupled \`16%\` track shell pull (\`shellK = stiffness * 0.9\`, ratio \`0.78\`).
- **Velocity Ratchet (\`rate = 1.0\`)**: Outside a \`10px\` deadzone, compute \`intensity = min(1, (|dx| - 10) / 86)\` and step every \`(320 - intensity^1.3 * 255) / rate\` ms.
- **Hold-to-Repeat & Secondary Inputs**: Initial \`320ms\` delay followed by \`max(58, 170 - stepCount * 14) / rate\` ms repeats while leaning \`targetThumbX = dir * 1.4\` and \`targetShellX = dir * 2.2\`; also handle wheel (\`|delta| >= 2\`, axis \`|dx| > |dy| ? dx : -dy\`), \`Arrow\` keys, and double-click toggle (\`3 ↔ 0\`).
- **Spring Snap-back, Tick Pop & Glyph Compensation**: Snap back to \`0\` via a 2nd-order spring (\`stiffness = 300\`, ratio \`0.58 + ((k - 140) / 320) * 0.2\`, settle under \`0.03px\`); on each step add \`shellVel += dir * 30\` and \`tickVel += 1.8\` against \`(1 - tickScale) * (360 + k * 0.6) - tickVel * 28\`; fade opposite glyph to \`1 - pull * 0.65\` while shifting active glyph \`±1.5px\` and scaling \`1 - pull * 0.08\`.
- **Boundary Shake**: On blocked min/max attempts, run \`sin(t * 48) * exp(-t * 12) * 4.5 * dir\` over \`0.34s\`.
- **Per-Digit Rolling Drum**: Key slots right-to-left with \`{ current, previous, dir, version }\`, \`24ms\` carry stagger, mask \`linear-gradient(to bottom, transparent 0%, black 18%, black 82%, transparent 100%)\`, and duration \`clamp(130, 320, round(360 - k * 0.52))ms\` with \`cubic-bezier(0.22, 1, 0.36, 1)\` (\`dir=1\` uses \`in-up\`/\`out-up\`, \`dir=-1\` uses \`in-down\`/\`out-down\`).

## Reference Loop & Keyframes
\`\`\`css
@keyframes ratchet-digit-in-up {
  0% { opacity: 0; transform: translateY(72%) scale(0.92); filter: blur(2.5px); }
  100% { opacity: 1; transform: translateY(0%) scale(1); filter: blur(0px); }
}
@keyframes ratchet-digit-out-up {
  0% { opacity: 1; transform: translateY(0%) scale(1); filter: blur(0px); }
  100% { opacity: 0; transform: translateY(-72%) scale(0.92); filter: blur(2.5px); }
}
@keyframes ratchet-digit-in-down {
  0% { opacity: 0; transform: translateY(-72%) scale(0.92); filter: blur(2.5px); }
  100% { opacity: 1; transform: translateY(0%) scale(1); filter: blur(0px); }
}
@keyframes ratchet-digit-out-down {
  0% { opacity: 1; transform: translateY(0%) scale(1); filter: blur(0px); }
  100% { opacity: 0; transform: translateY(72%) scale(0.92); filter: blur(2.5px); }
}
\`\`\`

\`\`\`ts
const maxTravel = 26;
const absDx = Math.abs(rawDx);
const targetThumbX = dragging
  ? (Math.sign(rawDx) * maxTravel * absDx) / (absDx + maxTravel * resistance * 1.15)
  : 0;
const targetShellX = targetThumbX * 0.16;

const ratio = 0.58 + ((stiffness - 140) / 320) * 0.2;
const damping = 2 * Math.sqrt(stiffness) * ratio;
thumbVel += ((targetThumbX - thumbX) * stiffness - thumbVel * damping) * dt;
thumbX += thumbVel * dt;

shellVel += ((targetShellX - shellX) * (stiffness * 0.9) - shellVel * 2 * Math.sqrt(stiffness * 0.9) * 0.78) * dt;
shellX += shellVel * dt;
tickVel += ((1 - tickScale) * (360 + stiffness * 0.6) - tickVel * 28) * dt;
tickScale += tickVel * dt;

const shake = shakeTime >= 0 ? Math.sin(shakeTime * 48) * Math.exp(-shakeTime * 12) * 4.5 * shakeDir : 0;
\`\`\`

## Accessibility, Performance & Check
- Expose \`role="spinbutton"\` with \`aria-valuemin\`, \`aria-valuemax\`, \`aria-valuenow\` as the single keyboard tab stop: Arrow keys step the value while the \`±\` buttons stay pointer affordances (\`tabIndex={-1}\`) so keyboard users don't tab through duplicate controls. Add wheel support and \`touch-action: none\` on the draggable thumb.
- Animate composited transforms/blur only, clean up hold/blocked timers and \`rAF\` on unmount, and switch to instant updates under \`prefers-reduced-motion: reduce\`.
- **Check**: verify pointer capture works beyond thumb bounds, \`9 ↔ 10\` expands smoothly without clipping, bounds flash \`#D70015\` + shake, and \`0\` / \`14\` disable states read clearly.`,
};
