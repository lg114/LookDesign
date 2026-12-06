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
    "采用原生 Apple 亮色模式（#F2F2F7 / #FFFFFF / #007AFF）的极简饮水目标界面：支持 ±1 点按与横向拖拽快拨，实时联动圆环进度、毫升换算与达标状态。",
  introEn:
    "Set inside a calm Apple Light Mode hydration goal screen: pairs ±1 taps and rubber-band drag scrubbing with a live activity ring, milliliter readout, and goal completion feedback.",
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
    "支持单击、长按加速连发，以及按住中间白块左右拖曳连续变速，松手由二阶阻尼弹簧弹回居中。",
    "数字采用逐位垂直滚筒与上下羽化遮罩，24ms 进位错峰，9 ↔ 10 位数宽度平滑伸缩不硬跳。",
    "触达 0 / 14 边界触发轻度正弦阻尼回震；步进变化实时驱动 Apple Health 圆环进度与达标绿色状态。",
  ],
  designNotesEn: [
    "Supports ±1 taps, accelerating hold-to-repeat, and horizontal drag scrubbing with 2nd-order spring snap-back.",
    "Per-digit vertical rolling drum with edge feathering, 24ms carry stagger, and smooth 9 ↔ 10 width easing.",
    "Damped sine boundary shake at 0 / 14 limits, syncing live with the hydration activity ring and goal completion state.",
  ],
};
