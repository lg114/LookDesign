import type { Specimen } from "@/specimens/types";

export const meta: Specimen = {
  id: "LD-001",
  slug: "tactile-ratchet-stepper",
  visualId: "tactile-ratchet-stepper",
  titleZh: "弹性数字步进器",
  titleEn: "Tactile Number Stepper",
  subtitleZh: "组件 · iOS 每日饮水目标步进",
  subtitleEn: "Component · iOS hydration goal",
  introZh:
    "八只空水杯从 0 开始依次注水，每次步进都伴随轻盈的 Q 弹注满回弹，直观呈现触感步进器与数字滚筒的节奏感。",
  introEn:
    "Eight empty glass cups fill from 0 to 8 with a playful elastic bounce on each pour, anchored by a tactile rolling-digit pill stepper.",
  deviceFrame: "iphone",
  stageBackdrop: "#DCE4EF",
  categories: ["component", "animation"],
  aspectRatio: 0.485,
  hasVideo: true,
  posterProgress: 0.5,
  durationMs: 8200,
  views: 0,
  likes: 18,
  hasDocs: true,
  alignFirst: true,
  designNotesZh: [
    "拖拽快拨：支持单击、长按加速与左右阻尼拖拽，松手由二阶弹簧弹回居中。",
    "逐位滚筒：数字带上下羽化遮罩与 24ms 进位错峰，数字增减顺滑不硬跳。",
    "Q 弹注水与边界回震：八只玻璃杯从 0 依次注入清水并 Q 弹回弹；触达 0 / 8 边界触发红闪与阻尼回震。",
  ],
  designNotesEn: [
    "Drag scrubbing: ±1 taps, accelerating hold, and rubber-band horizontal drag with 2nd-order spring snap-back.",
    "Rolling digits: Per-digit vertical drum with edge feathering and smooth carry timing.",
    "Elastic fill & bounds: Cups pour 0 → 8 with a squash-and-stretch pop; hitting 0 or 8 triggers red flash and damped shake.",
  ],
};
