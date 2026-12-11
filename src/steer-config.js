import { MOUSE_SPAN_MAX, MOUSE_SPAN_MIN, STEER_MAX_X, TOUCH_SPAN_FACTOR } from './config.js';

/** 灵敏度 0~1 → 每像素的横向位移（世界单位）。
 *  定义是「横扫屏宽 × span 刚好走完整条球道（±STEER_MAX_X）」：
 *  与屏幕宽度成反比，宽屏和窄屏的手感比例一致；全关卡共用，不再逐关换档。
 *  触屏手指能划的范围更小，span 放大 TOUCH_SPAN_FACTOR 倍（同样的滑动距离走得更远）。 */
export function steerScale(sensitivity, viewportWidth, touch = false) {
  const t = Math.max(0, Math.min(1, Number.isFinite(sensitivity) ? sensitivity : 0.5));
  const span = MOUSE_SPAN_MAX + (MOUSE_SPAN_MIN - MOUSE_SPAN_MAX) * t;
  const width = Math.max(1, viewportWidth);
  return (2 * STEER_MAX_X) / (width * span * (touch ? TOUCH_SPAN_FACTOR : 1));
}
