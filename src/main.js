import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  CAM_BACK,
  CAM_HEIGHT,
  CAM_LOOK_AHEAD,
  KEY_STEER_SPEED,
  LANDING_Y,
  SCENE_DISTANCE,
  SHATTER_SECONDS,
  STEER_MAX_X,
  VICTORY_SUCK_SECONDS
} from './config.js';
import { SCENES } from './scenes.js';
import { createBackdrop } from './backdrop.js';
import { createBall } from './ball.js';
import { createBlackHole } from './blackhole.js';
import { createHud } from './hud.js';
import { LEVELS } from './levels.js';
import { createShatter } from './particles.js';
import { createBallParticles } from './ball-particles.js';
import { createTrack } from './track.js';
import { createAudio } from './audio.js';
import { createUI } from './ui.js';
import { DEFAULTS, loadSettings, saveSettings } from './settings.js';
import { getGestureMapping, setGestureSensitivity } from './gesture-config.js';
import { fitFov } from './camera-fit.js';
import { steerScale } from './steer-config.js';

function disposeSubtree(root) {
  root.traverse((object) => {
    if (object.geometry) object.geometry.dispose();
    const material = object.material;
    if (!material) return;
    for (const entry of Array.isArray(material) ? material : [material]) {
      for (const value of Object.values(entry)) {
        if (value && value.isTexture) value.dispose();
      }
      entry.dispose();
    }
  });
}

const canvas = document.getElementById('app');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap; // r186 已移除 PCFSoftShadowMap，显式用 PCF 避免静默回退警告
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x090807);

/* 环境反光贴图：RoomEnvironment 只在生成时渲染一次，WebGL 上下文丢失恢复后内容不会重画，
 * 所以抽成函数，启动时调用一次、上下文恢复时再调用一次。 */
let environmentTarget = null;
function buildEnvironment() {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const target = pmrem.fromScene(room, 0.04);
  disposeSubtree(room);
  pmrem.dispose();
  if (environmentTarget) environmentTarget.dispose();
  environmentTarget = target;
  scene.environment = target.texture;
}
buildEnvironment();

// 固定正视角：相机位置每帧由球深度推导（见渲染循环），不挂任何轨道控制器，
// 因此左键拖拽 / 滚轮 / 右键 / 双指都不会改变视角。
const initialAspect = window.innerWidth / window.innerHeight;
const camera = new THREE.PerspectiveCamera(fitFov(initialAspect), initialAspect, 0.1, 1000);
camera.position.set(0, CAM_HEIGHT, CAM_BACK);
camera.lookAt(0, LANDING_Y, -CAM_LOOK_AHEAD);

const audio = createAudio();
const ui = createUI();
ui.init();

const saved = loadSettings();
audio.setVolume(saved.volume);
setGestureSensitivity(saved.sensitivity);

/* 屏幕状态机：home → countdown → playing ⇄ paused / levelselect / settings
 *              playing → gameover（死亡）/ levelclear（过关）/ allclear（通关）
 * 只有 'playing' 推进模拟，其余状态整段冻结（相机与渲染照常）。 */
let screen = 'home';
let countdownTimer = 0;
let levelSelectReturn = 'playing';
const RESUME_SECONDS = 3;
const isPlaying = () => screen === 'playing';

