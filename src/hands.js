// MediaPipe Hands 手势追踪：摄像头 → 21 关键点 → 控球 / 起跳手势。
// 所有推理都在本机 WASM 内完成，画面不出设备。
const MODEL_URL = './public/models/hand_landmarker.task';
const WASM_ROOT = './node_modules/@mediapipe/tasks-vision/wasm/';

// 21 点标准骨架连线
const HAND_CONNECTIONS = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20],
  [0, 17]
];

const TIPS = [8, 12, 16, 20];
const PIPS = [6, 10, 14, 18];

// 手掌横向活动死区（归一化 x，镜像后），两端贴边时不抖动。
// 参数对象与灵敏度映射在 gesture-config.js，设置面板可在摄像头未启动时就改它。
import { params } from './gesture-config.js';

function dist2d(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

// 手指卷曲 = 指尖比第二关节更靠近手腕；四指里卷曲 ≥3 根算握拳
function isFistPose(lm) {
  let curled = 0;
  for (let i = 0; i < 4; i += 1) {
    if (dist2d(lm[TIPS[i]], lm[0]) < dist2d(lm[PIPS[i]], lm[0]) * 0.92) curled += 1;
  }
  return curled >= 3;
}

function palmXNorm(lm) {
  const raw = (lm[5].x + lm[17].x) / 2; // 镜像处理前置死区映射
  const mirrored = 1 - raw;
  const t = Math.min(1, Math.max(0, (mirrored - params.edgeIn) / (params.edgeOut - params.edgeIn)));
  return t * 2 - 1; // -1（画面左）.. +1（画面右），与球控方向同向
}

// 手指计数（不含拇指，仅四指，几何稳定可靠）：指尖比第二关节更远离手腕即算伸展
function fingersExtended(lm) {
  let n = 0;
  for (let i = 0; i < 4; i += 1) {
    if (dist2d(lm[TIPS[i]], lm[0]) > dist2d(lm[PIPS[i]], lm[0]) * 1.08) n += 1;
  }
  return n;
}

// 姿态分类：✊握拳=0 指、☝单指=1、✌二指=2、✋张开≥3
export function classifyPose(lm) {
  const n = fingersExtended(lm);
  if (n === 0) return 'fist';
  if (n === 1) return 'one';
  if (n === 2) return 'two';
  return 'open';
}

export const POSE_LABEL = {
  fist: '✊ 握拳 · 单跳',
  two: '✌ 二指 · 连跳两格',
  one: '☝ 单指 · 切换吸附',
  open: '✋ 手掌移动 · 控球'
};

// 纯函数，导出供单元测试：原始 21 点 → 归一化控球位置 + 姿态判定
export function analyzeHand(lm) {
  const pose = classifyPose(lm);
  return { norm: palmXNorm(lm), pose, fist: pose === 'fist' };
}

export function createHandTracker({ videoEl, canvasEl, statusEl, onFrame }) {
  let landmarker = null;
  let running = false;
  let rafId = 0;
  let lastVideoTime = -1;
  let smoothed = 0;
  let fistFrames = 0;
  let rawPose = null;
  let poseStreak = 0;
  let stablePose = 'open';
  let stream = null;

  function setStatus(text) {
    if (statusEl) statusEl.textContent = text;
  }

  function drawOverlay(lm, fist) {
    const ctx = canvasEl.getContext('2d');
    const w = canvasEl.width;
    const h = canvasEl.height;
    ctx.clearRect(0, 0, w, h);
    if (!lm) return;
    ctx.lineWidth = 2;
    ctx.strokeStyle = fist ? 'rgba(255, 209, 102, 0.95)' : 'rgba(76, 201, 240, 0.9)';
    for (const [a, b] of HAND_CONNECTIONS) {
      ctx.beginPath();
      ctx.moveTo(lm[a].x * w, lm[a].y * h);
      ctx.lineTo(lm[b].x * w, lm[b].y * h);
      ctx.stroke();
    }
    ctx.fillStyle = fist ? '#ffd166' : '#e8ecf5';
    for (const p of lm) {
      ctx.beginPath();
      ctx.arc(p.x * w, p.y * h, 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function tick(now) {
    if (!running) return;
    rafId = requestAnimationFrame(tick);
    if (videoEl.readyState < 2 || videoEl.currentTime === lastVideoTime) return;
    lastVideoTime = videoEl.currentTime;
    let lm = null;
    let fist = false;
    try {
      const result = landmarker.detectForVideo(videoEl, now);
      lm = (result.landmarks && result.landmarks[0]) || null;
    } catch {
      // 单帧推理失败直接跳过，不打断循环
    }
    if (lm) {
      const raw = classifyPose(lm);
      // 姿态防抖：连续帧一致才切换；张开即时生效，离散动作需 2 帧过滤半开半合过渡
      if (raw === rawPose) poseStreak += 1;
      else { rawPose = raw; poseStreak = 1; }
      if (poseStreak >= (raw === 'open' ? 1 : 2)) stablePose = raw;
      fist = stablePose === 'fist';
      smoothed += (palmXNorm(lm) - smoothed) * params.emaAlpha;
      setStatus(POSE_LABEL[stablePose] || '✋ 手掌移动 · 控球');
      onFrame({ present: true, norm: smoothed, pose: stablePose, fist });
    } else {
      rawPose = null;
      poseStreak = 0;
      stablePose = 'open';
      fist = false;
      setStatus('未检测到手 · 掌心朝向摄像头');
      onFrame({ present: false, norm: smoothed, pose: 'open', fist: false });
    }
    drawOverlay(lm, fist);
  }

  async function ensureLandmarker() {
    if (landmarker) return;
    setStatus('加载手势模型…');
    const vision = await import('@mediapipe/tasks-vision');
    const fileset = await vision.FilesetResolver.forVisionTasks(WASM_ROOT);
    const options = (delegate) => ({
      baseOptions: { modelAssetPath: MODEL_URL, delegate },
      runningMode: 'VIDEO',
      numHands: 1
    });
    try {
      landmarker = await vision.HandLandmarker.createFromOptions(fileset, options('GPU'));
    } catch {
      landmarker = await vision.HandLandmarker.createFromOptions(fileset, options('CPU'));
    }
  }

  async function start() {
    if (running) return;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      throw new Error('此页面无法调用摄像头：请用 http://localhost 访问，或配置 https 后用局域网 IP 访问');
    }
    stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
      audio: false
    });
    videoEl.srcObject = stream;
    await videoEl.play().catch(() => {});
    await ensureLandmarker();
    running = true;
    smoothed = 0;
    rawPose = null;
    poseStreak = 0;
    stablePose = 'open';
    rafId = requestAnimationFrame(tick);
  }

  function stop() {
    running = false;
    cancelAnimationFrame(rafId);
    if (stream) {
      for (const track of stream.getTracks()) track.stop();
      stream = null;
    }
    videoEl.srcObject = null;
    drawOverlay(null, false);
  }

  return {
    start,
    stop,
    get active() {
      return running;
    }
  };
}
