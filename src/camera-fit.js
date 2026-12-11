import {
  CAM_BACK,
  CAM_FIT_NDC,
  CAM_FOV,
  CAM_HEIGHT,
  CAM_LOOK_AHEAD,
  LANDING_Y,
  RADIUS,
  STEER_MAX_X
} from './config.js';

const MAX_FOV = 90;

// 相机到球心沿视线方向的距离（相机位置与注视点都在 x=0 的竖直面内）
const BALL_DEPTH = (() => {
  const dy = LANDING_Y - CAM_HEIGHT;
  const lookLen = Math.hypot(dy, CAM_BACK + CAM_LOOK_AHEAD);
  return (dy * dy + CAM_BACK * (CAM_BACK + CAM_LOOK_AHEAD)) / lookLen;
})();

/** 竖直视角（度）：横屏保持 CAM_FOV；窄屏按需加宽，保证球贴边时整个球仍在画面内。 */
export function fitFov(aspect) {
  const halfWidth = STEER_MAX_X + RADIUS;
  const needed = halfWidth / (BALL_DEPTH * aspect * CAM_FIT_NDC);
  const tanHalf = Math.max(Math.tan((CAM_FOV * Math.PI) / 360), needed);
  return Math.min(MAX_FOV, (2 * Math.atan(tanHalf) * 180) / Math.PI);
}