const hud = createHud(
  (index) => backdrop.switchTo(index, ball.state.distance),
  () => onModalButton(),
  (index) => enterLevel(index)
);
const track = createTrack(scene);
const shatter = createShatter(scene);
const ballFx = createBallParticles(scene);
const blackhole = createBlackHole(scene);
let bounceCount = 0;
let levelIndex = 0;
let pendingModalAction = 'retry';
let victoryPhase = null;
let victoryTimer = 0;
let victoryDistance = 0;
let suckData = null;
let deathKind = null;
let deathTimer = 0;
let deathDistance = 0;
const ball = createBall(scene, track, {
  // 无需在此平移相机：固定视角下相机位置每帧由 ball.state.depth 推导，
  // rebase 造成的深度跳变会自动反映到相机上。
  onShatter(origin, colorHex) {
    shatter.play(origin, colorHex);
    ballFx.explode(origin.x, origin.y, origin.z);
    beginDeath('shatter');
  },
  onFall() {
    beginDeath('fall');
  },
  onLand(colorHex, landedIndex) {
    // squash 在 ball.js 里于本次回调前刚被赋值，就是当次落地冲击强度
    const px = track.pieceX(landedIndex);
    const centered = Math.abs(ball.state.lateralX - px) < 0.4;
    audio.land(ball.state.squash);
    hud.registerHit(colorHex, centered, Math.abs(ball.state.lateralX - px));
    ballFx.setColor(colorHex);
    ballFx.burst(ball.state.lateralX, LANDING_Y, ball.state.depth);
    bounceCount += 1;
    hud.setRunInfo(levelLabel(levelIndex), bounceCount, LEVELS[levelIndex].bounces);
    if (bounceCount >= LEVELS[levelIndex].bounces && ball.state.alive && !blackhole.isActive()) {
      blackhole.spawn(ball.state.depth, colorHex);
    }
  }
});
const backdrop = createBackdrop(scene, renderer, {
  onScene(index) {
    hud.renderPlanet(index);
  },
  onPalette(color) {
    ball.ripple.material.color.copy(color);
    hud.setAccent(color);
  }
});

function levelLabel(index) {
  return '第' + (index + 1) + '关 ' + LEVELS[index].name;
}

function beginDeath(kind) {
  pendingModalAction = 'retry';
  deathKind = kind;
  deathTimer = SHATTER_SECONDS;
  deathDistance = ball.state.distance;
  hud.hideCombo();
  audio.death();
}

/** 纯复位：把玩法状态拉回该关起点，不改变屏幕状态 */
function startLevel(index) {
  levelIndex = index;
  const level = LEVELS[index];
  shatter.stop();
  blackhole.despawn();
  hud.hideCombo();
  hud.resetScore();
  hud.hideGameOver();
  deathKind = null;
  deathTimer = 0;
  bounceCount = 0;
  resetGestureLatches();
  victoryPhase = null;
  victoryTimer = 0;
  suckData = null;
  track.reset(0, level.trackMode, level.stripRun);
  ball.reset();
  ballFx.setColor(track.colorOf(0));
  backdrop.switchTo(level.planet, 0);
  hud.setDistance(0);
  hud.setProgress(1);
  hud.setRunInfo(levelLabel(index), 0, level.bounces);
}

/** 进入某一关并立刻开跑（「开始闯关」「下一关」「关卡选择」都走这里） */
function enterLevel(index) {
  startLevel(index);
  ui.showGame();
  screen = 'playing';
}

/** 暂停：冻结模拟 + 压暗画面，菜单本身保持正常亮度 */
function pauseGame() {
  if (screen !== 'playing') return;
  audio.click();
  screen = 'paused';
  ui.showPauseMenu();
}

/** 继续：关掉菜单，倒数 3 秒后才真正恢复 */
function resumeGame() {
  if (screen !== 'paused') return;
  audio.click();
  countdownTimer = RESUME_SECONDS;
  ui.showCountdown(Math.ceil(countdownTimer));
  screen = 'countdown';
}

/** 打开设置窗口；从暂停 / 通关进入时背后的卡片会被收掉 */
function openSettingsFrom(returnTo) {
  audio.click();
  ui.openSettings(returnTo);
  screen = 'settings';
}

/** 设置窗口左上角返回：回到打开它的那个界面 */
function closeSettings() {
  if (screen !== 'settings') return; // 设置没开着时不做任何事，避免误跳主页
  audio.click();
  const where = ui.closeSettings();
  if (where === 'pause') {
    screen = 'paused';
    ui.showPauseMenu();
    return;
  }
  if (where === 'clear') {
    screen = 'allclear';
    ui.showAllClear();
    return;
  }
  if (where === 'game') {
    screen = 'playing';
    ui.showGame();
    return;
  }
  goHome();
}

