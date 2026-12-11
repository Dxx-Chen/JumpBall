/* 手势映射参数：从 hands.js 抽出来，让 main.js 能在「摄像头尚未启动」时
 * 就调整灵敏度（设置面板里拖滑杆），而不必把 hands.js 静态引进主包——
 * hands.js 含有 node_modules 下的 wasm 路径字符串，会破坏单文件版构建自检。 */

// 默认 sensitivity = 0.5 时恰好等于历史手感：edgeIn 0.16 / edgeOut 0.84 / emaAlpha 0.35
export const params = { edgeIn: 0.16, edgeOut: 0.84, emaAlpha: 0.35 };

/** 灵敏度 0~1 → 实际映射参数；纯函数，便于自检与单测 */
export function gestureParamsFromSensitivity(s) {
  const t = Math.max(0, Math.min(1, Number.isFinite(s) ? s : 0.5));
  const liveWidth = 0.86 - 0.36 * t; // 可用行程：0.86（迟钝）.. 0.50（灵敏）
  return {
    edgeIn: (1 - liveWidth) / 2,
    edgeOut: (1 + liveWidth) / 2,
    emaAlpha: 0.2 + 0.3 * t // 平滑系数：越大越跟手
  };
}

/** 运行时调整手势灵敏度，立即对下一帧生效（无需重开摄像头） */
export function setGestureSensitivity(s) {
  Object.assign(params, gestureParamsFromSensitivity(s));
  return { ...params };
}

/** 当前映射值，供设置面板回显与无摄像头环境下的自检 */
export function getGestureMapping() {
  return { ...params };
}
