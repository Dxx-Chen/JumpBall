import * as THREE from 'three';
import {
  ASSIST_EDGE,
  BOUNCE_SPEED,
  DECK_HEIGHT,
  GRAVITY,
  JUMP_COOLDOWN_LANDINGS,
  JUMP_SPEED,
  LANDING_EDGE,
  LANDING_Y,
  MAX_AIR_JUMPS,
  RADIUS,
  REBASE_LIMIT,
  REBASE_STEP,
  STEER_MAX_X,
  STEER_SMOOTH
} from './config.js';

const MIN_AIM_DISTANCE = 1;

export function createBall(scene, track, hooks = {}) {
  const mesh = new THREE.Mesh(
    new THREE.SphereGeometry(RADIUS, 96, 64),
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.34,
      metalness: 0.08,
      envMapIntensity: 0.7
    })
  );
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.position.y = LANDING_Y;
  scene.add(mesh);

  const ripple = new THREE.Mesh(
    new THREE.RingGeometry(0.62, 0.72, 64),
    new THREE.MeshBasicMaterial({
      color: 0xff8c5a, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false
    })
  );
  ripple.rotation.x = -Math.PI / 2;
  ripple.position.y = DECK_HEIGHT + 0.02;
  scene.add(ripple);

  const state = {
    height: LANDING_Y,
    velocity: BOUNCE_SPEED,
    depth: 0,
    distance: 0,
    squash: 0,
    rippleLife: 0,
    lateralX: 0,
    jumpCooldown: 0, // 还要再安全落地几次才能再跳（0 = 可以跳）
    alive: true,
    death: null
  };

  let simTime = 0;
  let bounceTime = 0;
  let bounceDepth = 0;
  let bounceHeight = LANDING_Y;
  let bounceSpeed = BOUNCE_SPEED;
  let bounceVz = 0;
  let flightTime = -2 * BOUNCE_SPEED / GRAVITY;
  let landingIndex = 0;
  let airJumps = 0;
  let jumpCooldown = 0;
  let currentColor = 0xffffff;
  let lateralX = 0;
  let lateralTarget = 0;
  let assist = false;

  // 「同色吸附辅助」：手势（单指）开关，开启后落点横向容差放宽，更易吸到同色条
  function setAssist(on) {
    assist = !!on;
  }

  function steerBy(units) {
    lateralTarget = Math.min(STEER_MAX_X, Math.max(-STEER_MAX_X, lateralTarget + units));
  }

  // 手势模式：直接指定横向目标（绝对位置），平滑插值仍由 steerLaterally 负责
  function setLateralTarget(x) {
    lateralTarget = Math.min(STEER_MAX_X, Math.max(-STEER_MAX_X, x));
  }

  function setColor(hex) {
    currentColor = hex;
    mesh.material.color.setHex(hex);
  }

  function flightTimeFrom(height, speed) {
    const gravity = -GRAVITY;
    const reach = speed * speed + 2 * gravity * (height - LANDING_Y);
    return (speed + Math.sqrt(Math.max(0, reach))) / gravity;
  }

  function aimAtLanding() {
    track.extend(bounceDepth);
    bounceVz = (track.centerOf(landingIndex) - bounceDepth) / flightTime;
  }

  function triggerBounce() {
    const impact = Math.abs(bounceSpeed + GRAVITY * flightTime);
    bounceDepth += bounceVz * flightTime;
    track.extend(bounceDepth);
    const edge = assist ? ASSIST_EDGE : LANDING_EDGE;
    const landedIndex = track.resolveLanding(bounceDepth, lateralX, currentColor, edge);
    if (landedIndex < 0) {
      bounceHeight = LANDING_Y;
      bounceSpeed = bounceSpeed + GRAVITY * flightTime;
      bounceTime = simTime;
      flightTime = Number.POSITIVE_INFINITY;
      state.alive = false;
      state.death = 'fall';
      if (hooks.onFall) hooks.onFall();
      return false;
    }
    const landedColor = track.colorOf(landedIndex);
    if (track.isLong(landedIndex)) {
      // 大方块：染色，总是安全通过
      setColor(landedColor);
    } else {
      // 小条形块：必须与球的颜色一致才能通过，否则碎裂
      if (landedColor !== currentColor) {
        state.alive = false;
        state.death = 'shatter';
        state.velocity = 0;
        mesh.visible = false;
        if (hooks.onShatter) hooks.onShatter(new THREE.Vector3(0, LANDING_Y, bounceDepth), currentColor);
        return false;
      }
    }
    while (track.centerOf(landingIndex) > bounceDepth - MIN_AIM_DISTANCE) {
      landingIndex += 1;
    }
    bounceHeight = LANDING_Y;
    bounceSpeed = BOUNCE_SPEED;
    bounceTime = simTime;
    flightTime = -2 * BOUNCE_SPEED / GRAVITY;
    // 这次腾空里跳过就进入冷却（按推进的排数计）；没跳则冷却减一次。必须在 airJumps 清零之前结算。
    if (airJumps > 0) jumpCooldown = airJumps * JUMP_COOLDOWN_LANDINGS;
    else if (jumpCooldown > 0) jumpCooldown -= 1;
    state.jumpCooldown = jumpCooldown;
    airJumps = 0;
    aimAtLanding();
    state.squash = Math.min(0.28, impact * 0.028);
    state.rippleLife = 1;
    ripple.position.x = lateralX;
    ripple.position.z = bounceDepth;
    if (hooks.onLand) hooks.onLand(currentColor, landedIndex);
    return true;
  }

  function reset() {
    simTime = 0;
    bounceTime = 0;
    bounceDepth = track.centerOf(0);
    bounceHeight = LANDING_Y;
    bounceSpeed = BOUNCE_SPEED;
    flightTime = -2 * BOUNCE_SPEED / GRAVITY;
    landingIndex = 1;
    airJumps = 0;
    jumpCooldown = 0;
    state.jumpCooldown = 0;
    aimAtLanding();
    state.depth = bounceDepth;
    state.height = LANDING_Y;
    state.velocity = BOUNCE_SPEED;
    state.distance = 0;
    state.squash = 0;
    state.rippleLife = 0;
    state.lateralX = 0;
    lateralX = 0;
    lateralTarget = 0;
    assist = false;
    state.alive = true;
    state.death = null;
    mesh.visible = true;
    mesh.scale.set(1, 1, 1);
    mesh.rotation.set(0, 0, 0);
    mesh.position.set(0, LANDING_Y, state.depth);
    ripple.position.x = 0;
    ripple.material.opacity = 0;
    setColor(track.colorOf(0));
  }

  function jump(count = 1) {
    // 返回 true = 真的起跳了；冷却中 / 本次腾空额度用完 / 球已死 都返回 false，由调用方给反馈
    const allowed = MAX_AIR_JUMPS - airJumps;
    if (!state.alive || allowed <= 0 || jumpCooldown > 0) return false;
    // 连跳：一次推进多排（手势 ✌ 用），同一次腾空累计不超过 MAX_AIR_JUMPS
    const step = Math.min(allowed, Math.max(1, Math.round(count)));
    const elapsed = simTime - bounceTime;
    const height = bounceHeight + bounceSpeed * elapsed + 0.5 * GRAVITY * elapsed * elapsed;
    const velocity = bounceSpeed + GRAVITY * elapsed;
    bounceDepth += bounceVz * elapsed;
    bounceHeight = Math.max(LANDING_Y, height);
    track.extend(bounceDepth);

    // 大跳：保持前进速度 bounceVz 不变，把落点从原本瞄准的轨道推进到 step 格之后。
    // 落点 = bounceDepth + bounceVz × 滞空时间，据此反解需要把竖直初速设成多少：
    //   flightTimeFrom(h, s) = (s + sqrt(s² + 2g·(h-LANDING_Y))) / g = 滞空时间
    //   ==> s = g·滞空时间 / 2 - (h-LANDING_Y) / 滞空时间   （g = -GRAVITY = 24）
    // 按「排」前进：竖条组的 3 条共用一个中心，按序号 +1 只会换到同一排的另一条，等于没跳
    const targetIndex = track.rowAhead(landingIndex, step);
    const travel = track.centerOf(targetIndex) - bounceDepth; // 前方为负
    if (travel < 0 && bounceVz < 0) {
      const flight = travel / bounceVz; // 需要的滞空时间（> 0）
      const gravity = -GRAVITY;         // 24
      const dh = bounceHeight - LANDING_Y;
      let speed = (gravity / 2) * flight - dh / flight;
      if (speed < 1) speed = JUMP_SPEED; // 极端情况（已快到落点）退化为普通大跳
      bounceSpeed = speed;
    } else {
      bounceSpeed = Math.max(velocity, JUMP_SPEED); // 已越过下一个轨道时的兜底
    }
    bounceTime = simTime;
    flightTime = flightTimeFrom(bounceHeight, bounceSpeed);
    landingIndex = targetIndex;
    airJumps += step;
    // 跳跃后重新计算前进速度，使其瞄准新目标轨道中心，
    // 确保前后跳跃距离一致，避免因速度不对齐导致落入缝隙。
    aimAtLanding();
    return true;
  }

  function rebase() {
    const shift = Math.round(state.depth / REBASE_STEP) * REBASE_STEP;
    state.depth -= shift;
    bounceDepth -= shift;
    mesh.position.z = state.depth;
    ripple.position.z -= shift;
    track.rebase(shift);
    if (hooks.onRebase) hooks.onRebase(shift);
  }

  function fadeRipple(deltaTime) {
    if (state.rippleLife > 0) {
      state.rippleLife = Math.max(0, state.rippleLife - deltaTime * 1.6);
      const progress = 1 - state.rippleLife;
      const rippleScale = 1 + progress * 1.9;
      ripple.scale.set(rippleScale, rippleScale, 1);
      ripple.material.opacity = state.rippleLife * 0.55;
    } else if (ripple.material.opacity !== 0) {
      ripple.material.opacity = 0;
    }
  }

  function updateDeath(deltaTime) {
    if (state.death === 'shatter') {
      fadeRipple(deltaTime);
      return 0;
    }
    const previousDepth = state.depth;
    simTime += deltaTime;
    const elapsed = simTime - bounceTime;
    state.depth = bounceDepth + bounceVz * elapsed;
    state.height = bounceHeight + bounceSpeed * elapsed + 0.5 * GRAVITY * elapsed * elapsed;
    state.velocity = bounceSpeed + GRAVITY * elapsed;
    const frameDelta = state.depth - previousDepth;
    state.distance += Math.abs(frameDelta);
    mesh.rotation.x += frameDelta / RADIUS;
    mesh.position.set(0, state.height, state.depth);
    fadeRipple(deltaTime);
    return frameDelta;
  }

  function steerLaterally(deltaTime) {
    const previousLateral = lateralX;
    lateralX += (lateralTarget - lateralX) * (1 - Math.pow(STEER_SMOOTH, deltaTime));
    const lateralVelocity = (lateralX - previousLateral) / deltaTime;
    mesh.position.x = lateralX;
    mesh.rotation.z = Math.max(-0.3, Math.min(0.3, -lateralVelocity * 0.02));
    state.lateralX = lateralX;
  }

  function update(deltaTime) {
    if (!state.alive) return updateDeath(deltaTime);

    const previousDepth = state.depth;
    let remaining = deltaTime;
    let travel = 0;
    let steps = 0;
    while (remaining > 1e-9 && steps < 32) {
      steps += 1;
      const toLanding = bounceTime + flightTime - simTime;
      if (toLanding <= remaining) {
        const step = Math.max(0, toLanding);
        travel += bounceVz * step;
        simTime += step;
        remaining -= step;
        if (!triggerBounce()) break;
      } else {
        travel += bounceVz * remaining;
        simTime += remaining;
        remaining = 0;
      }
    }

    const elapsed = simTime - bounceTime;
    state.depth = bounceDepth + bounceVz * elapsed;
    state.height = Math.max(
      LANDING_Y,
      bounceHeight + bounceSpeed * elapsed + 0.5 * GRAVITY * elapsed * elapsed
    );
    state.velocity = bounceSpeed + GRAVITY * elapsed;
    state.distance += Math.abs(travel);
    const frameDelta = state.depth - previousDepth;

    mesh.rotation.x += travel / RADIUS;
    mesh.position.z = state.depth;
    steerLaterally(deltaTime);

    if (state.alive) {
      track.extend(state.depth);
      track.recycle(state.depth, landingIndex);
      if (Math.abs(state.depth) > REBASE_LIMIT) rebase();
    }

    state.squash *= Math.pow(0.0009, deltaTime);
    const stretch = Math.min(0.22, Math.abs(state.velocity) * 0.012);
    const scaleY = 1 - state.squash + stretch;
    const scaleXZ = 1 + state.squash * 0.75 - stretch * 0.4;
    mesh.scale.set(scaleXZ, scaleY, scaleXZ);
    mesh.position.y = state.height - RADIUS * (1 - scaleY);

    fadeRipple(deltaTime);
    return frameDelta;
  }

  reset();

  return {
    mesh,
    ripple,
    state,
    reset,
    jump,
    setAssist,
    steerBy,
    setLateralTarget,
    update,
    /** 仅供自动化验证读取内部物理量，不参与玩法 */
    debug() {
      return {
        bounceDepth,
        bounceVz,
        flightTime,
        landingIndex,
        bounceSpeed,
        bounceHeight,
        airJumps
      };
    }
  };
}
