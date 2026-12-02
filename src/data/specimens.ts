import type { FilterCategory } from "@/lib/i18n";

export type SpecimenVisualId =
  | "tactile-ratchet-stepper"
  | "optical-type-scale"
  | "bilingual-text-morph"
  | "kyoto-entrance"
  | "launch-delay"
  | "ai-dot-matrix"
  | "tangerine-arc"
  | "four-series-scroll"
  | "toast-notification"
  | "loading-four-states"
  | "holo-3d-card"
  | "card-delete-exit"
  | "cloud-bubbles"
  | "shockwave-ring"
  | "library-continuity";

export interface DesignTokenSwatch {
  name: string;
  hex: string;
}

export interface SpecimenControl {
  key: string;
  labelZh: string;
  labelEn: string;
  min: number;
  max: number;
  step: number;
  defaultValue: number;
  unit?: string;
}

export interface Specimen {
  id: string;
  slug: string;
  visualId: SpecimenVisualId;
  titleZh: string;
  titleEn: string;
  categories: Exclude<FilterCategory, "all">[];
  /** Natural width / height ratio used by row-first JS masonry & CSS aspect-ratio */
  aspectRatio: number;
  hasVideo: boolean;
  /** Representative poster keyframe in [0, 1], never a blank black frame */
  posterProgress: number;
  /** Loop duration in milliseconds at 1x speed */
  durationMs: number;
  views: number;
  likes: number;
  /** Optional front-face live motion controls (omit when none exist — never render an empty bar) */
  controls?: SpecimenControl[];
  tokens?: DesignTokenSwatch[];
  typographyMeta?: string;
  layoutMeta?: string;
  cli?: string;
  introZh?: string;
  introEn?: string;
  prompt?: string;
  skillMd?: string;
  designNotesZh?: string[];
  designNotesEn?: string[];
}

