import type { FilterCategory } from "@/lib/i18n";

export type SpecimenVisualId =
  | "tactile-ratchet-stepper"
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
      "支持点按、长按加速与左右拖拽数字块变速的紧凑步进器；松手由二阶阻尼弹簧弹回居中，数字逐位滚筒切换并在边界触发轻度回震。可直接复制下方 `Prompt` 一步复现，或复制 `SKILL.md` 作为完整实现规范。",
    introEn:
      "A compact tactile pill stepper supporting ±1 taps, accelerating hold-to-repeat, and rubber-band horizontal drag scrubbing with 2nd-order spring snap-back, staggered digit drums, and boundary shake. Copy `Prompt` below for one-shot generation, or copy `SKILL.md` for the full implementation spec.",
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
      "零多余包装的纯数字步进器：只保留紧凑胶囊轨道与中央数字块，直接把视觉焦点让给触感反馈与数字变化本身。",
      "既能点按、长按加减，也支持按住中间白色数字块左右拖拽连续变速增减；松手由二阶阻尼弹簧弹回居中。",
      "数字采用逐位垂直滚筒切换，带上下羽化遮罩与 24ms 进位错峰，9 ↔ 10 位数变化时宽度平滑伸缩不硬跳。",
      "触达下限 0 或上限 14 时触发轻度水平回震提醒；打开卡片后自动循环演示动效，上手点击或拖拽即刻接管。",
    ],
    designNotesEn: [
      "Standalone pill stepper with zero surrounding card or labels, keeping 100% focus on the tactile motion.",
      "Supports single click, hold-to-repeat, and horizontal drag scrubbing on the white digit chip with 2nd-order spring snap-back.",
      "Per-digit vertical rolling transitions with subtle feathering, 24ms place-value stagger, and smooth width adjustment across 9 ↔ 10.",
      "Gentle horizontal shake feedback at 0 / 14 bounds; auto-plays on open and yields immediately when interacted with.",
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
];

export function getSpecimenBySlug(slug: string): Specimen | undefined {
  return SPECIMENS.find((item) => item.slug === slug || item.id === slug);
}