/** 退出：关掉摄像头并把游戏复位到主页（浏览器不允许脚本关闭标签页） */
function goHome() {
  stopHands();
  startLevel(0);
  screen = 'home';
  ui.showHome();
}

function quitGame() {
  audio.click();
  ui.tryCloseWindow(goHome);
}

function onModalButton() {
  if (pendingModalAction === 'next') {
    audio.click();
    enterLevel(levelIndex + 1);
    return;
  }
  if (pendingModalAction === 'allclear') {
    audio.click();
    enterLevel(0);
    return;
  }
  audio.click();
  enterLevel(levelIndex);
}

function openLevelSelect(from) {
  if (victoryPhase === 'sucking') return;
  audio.click();
  levelSelectReturn = from || 'playing';
  /* 从暂停进来时：撤掉压暗遮罩 + 隐藏暂停菜单，否则关卡选择面板会被压在后面 */
  if (levelSelectReturn === 'paused') {
    ui.setDimmed(false);
    ui.hidePauseMenu();
  }
  screen = 'levelselect';
  hud.showLevelSelect();
}

function closeLevelSelect() {
  hud.hideLevelSelect();
  if (levelSelectReturn === 'paused') {
    screen = 'paused';
    ui.showPauseMenu();
    return;
  }
  screen = 'playing';
  ui.showGame();
}

function beginVictory() {
  victoryPhase = 'sucking';
  victoryTimer = VICTORY_SUCK_SECONDS;
  victoryDistance = ball.state.distance;
  blackhole.setSucking(true);
  hud.hideCombo();
  const center = blackhole.getCaptureCenter();
  const dx = ball.state.lateralX - center.x;
  const dy = ball.state.height - center.y;
  suckData = {
    cx: center.x,
    cy: center.y,
    cz: center.z,
    r0: Math.max(0.45, Math.hypot(dx, dy)),
    a0: Math.atan2(dy, dx),
    z0: ball.state.depth
  };
}

function finishVictory() {
  victoryPhase = 'done';
  ball.mesh.visible = false;
  blackhole.setSucking(false);
  blackhole.despawn();
  const nextIndex = levelIndex + 1;
  const hasNext = nextIndex < LEVELS.length && !LEVELS[nextIndex].infinite;
  audio.clear();
  if (!hasNext) {
    /* 最后一关：独立的「您已全部通关」界面（设置 / 退出 / 再来一次） */
    pendingModalAction = 'allclear';
    screen = 'allclear';
    ui.showAllClear();
    return;
  }
  pendingModalAction = 'next';
  screen = 'levelclear';
  hud.showVictory({
    levelLabel: levelLabel(levelIndex),
    distance: victoryDistance,
    bounces: bounceCount,
    hasNext,
    nextLabel: levelLabel(levelIndex + 1)
  });
}

function updateVictorySuck(deltaTime) {
  victoryTimer -= deltaTime;
  const t = Math.min(1, Math.max(0, 1 - victoryTimer / VICTORY_SUCK_SECONDS));
  const r = suckData.r0 * (1 - t) * (1 - t) + 0.02;
  const angle = suckData.a0 + t * Math.PI * 5.2;
  const scale = Math.max(0.04, 1 - Math.pow(t, 1.3));
  ball.mesh.position.set(
    suckData.cx + Math.cos(angle) * r,
    suckData.cy + Math.sin(angle) * r,
    suckData.z0 + (suckData.cz + 0.2 - suckData.z0) * Math.min(1, t * 1.8)
  );
  ball.mesh.scale.setScalar(scale);
  ball.mesh.rotation.z += deltaTime * (7 + 9 * t);
  blackhole.update(deltaTime, ball.state);
  if (victoryTimer <= 0) finishVictory();
}

// —— 手势控球（摄像头） ——
let handActive = false;
let handStarting = false;
let handTracker = null;
let handGesture = null;
const gestureLatch = { fist: false, two: false, one: false };
let assistOn = false;

function resetGestureLatches() {
  gestureLatch.fist = false;
  gestureLatch.two = false;
  gestureLatch.one = false;
}

const handsBtn = document.getElementById('toggle-hands');
const handPanel = document.getElementById('hand-panel');

