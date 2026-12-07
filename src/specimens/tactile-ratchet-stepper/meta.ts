import type { Specimen } from "@/specimens/types";

export const meta: Specimen = {
  id: "LD-001",
  slug: "tactile-ratchet-stepper",
  visualId: "tactile-ratchet-stepper",
  titleZh: "弹性数字步进器",
  titleEn: "Tactile Number Stepper",
  subtitleZh: "组件 · 触感阻尼步进器",
  subtitleEn: "Component · Tactile drag stepper",
  introZh:
    "纯暗色精密步进控件：支持 ±1 点按、长按加速连发与橡胶阻力横向快拨，松手由二阶弹簧回弹居中。",
  introEn:
    "A pure dark-mode tactile pill stepper pairing ±1 taps, accelerating hold, and rubber-band horizontal drag scrubbing with spring snap-back.",
  deviceFrame: "stage",
  stageBackdrop: "#0E0E0E",
  categories: ["component", "animation"],
  aspectRatio: 1,
  hasVideo: true,
  posterProgress: 0.5,
  durationMs: 8000,
  views: 0,
  likes: 18,
  hasDocs: true,
  alignFirst: true,
  designNotesZh: [
    "拖拽快拨：支持单击、长按加速与左右阻尼拖拽，松手由二阶弹簧弹回居中。",
    "逐位滚筒：数字带上下羽化遮罩与 24ms 进位错峰，9 ↔ 10 宽度平滑伸缩。",
    "边界回震：触达 0 / 12 边界触发苹果红瞬闪与正弦阻尼回震，明确告知已达极值。",
  ],
  designNotesEn: [
    "Drag scrubbing: ±1 taps, accelerating hold, and rubber-band horizontal drag with 2nd-order spring snap-back.",
    "Rolling digits: Per-digit vertical drum with edge feathering, 24ms carry stagger, and smooth 9 ↔ 10 width easing.",
    "Boundary shake: Hitting 0 or 12 flashes red and triggers a damped sine shake to signal the hard limit.",
  ],
};
