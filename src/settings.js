/* 设置持久化：只负责读、写、归一化。
 * 音量真正生效由 audio.js 完成，手势灵敏度生效由 hands.js 完成，
 * 手势开关需要摄像头权限，因此由 main.js 决定如何去启动 / 回滚。 */

const KEYS = {
  volume: 'jumpball2.volume',
  gesture: 'jumpball2.gesture',
  sensitivity: 'jumpball2.sensitivity'
};

export const DEFAULTS = { volume: 0.7, gestureOn: false, sensitivity: 0.5 };

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function readNumber(key, fallback, min, max) {
  try {
    const raw = parseFloat(localStorage.getItem(key));
    if (Number.isFinite(raw)) return clamp(raw, min, max);
  } catch (e) {
    /* 隐私模式读不到 */
  }
  return fallback;
}

export function loadSettings() {
  return {
    volume: readNumber(KEYS.volume, DEFAULTS.volume, 0, 1),
    gestureOn: readNumber(KEYS.gesture, DEFAULTS.gestureOn ? 1 : 0, 0, 1) > 0.5,
    sensitivity: readNumber(KEYS.sensitivity, DEFAULTS.sensitivity, 0, 1)
  };
}

export function saveSettings(patch) {
  try {
    if ('volume' in patch) localStorage.setItem(KEYS.volume, String(patch.volume));
    if ('gestureOn' in patch) localStorage.setItem(KEYS.gesture, patch.gestureOn ? '1' : '0');
    if ('sensitivity' in patch) localStorage.setItem(KEYS.sensitivity, String(patch.sensitivity));
  } catch (e) {
    /* 存不下就算了，不影响本次游玩 */
  }
}