function flashHandsButton(message) {
  handsBtn.textContent = message;
  clearTimeout(flashHandsButton.timer);
  flashHandsButton.timer = setTimeout(() => {
    handsBtn.textContent = handActive ? '关闭手势' : '手势控球';
  }, 2500);
}

function errorHint(err) {
  if (err && err.name === 'NotAllowedError') return '请允许摄像头权限';
  if (err && err.name === 'NotFoundError') return '未找到摄像头';
  return '手势不可用';
}

function stopHands() {
  handActive = false;
  handGesture = null;
  resetGestureLatches();
  assistOn = false;
  ball.setAssist(false);
  if (handTracker) handTracker.stop();
  handsBtn.classList.remove('active');
  handsBtn.textContent = '手势控球';
  handPanel.hidden = true;
  ui.renderGesture(false, savedGestureHint());
  saveSettings({ gestureOn: false });
}

/** 统一的开关入口：HUD 按钮与设置面板都走这里，保证两处状态一致 */
function setGestureEnabled(on) {
  if (on === handActive) {
    /* 已经是目标状态，仅同步一下回显 */
    ui.renderGesture(handActive, null);
    return;
  }
  toggleHands();
}

function savedGestureHint() {
  return handTracker
    ? null
    : '用摄像头追踪手掌：移动控球，✊握拳单跳，✌二指连跳两格，☝单指切换吸附。需以 localhost 或 https 访问。';
}

async function toggleHands() {
  if (handActive) {
    stopHands();
    return;
  }
  if (handStarting) return;
  handStarting = true;
  handsBtn.disabled = true;
  handPanel.hidden = false;
  ui.renderGesture(false, '正在启动摄像头…');
  try {
    if (!handTracker) {
      const { createHandTracker } = await import('./hands.js');
      handTracker = createHandTracker({
        videoEl: document.getElementById('hand-video'),
        canvasEl: document.getElementById('hand-sketch'),
        statusEl: document.getElementById('hand-status'),
        onFrame: (gesture) => { handGesture = gesture; }
      });
    }
    await handTracker.start();
    handActive = true;
    handsBtn.classList.add('active');
    handsBtn.textContent = '关闭手势';
    ui.renderGesture(true, '手势已开启：移动控球，✊单跳 / ✌连跳两格 / ☝切换吸附辅助。');
    saveSettings({ gestureOn: true });
  } catch (err) {
    console.warn('手势模式启动失败：', err);
    if (handTracker) handTracker.stop();
    handPanel.hidden = true;
    handActive = false;
    flashHandsButton(errorHint(err));
    ui.renderGesture(false, '开启失败：' + errorHint(err) + '。需以 localhost 或 https 访问。');
    saveSettings({ gestureOn: false });
  } finally {
    handStarting = false;
    handsBtn.disabled = false;
  }
}

/** 切换「同色吸附辅助」：手势 ☝ 单指触发，放宽落点横向容差，更易吸到同色条 */
function toggleAssist() {
  assistOn = !assistOn;
  ball.setAssist(assistOn);
  audio.click();
  flashHandsButton(assistOn ? '☝ 吸附辅助 开' : '☝ 吸附辅助 关');
}

function applyHandGesture() {
  if (!handGesture || !ball.state.alive) return;
  if (handGesture.present) ball.setLateralTarget(handGesture.norm * STEER_MAX_X);
  const pose = handGesture.pose;
  const isAction = pose === 'fist' || pose === 'two' || pose === 'one';
  if (!handGesture.present || !isAction) {
    resetGestureLatches(); // 张开 / 无手时解锁，允许下次重新触发
    return;
  }
  // 离散手势各自锁存：同一姿势只触发一次，换姿势或张开后重新可用
  if (pose === 'fist') {
    gestureLatch.two = false;
    gestureLatch.one = false;
    if (!gestureLatch.fist) { gestureLatch.fist = true; doJump(1); }
  } else if (pose === 'two') {
    gestureLatch.fist = false;
    gestureLatch.one = false;
    if (!gestureLatch.two) { gestureLatch.two = true; doJump(2); }
  } else if (pose === 'one') {
    gestureLatch.fist = false;
    gestureLatch.two = false;
    if (!gestureLatch.one) { gestureLatch.one = true; toggleAssist(); }
  }
}

