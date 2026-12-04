import type { SpecimenDocs } from "@/specimens/types";

export const docs: SpecimenDocs = {
  prompt: `Apply Optical Type Scale & Alignment rules to editorial cards, release notes, or narrative UI blocks so headings tighten optically, micro labels breathe, and reading measure never stretches past 58ch. Every value below comes from the working demo and is a sensible default, not a rigid lock — reuse my existing theme and typography tokens where they exist.

0. Start from what exists
- Inspect my project's font stack, CSS tokens, typography scale, dark/light surfaces, and existing article/hero/card components, and summarize briefly what you found.
- Before editing, ask me one at a time (marking the recommended option): (a) whether to refactor existing editorial/card headings or build an interactive playground specimen, (b) my base body font size & script (Latin / CJK / mixed), and (c) whether to include an interactive Guides & width-scrubbing overlay (only in dev/demo vs always off in production). Wait for my go-ahead.

1. Visual & Material Tokens (interactive showcase defaults)
- Deep neutral darkroom backdrop (adapt cleanly if light theme): radial-gradient #171717 → #101010 → #0A0A0A; hairline-free resizable card (default 520px, draggable 270–700px clamped by min(700, stageWidth - 48), rounded-[12px], bg-white/[0.018]).
- Borders: 1px solid rgba(255,255,255,0.06) in clean mode; 1px dashed rgba(255,255,255,0.14) (rgba(91,134,255,0.55) while resizing) when Guides are ON.
- Ink scale: micro eyebrow #A3A3A3, display headline #FFFFFF, body #D4D4D4, metadata telemetry #858585, optical guides/badges #5B86FF & #8CAAFF.

2. Optical Typography & Math (defaults: scale 1.28×, tracking 1.0×, leading 1.0×)
- Compute baseBodyPx = 15 (proportional in smaller previews), displayPx = round(baseBodyPx * scale^3.05 * 10) / 10, eyebrowPx = max(9, round(baseBodyPx * 0.74 * 10) / 10), and scaleNorm = (scale - 1.12) / 0.30.
- Inverse tracking compensation: as display scale rises, tighten display tracking negatively to -(0.016 + scaleNorm * 0.026) * trackingMult em while opening micro eyebrow tracking positively to +(0.065 + scaleNorm * 0.025) * trackingMult em.
- Asymmetric leading & hang: lock display leading tighter than body via 1.08 + (leadingMult - 1) * 0.22 (around 1.2 if setting full-em CJK display headlines); body lineHeight = 1.65 * leadingMult. Hang display headline left margin -0.03 * (0.6 + 0.4 * scaleNorm)em for optical stem alignment.
- Measure & wrapping: apply text-wrap: balance on headlines, text-wrap: pretty and maxWidth: 58ch on paragraphs, and font-mono tabular-nums on hairline-free footer metadata.

3. Interactive Resize & Guides
- Provide a pointer-captured right-edge resize handle (symmetric dx * 2 resize, double-click reset 520px, 3×32px thumb growing to 40px #5B86FF on drag) plus a localized Guides ON/OFF pill showing tracking/leading badges and a dashed max 58ch safety boundary whenever container width exceeds 58ch.
- In non-interactive preview mode, oscillate width smoothly between 340px and 640px over a 5200ms cosine cycle until user interaction.

4. Keep it cheap & Fallbacks
- Derive all scale/tracking/leading styles directly from pure math in render (no DOM text-box re-measurement loops or layout thrashing). Under prefers-reduced-motion: reduce, stop autonomous width oscillation and keep static default 520px width.
- On static/production cards without interactive inspection, emit CSS variables (--type-scale, max-w-[58ch], text-balance, tabular-nums) with zero JS overhead.

5. Check
- Stretching a card from 270px to 700px never stretches body copy beyond 58ch, while headlines stay balanced without orphan single words.
- Raising Scale visibly tightens headline tracking while opening eyebrow tracking; zero horizontal dividers or cramped borders.`,
  skillMd: `# Optical Type Scale & Alignment

## When to Use
- Release notes, product announcements, editorial headers, documentation hero lockups, and any real-world card where version tags, display headings, and body copy must stay optically balanced across container widths.

## Visual & Material Tokens
- **Backdrop & Frame**: \`radial-gradient(ellipse at 50% 0%, #171717 0%, #101010 62%, #0A0A0A 100%)\`; card frame \`rounded-[12px] px-8 py-7 bg-white/[0.018]\` with \`1px solid rgba(255, 255, 255, 0.06)\` (or dashed \`rgba(255, 255, 255, 0.14)\` / active \`rgba(91, 134, 255, 0.55)\` when Guides are ON).
- **Color Scale**: Micro eyebrow \`#A3A3A3\`, display headline \`#FFFFFF\`, body copy \`#D4D4D4\`, telemetry \`#858585\`, optical guide badges/rules \`#5B86FF\` & \`#8CAAFF\`.

## Optical Typography Grammar
- **Inverse Tracking Compensation**: As modular \`scale\` (\`1.12×–1.42×\`) grows, display tracking must tighten negatively while micro labels open wider positively so stem density reads evenly:
  - \`scaleNorm = (scale - 1.12) / (1.42 - 1.12)\`
  - Display tracking: \`-(0.016 + scaleNorm * 0.026) * trackingMult\` em
  - Micro eyebrow tracking: \`+(0.065 + scaleNorm * 0.025) * trackingMult\` em
- **Asymmetric Leading Compression**: Never reuse body \`1.65\` line-height on large headings. Lock display leading tightly via \`1.08 + (leadingMult - 1) * 0.22\` while driving body copy at \`1.65 * leadingMult\`.
- **Measure Clamping & Optical Hang**: Cap paragraph width strictly at \`max-width: 58ch\` (never letting lines stretch unbounded on wide screens), apply \`text-wrap: balance\` on headings and \`text-wrap: pretty\` on body copy, and hang display headlines \`margin-left: -0.03 * (0.6 + 0.4 * scaleNorm)em\` so curved stems align cleanly with smaller body edges.
- **Hairline-Free Telemetry**: Keep metadata rows in \`font-mono tabular-nums\` with zero horizontal dividers.

## Reference Equations
\`\`\`ts
const baseBodyPx = 15;
const displayPx = Math.round(baseBodyPx * Math.pow(scale, 3.05) * 10) / 10;
const scaleNorm = (scale - 1.12) / (1.42 - 1.12);

const displayTrackingEm = -(0.016 + scaleNorm * 0.026) * trackingMult;
const eyebrowTrackingEm = (0.065 + scaleNorm * 0.025) * trackingMult;
const displayLeading = 1.08 + (leadingMult - 1) * 0.22;
const bodyLeading = 1.65 * leadingMult;
const opticalHangEm = -0.03 * (0.6 + scaleNorm * 0.4);
\`\`\`

## Responsive Guide Mechanics
- Support pointer-captured right-edge width scrubbing (\`270px–700px\` via symmetric \`dx * 2\`, double-click reset \`520px\`, pill handle expanding from \`32px\` \`white/35\` to \`40px\` \`#5B86FF\` while dragging), rendering a dashed \`max 58ch\` right boundary guide whenever container width exceeds \`58ch\`.
- Expose a localized \`Guides\` toggle (\`ON / OFF\`) and run a \`5200ms\` cosine width sweep (\`340px ↔ 640px\`) in non-interactive preview mode; stop all oscillation under \`prefers-reduced-motion: reduce\`.
- **Check**: verify resizing from \`270px\` to \`700px\` keeps paragraphs capped at \`58ch\`, headlines never wrap orphan single words, and raising \`scale\` tightens headline tracking while opening eyebrow tracking.`,
};