export const SPECIMENS: Specimen[] = [
  {
    id: "LD-001",
    slug: "tactile-ratchet-stepper",
    visualId: "tactile-ratchet-stepper",
    titleZh: "弹性数字步进器",
    titleEn: "Tactile Number Stepper",
    introZh:
      "零多余包装的胶囊数字步进器，兼顾干脆的 ±1 点按与顺滑的横向拖拽变速体验。",
    introEn:
      "A standalone tactile pill stepper pairing crisp ±1 taps with fluid horizontal drag scrubbing.",
    categories: ["component", "motion"],
    aspectRatio: 1.25,
    hasVideo: true,
    posterProgress: 0.5,
    durationMs: 4600,
    views: 0,
    likes: 18,
    controls: [
      { key: "stiffness", labelZh: "弹簧刚度", labelEn: "Stiffness", min: 140, max: 460, step: 20, defaultValue: 300 },
      { key: "resistance", labelZh: "拖拽阻力", labelEn: "Resistance", min: 0.4, max: 1.8, step: 0.1, defaultValue: 1.0 },
      { key: "rate", labelZh: "连发速率", labelEn: "Rate", min: 0.5, max: 2.2, step: 0.1, defaultValue: 1.0, unit: "×" },
    ],
    prompt: `Build a standalone tactile pill number stepper (0–14, initial 3) in React, TypeScript, and Tailwind CSS — centered on a studio radial backdrop (#FFFFFF → #F5F5F7 → #EEEEF2), with no outer card or labels.
Visuals: 166×46px rounded-full track (p-[3px], bg-[rgba(120,120,128,0.12)]); 42×40px ± buttons with 16px stroke-1.85 icons (#1D1D1F, #C7C7CC at bounds, #007AFF active/dragging, #FF3B30 blocked flash 320ms, hover bg-black/[0.035], pressed bg-black/[0.06]); center white thumb (min-w-[58px] h-[40px] px-3.5 rounded-full, touch-action: none) with shadow (0 3px 8px rgba(0,0,0,0.12), 0 3px 1px rgba(0,0,0,0.04), 0 0 0 0.5px rgba(0,0,0,0.04); drag 0 6px 16px rgba(0,0,0,0.14)).
Physics (rAF dt<=0.032s, k=300, res=1.0, rate=1.0): Support ±1 clicks, hold-to-repeat (320ms delay, max(58, 170-n*14)/rate ms, lean thumb ±1.4px / track ±2.2px), wheel (|delta|>=2), Arrow keys, double-click toggle (3↔0), and captured-pointer horizontal drag: rubber = sign(dx)*26*|dx|/(|dx|+26*res*1.15), exponential chase dt*28, 16% track pull, stepping every (320 - min(1,(|dx|-10)/86)^1.3*255)/rate ms beyond 10px deadzone (first step primed -160ms). Release snaps back with 2nd-order spring (ratio=0.58+((k-140)/320)*0.2; track shellK=0.9*k, damp=0.78). Each step adds shellVel += dir*30 and thumb tickVel += 1.8 against spring (1-scale)*(360+0.6*k) - tickVel*28; opposing ± fades to 0.35 while active ± nudges ±1.5px / scale 0.92; bounds run sin(t*48)*exp(-t*12)*4.5*dir over 0.34s.
Digits: Key slots right-to-left (12×28px, 19px font-semibold tabular-nums, wrapper width count*12px eased 220ms), vertical mask (transparent 0%, black 18%–82%, transparent 100%), 24ms carry stagger, duration clamp(130,320,round(360-k*0.52))ms cubic-bezier(0.22,1,0.36,1). Track {current,previous,dir,version} per slot: dir=1 enters translateY(72%→0%) & exits 0%→-72%; dir=-1 swaps signs, with opacity 0↔1, scale 0.92↔1, blur 2.5px↔0.`,
    designNotesZh: [
      "支持单击、长按加速连发，以及按住中间白块左右拖曳连续变速，松手由二阶阻尼弹簧弹回居中。",
      "数字采用逐位垂直滚筒与上下羽化遮罩，24ms 进位错峰，9 ↔ 10 位数宽度平滑伸缩不硬跳。",
      "触达 0 / 14 边界触发轻度正弦阻尼回震；在 Demo 中可实时调节刚度、阻力与连发速率。",
    ],
    designNotesEn: [
      "Supports ±1 taps, accelerating hold-to-repeat, and horizontal drag scrubbing with 2nd-order spring snap-back.",
      "Per-digit vertical rolling drum with edge feathering, 24ms carry stagger, and smooth 9 ↔ 10 width easing.",
      "Damped sine boundary shake at 0 / 14 limits, with live stiffness, drag resistance, and repeat-rate controls.",
    ],
    skillMd: `# Tactile Number Stepper

## When to Use
- Any numeric input, quantity selector, quota picker, or compact control where a standalone pill needs both crisp \`±1\` taps and fluid horizontal scrubbing.

## Visual & Material Tokens
- **Studio Backdrop**: \`radial-gradient(ellipse at 50% 0%, #FFFFFF 0%, #F5F5F7 58%, #EEEEF2 100%)\` keeping focus solely on the pill stepper.
- **Pill Track**: \`166×46px\` \`rounded-full\` (\`rgba(120, 120, 128, 0.12)\`) with \`3px\` inset padding and \`focus-visible\` \`#007AFF\` outline.
- **± Buttons**: \`42×40px\` \`rounded-full\` buttons with \`16×16px\` \`1.85\`-stroke icons (\`#1D1D1F\` default, \`#C7C7CC\` disabled at min/max, \`#007AFF\` while dragging/pressing, \`#FF3B30\` for \`320ms\` on blocked step, \`bg-black/[0.035]\` hover, \`bg-black/[0.06]\` active).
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

## Accessibility
- Expose \`role="spinbutton"\` with \`aria-valuemin\`, \`aria-valuemax\`, \`aria-valuenow\`, keyboard arrow support, wheel stepping, and \`touch-action: none\` on the draggable thumb.`,
  },
  {
    id: "LD-002",
    slug: "optical-type-scale",
    visualId: "optical-type-scale",
    titleZh: "光学排版节奏与字距",
    titleEn: "Optical Type Scale & Rhythm",
    introZh:
      "以真实「版本更新日志」卡片演示光学排版法则，无需分割线即可建立清晰的主次秩序。",
    introEn:
      "Demonstrates optical typography hierarchy on a real release-note card with zero divider lines.",
    designNotesZh: [
      "反向字距补偿：字号越大的主标题自动收紧负字距，顶部小号眉题反而放宽正字距以防粘连。",
      "主次行高与行宽约束：标题行高紧锁 1.08，正文宽松保留 1.65 并严格封顶 58ch。",
      "可拖拽右边缘在手机窄宽至桌面宽屏间拉动，开启标尺即可直观看见 58ch 安全墙与实时排印读数。",
    ],
    designNotesEn: [
      "Inverse tracking compensation: display headlines tighten negatively while micro badges open wider to breathe.",
      "Asymmetric leading & measure: tight 1.08 headline leading vs 1.65 body leading clamped at max 58ch.",
      "Drag the right edge from 270px to 700px and toggle Guides to inspect the 58ch measure wall live.",
    ],
    categories: ["typography"],
    aspectRatio: 1.25,
    hasVideo: true,
    posterProgress: 0.45,
    durationMs: 5200,
    views: 0,
    likes: 14,
    controls: [
      { key: "scale", labelZh: "字阶比例", labelEn: "Scale", min: 1.12, max: 1.42, step: 0.02, defaultValue: 1.28, unit: "×" },
      { key: "tracking", labelZh: "字距补偿", labelEn: "Tracking", min: 0.4, max: 1.8, step: 0.1, defaultValue: 1.0, unit: "×" },
      { key: "leading", labelZh: "行高节奏", labelEn: "Leading", min: 0.75, max: 1.35, step: 0.05, defaultValue: 1.0, unit: "×" },
    ],
    prompt: `Apply Optical Type Scale & Alignment rules to an editorial or product card in React, TypeScript, and Tailwind CSS on a warm charcoal backdrop (radial-gradient #1B1A18 → #121110 → #0C0B0A).
Structure a resizable card (default 520px, pointer-captured right edge draggable 270–700px with dx*2 symmetric resize and double-click reset, rounded-[12px], bg-white/[0.018]) with 4 hairline-free typographic slots for the user's own copy:
1) Micro eyebrow (font-mono uppercase, base*0.74px, #9C978E) with widened positive tracking: (0.065 + scaleNorm*0.025)*trackingMult em (where scaleNorm = (scale - 1.12) / 0.30, default scale=1.28, trackingMult=1.0);
2) Display headline (#F5F3EE, font-semibold) with size base*(scale^3.05), tightened negative tracking -(0.016 + scaleNorm*0.026)*trackingMult em, compressed leading 1.08 + (leadingMult - 1)*0.22, left optical hang marginLeft: -0.03*(0.6 + 0.4*scaleNorm)em, and text-wrap: balance;
3) Body paragraph (#C9C4BA, base=15px) strictly clamped to maxWidth: 58ch with lineHeight 1.65*leadingMult and text-wrap: pretty;
4) Hairline-free tabular-nums mono metadata row (read-time/scope by default, or live scale/measure/leading telemetry when Guides are ON).
Include a localized Guides toggle (Guides ON/OFF) displaying live tracking/leading badges, dashed frame bounds, and a max 58ch boundary guide when width > 58ch, plus smooth 340px↔640px width animation in non-interactive preview mode.`,
    skillMd: `# Optical Type Scale & Alignment

## When to Use
- Release notes, product announcements, editorial headers, documentation hero lockups, and any real-world card where version tags, display headings, and body copy must stay optically balanced across container widths.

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
- Support pointer-captured right-edge width scrubbing (\`270px–700px\`, double-click reset \`520px\`), rendering a subtle \`max 58ch\` right boundary guide whenever container width exceeds \`58ch\`.
- Expose an interactive \`Guides\` toggle (\`ON / OFF\`) so users can switch between inspected optical guides and the clean production card.`,
  },
  {
    id: "LD-003",
    slug: "bilingual-text-morph",
    visualId: "bilingual-text-morph",
    titleZh: "中英平滑切换过渡",
    titleEn: "Bilingual Text Morph",
    introZh:
      "解决中英文长度差异导致的布局跳变，用短时长微模糊淡换与平滑宽度过渡稳住基线节奏。",
    introEn:
      "Prevents layout snap when toggling Chinese and English by pairing eased slot widths with a short blurred cross-fade and locked baselines.",
    designNotesZh: [
      "宽度平缓过渡：预测量中英文渲染宽度并显式过渡 width，相邻按钮顺滑让位而不是瞬间顶乱排版。",
      "基线对齐不跳动：活跃层保持 relative 占位、非活跃层 absolute 叠放，避免长英文把短中文中心推偏。",
      "短促克制错峰：默认 180ms 淡入淡出配合 2.5px 微模糊，相邻标签依次错峰 25ms，Demo 支持三项参数实时微调。",
    ],
    designNotesEn: [
      "Eased slot width: pre-measures rendered ZH/EN widths and transitions width explicitly so siblings glide instead of snapping.",
      "Locked baseline without track drift: active layer stays relative while inactive layer is absolute top-0 left-0.",
      "Short micro-blur & stagger: 180ms fade + 2.5px blur rippled across siblings at 25ms, all tunable live in Demo.",
    ],
    categories: ["component", "motion"],
    aspectRatio: 1.25,
    hasVideo: true,
    posterProgress: 0.35,
    durationMs: 4800,
    views: 0,
    likes: 16,
    controls: [
      { key: "duration", labelZh: "切换时长", labelEn: "Duration", min: 100, max: 380, step: 20, defaultValue: 180, unit: "ms" },
      { key: "blur", labelZh: "模糊强度", labelEn: "Blur", min: 0, max: 6, step: 0.5, defaultValue: 2.5, unit: "px" },
      { key: "stagger", labelZh: "相邻错峰", labelEn: "Stagger", min: 0, max: 70, step: 5, defaultValue: 25, unit: "ms" },
    ],
    prompt: `Build a Bilingual Text Morph component (EN ↔ ZH) in React, TypeScript, and Tailwind CSS on a warm neutral paper backdrop (radial-gradient #FBF9F5 → #F1EFE8 → #E7E4DA) — featuring a clickable toggle pill above a baseline-locked toolbar with smooth width easing, short micro-blur cross-fades, and light sibling stagger.
MorphLabel Mechanics: Render each translatable slot with two hidden intrinsic measurement spans (position: absolute; visibility: hidden; white-space: nowrap) to measure both ZH and EN widths via getBoundingClientRect() in useLayoutEffect (and re-measure on font readiness/size change). Apply explicit style.width matching the active language and transition width over durationMs (default 180ms) cubic-bezier(0.22, 1, 0.36, 1) with delay = index * staggerMs (default 25ms).
Visual Grammar & Baseline Lock: Render the toolbar as flex items-baseline whitespace-nowrap inside a white elevated surface (rounded-[18px], hairline 0.5px shadow). Inside each MorphLabel (relative inline-flex items-baseline), keep only the active language span in normal flow (relative inline-block) and place the inactive language span out of flow (absolute top-0 left-0) sharing identical line-height (1.35) so a wider inactive label never stretches or offsets a shorter active label. Keep motion short and restrained: cross-fade opacity (1↔0), micro-blur (0px↔2.5px default), and tiny translateY (±2px max — no large slides). Disable transitions cleanly under prefers-reduced-motion: reduce.`,
    skillMd: `# Bilingual Text Morph

## When to Use
- Navigation bars, segmented toolbars, action buttons, and multi-language headers where English strings are \`1.5×–2.5×\` wider than Chinese and naive switching causes jarring horizontal snaps or baseline jumps.

## Core Motion & Layout Rules
- **Width Easing Over \`width: auto\`**: CSS cannot interpolate \`width: auto\`. Pre-measure both rendered \`ZH\` and \`EN\` spans off-flow (\`position: absolute; visibility: hidden; white-space: nowrap\`) and transition explicit pixel \`width\` over \`180ms cubic-bezier(0.22, 1, 0.36, 1)\`.
- **Locked Baseline Without Track Drift**: Use \`relative inline-flex items-baseline\` with matching \`leading-[1.35]\`. Keep **only the active language span** \`relative inline-block\` and position the inactive span \`absolute top-0 left-0\` (avoid \`inline-grid\` overlapping tracks, which stretch shorter active labels off-center).
- **Short Blurred Dissolve (Zero Big Slide)**: Keep duration short (\`100–220ms\`), use subtle Gaussian feathering (\`blur(2.5px)\`) plus \`opacity\`, and constrain \`translateY\` to \`±2px\` so labels morph in place.
- **Sibling Stagger Wave**: Delay adjacent items by \`index * staggerMs\` (\`0ms → 25ms → 50ms → 75ms\`) across both \`width\` and \`opacity/filter/transform\` so the toolbar breathes as one cohesive ripple.

## Reference Component Pattern
\`\`\`tsx
<span
  className="relative inline-flex shrink-0 items-baseline whitespace-nowrap"
  style={{
    width: targetWidth ? \`\${targetWidth}px\` : undefined,
    transition: targetWidth ? \`width \${durationMs}ms cubic-bezier(0.22, 1, 0.36, 1) \${delayMs}ms\` : undefined,
  }}
>
  <span
    aria-hidden={lang !== "zh"}
    className={\`inline-block whitespace-nowrap \${lang === "zh" ? "relative" : "absolute top-0 left-0"}\`}
    style={{
      opacity: lang === "zh" ? 1 : 0,
      filter: lang === "zh" ? "blur(0px)" : \`blur(\${blurPx}px)\`,
      transform: lang === "zh" ? "translateY(0px)" : "translateY(-2px)",
      transition: \`opacity \${durationMs}ms cubic-bezier(0.22,1,0.36,1) \${delayMs}ms, filter \${durationMs}ms cubic-bezier(0.22,1,0.36,1) \${delayMs}ms, transform \${durationMs}ms cubic-bezier(0.22,1,0.36,1) \${delayMs}ms\`,
    }}
  >
    {zh}
  </span>
  {/* EN layer mirrors with translateY(2px) on exit */}
</span>
\`\`\`

## Accessibility
- Keep inactive text marked \`aria-hidden={true}\` so screen readers announce only the active language, disable width/blur motion under \`prefers-reduced-motion: reduce\`, and keep interactive toggle buttons keyboard-focusable.`,
  },
];

export function getSpecimenBySlug(slug: string): Specimen | undefined {
  return SPECIMENS.find((item) => item.slug === slug || item.id === slug);
}