/** 起跳的唯一入口：count 格连跳（空格 / 按钮 = 1，✌ 手势 = 2），顺带播音效 */
function doJump(count = 1) {
  if (ball.jump(count)) audio.jump();
  else audio.deny();
}

handsBtn.addEventListener('click', () => toggleHands());
if (new URLSearchParams(location.search).get('hands') === '1') toggleHands();

const STEER_KEYS = { KeyA: -1, ArrowLeft: -1, KeyD: 1, ArrowRight: 1 };
const keysHeld = new Set();

window.addEventListener('keydown', (event) => {
  if (STEER_KEYS[event.code]) {
    keysHeld.add(event.code);
    if (isPlaying()) event.preventDefault();
    return;
  }
  if (event.code === 'Escape') {
    if (screen === 'settings') closeSettings();
    else if (screen === 'levelselect') closeLevelSelect();
    else if (screen === 'paused') resumeGame();
    else if (screen === 'playing') pauseGame();
    return;
  }
  if (event.code === 'KeyH') {
    if (screen === 'playing' || screen === 'paused') toggleHands();
    return;
  }
  if (event.code === 'Space') {
    event.preventDefault();
    if (event.repeat || !isPlaying() || victoryPhase) return;
    doJump(event.shiftKey ? 2 : 1); // 空格=单格跳，Shift+空格=连跳两格
  }
});
document.getElementById('jump').addEventListener('click', () => {
  if (isPlaying() && !victoryPhase) doJump();
});
document.getElementById('open-levels').addEventListener('click', () => {
  if (screen === 'playing') openLevelSelect('playing');
  else if (screen === 'paused') openLevelSelect('paused');
});
document.getElementById('close-levels').addEventListener('click', () => closeLevelSelect());

/* ---------- 主页 / 暂停 / 设置 / 通关 的按钮绑定 ---------- */
ui.on('start-run', () => {
  audio.unlock(); // 这是本页第一个用户手势，AudioContext 必须在此刻建立
  audio.click();
  enterLevel(0);
});
ui.on('home-settings', () => {
  audio.unlock();
  openSettingsFrom('home');
});
ui.on('pause', pauseGame);
ui.on('resume', resumeGame);
ui.on('quit', quitGame);
ui.on('pause-levels', () => openLevelSelect('paused'));
ui.on('pause-settings', () => openSettingsFrom('pause'));
ui.on('settings-back', closeSettings);
ui.on('gesture-toggle', () => setGestureEnabled(!handActive));
ui.on('clear-again', () => {
  audio.click();
  enterLevel(0);
});
ui.on('clear-settings', () => openSettingsFrom('clear'));
ui.on('clear-quit', quitGame);

ui.onRange('vol', (value) => {
  /* 在主页拨滑杆也算用户手势，可以就地解锁音频并给一声反馈 */
  audio.unlock();
  const applied = audio.setVolume(value);
  ui.renderVolume(applied);
  saveSettings({ volume: applied });
});
ui.onRange('sens', (value) => {
  const applied = setGestureSensitivity(value);
  ui.renderSensitivity(value);
  saveSettings({ sensitivity: value });
  if (ui.elements().sensValue) {
    ui.elements().sensValue.title =
      '死区 ' + applied.edgeIn.toFixed(2) + '–' + applied.edgeOut.toFixed(2) +
      ' · 平滑 ' + applied.emaAlpha.toFixed(2);
  }
});

ui.renderVolume(audio.getVolume());
ui.renderSensitivity(saved.sensitivity);
ui.renderGesture(false, null);

// —— 鼠标控球（桌面） ——
// 触屏操作后的一小段时间内忽略合成 mousemove，避免手指滑动被双重控球
let lastTouchTime = -1000;
window.addEventListener('mousemove', (event) => {
  if (handActive) return; // 手势模式下鼠标让位
  if (performance.now() - lastTouchTime < 600) return;
  // 视角已锁定，左键不再被相机占用，按住拖拽同样控球
  if (!canSteer()) return;
  ball.steerBy(event.movementX * steerScale(saved.sensitivity, window.innerWidth, false));
});

