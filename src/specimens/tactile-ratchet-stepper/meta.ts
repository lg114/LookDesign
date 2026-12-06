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
    "在 Apple 亮色饮水目标界面中，用 ±1 点按与横向拖拽快拨实时驱动圆环与达标反馈。",
  introEn:
    "A tactile pill stepper inside an Apple Light Mode hydration screen, pairing ±1 taps and drag scrubbing with a live goal ring.",
  deviceFrame: "iphone",
  stageBackdrop: "#DCE4EF",
  categories: ["component", "animation"],
  aspectRatio: 0.485,
  hasVideo: true,
  posterProgress: 0.5,
  durationMs: 4600,
  views: 0,
  likes: 18,
  hasDocs: true,
  alignFirst: true,
  designNotesZh: [
    "拖拽快拨：支持单击、长按加速与左右阻尼拖拽，松手由二阶弹簧弹回居中。",
    "逐位滚筒：数字带上下羽化遮罩与 24ms 进位错峰，9 ↔ 10 宽度平滑伸缩。",
    "边界回震：触达 0 / 14 触发轻度正弦阻尼回震，同步联动圆环与环境光状态。",
  ],
  designNotesEn: [
    "Drag scrubbing: ±1 taps, accelerating hold, and rubber-band horizontal drag with 2nd-order spring snap-back.",
    "Rolling digits: Per-digit vertical drum with edge feathering, 24ms carry stagger, and smooth 9 ↔ 10 width easing.",
    "Boundary shake: Damped sine shake at 0 / 14 limits, synced live with the activity ring and ambient light.",
  ],
};