// —— 触控控球（手机 / 平板）：单指横向滑动 = 控球 ——
const touchPoints = new Map(); // pointerId -> 上一个 clientX

function canSteer() {
  return isPlaying() && ball.state.alive && !victoryPhase && !handActive;
}

/** 键盘控球：A/D 或 ←/→ 按住时按固定速度推目标点，手势模式下让位（与鼠标一致） */
function applyKeyboardSteer(deltaTime) {
  if (keysHeld.size === 0 || !canSteer()) return;
  let dir = 0;
  for (const code of keysHeld) dir += STEER_KEYS[code];
  if (dir !== 0) ball.steerBy(Math.sign(dir) * KEY_STEER_SPEED * deltaTime);
}

canvas.addEventListener('pointerdown', (event) => {
  if (event.pointerType !== 'touch') return;
  lastTouchTime = performance.now();
  touchPoints.set(event.pointerId, event.clientX);
});
window.addEventListener('pointermove', (event) => {
  if (event.pointerType !== 'touch') return;
  lastTouchTime = performance.now();
  if (!touchPoints.has(event.pointerId)) return;
  const previousX = touchPoints.get(event.pointerId);
  touchPoints.set(event.pointerId, event.clientX);
  if (touchPoints.size !== 1 || !canSteer()) return;
  ball.steerBy((event.clientX - previousX) * steerScale(saved.sensitivity, window.innerWidth, true));
});
function endTouch(event) {
  if (event.pointerType !== 'touch') return;
  lastTouchTime = performance.now();
  touchPoints.delete(event.pointerId);
}
window.addEventListener('pointerup', endTouch);
window.addEventListener('pointercancel', endTouch);

function onResize() {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.fov = fitFov(camera.aspect);
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
}
window.addEventListener('resize', onResize);

function dispose() {
  renderer.setAnimationLoop(null);
  clock.dispose();
  if (handTracker) handTracker.stop();
  audio.dispose();
  backdrop.releaseAll();
  ballFx.dispose();
  disposeSubtree(scene);
  if (scene.environment) scene.environment.dispose();
  renderer.dispose();
}
window.addEventListener('keyup', (event) => keysHeld.delete(event.code));

/** 失去焦点 / 切走标签页 / WebGL 上下文丢失时自动暂停，避免玩家没看着画面就死了 */
function autoPause() {
  keysHeld.clear();
  if (screen === 'playing') {
    pauseGame();
  } else if (screen === 'countdown') {
    ui.hideCountdown();
    screen = 'paused';
    ui.showPauseMenu();
  }
}
window.addEventListener('blur', autoPause);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) autoPause();
});
// three.js 自己会 preventDefault 并在恢复时重建 GL 对象；这里只补它不管的两件事
canvas.addEventListener('webglcontextlost', autoPause);
canvas.addEventListener('webglcontextrestored', buildEnvironment);

window.addEventListener('pagehide', (event) => {
  // persisted = 页面进入 bfcache，之后可能被原样恢复，此时销毁渲染器会让「返回」得到一个死页面
  if (event.persisted) {
    autoPause();
    return;
  }
  dispose();
});

/* 开局：复位到第 1 关的初始画面，但停在主页，等「开始闯关」。
 * 渲染循环照常跑，所以主页背后仍能看到行星与动态星空。 */
startLevel(0);
ui.showHome();

const clock = new THREE.Timer();
clock.connect(document); // 页面隐藏时自动归零 delta，切回游戏不会瞬移
let firstFrameRendered = false;
let hudTimer = 0;

/* 单帧推进：给定 deltaTime 跑一遍「模拟 + 相机 + 渲染」。
 * 抽成具名函数是为了能被 rAF 正常驱动，也能被自检钩子手动驱动
 * （浏览器把后台面板的 rAF 节流时，仍可确定性地验证倒计时 / 死亡 / 通关）。 */
function stepFrame(deltaTime) {
  /* 只有 playing 推进模拟：暂停 / 倒计时 / 设置 / 主页 / 各类结算面板期间，
   * 球、黑洞、碎片、死亡计时、换景淡化、连击淡出全部冻结。 */
  const sim = screen === 'playing';

  if (screen === 'countdown') {
    countdownTimer -= deltaTime;
    const n = Math.max(1, Math.ceil(countdownTimer));
    ui.setCountdown(n);
    if (countdownTimer <= 0) {
      ui.hideCountdown();
      screen = 'playing';
    }
  }

  if (sim) {
    track.beginFrame();
    if (victoryPhase === 'sucking') {
      updateVictorySuck(deltaTime);
    } else if (!victoryPhase) {
      applyHandGesture();
      applyKeyboardSteer(deltaTime);
      ball.update(deltaTime);
      if (blackhole.update(deltaTime, ball.state) === 'captured') {
        beginVictory();
      }
    }
    shatter.update(deltaTime);
    ballFx.update(deltaTime, ball.mesh.position);
    track.flush();
  }

  // 固定正视角：球在屏幕中央、道路笔直向深处延伸；相机横向钉在中轴线（x=0）
  camera.position.set(0, CAM_HEIGHT, ball.state.depth + CAM_BACK);
  camera.lookAt(0, LANDING_Y, ball.state.depth - CAM_LOOK_AHEAD);
  backdrop.follow(ball.state.depth);

  if (sim) {
    if (ball.state.distance >= backdrop.nextSceneAt) {
      backdrop.switchTo((backdrop.sceneIndex + 1) % SCENES.length, ball.state.distance);
    }
    backdrop.update(deltaTime);

    hudTimer += deltaTime;
    if (hudTimer >= 0.1) {
      hudTimer = 0;
      hud.setDistance(ball.state.distance);
      const remaining = Math.max(0, backdrop.nextSceneAt - ball.state.distance);
      hud.setProgress(remaining / SCENE_DISTANCE);
    }

    if (deathTimer > 0) {
      deathTimer -= deltaTime;
      if (deathTimer <= 0) {
        hud.showGameOver(deathKind, deathDistance, levelLabel(levelIndex));
        screen = 'gameover';
      }
    }

    hud.tick(deltaTime);
  }

  backdrop.followCamera(camera.position);
  renderer.render(scene, camera);
  if (!firstFrameRendered) {
    firstFrameRendered = true;
    window.__sceneReady = true;
  }
}

renderer.setAnimationLoop(() => {
  clock.update();
  stepFrame(Math.min(clock.getDelta(), 1 / 30));
});

/* 自检钩子：供自动化验证读取状态、手动推进帧、直接调用界面动作。
 * 只为可测性存在，不参与任何玩法逻辑；step() 让验证不受浏览器
 * 对后台面板 rAF 节流的影响。win() 跳过黑洞判定直接走通关结算。 */
window.__debug = {
  get screen() { return screen; },
  get level() { return levelIndex; },
  get bounces() { return bounceCount; },
  get distance() { return ball.state.distance; },
  get depth() { return ball.state.depth; },
  get ballDebug() { return ball.debug(); },
  get camera() { return { x: camera.position.x, y: camera.position.y, z: camera.position.z }; },
  get audio() { return audio.status(); },
  get gesture() { return getGestureMapping(); },
  get hands() { return handActive; },
  get settings() { return loadSettings(); },
  setGestureSensitivity,
  step(dt) { stepFrame(dt === undefined ? 1 / 60 : dt); },
  run(seconds, dt = 1 / 60) {
    const frames = Math.max(1, Math.round(seconds / dt));
    for (let i = 0; i < frames; i += 1) stepFrame(dt);
    return { screen, distance: ball.state.distance, bounces: bounceCount };
  },
  actions: {
    enterLevel,
    pauseGame,
    resumeGame,
    openSettingsFrom,
    closeSettings,
    goHome,
    quitGame,
    openLevelSelect,
    closeLevelSelect,
    win: finishVictory
  }
};
