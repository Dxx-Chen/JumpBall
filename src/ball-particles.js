import * as THREE from 'three';

function createGlowTexture() {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.12, 'rgba(255,255,255,0.92)');
  g.addColorStop(0.35, 'rgba(255,255,255,0.4)');
  g.addColorStop(0.65, 'rgba(255,255,255,0.05)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  return new THREE.CanvasTexture(canvas);
}

const MAX = 360;

export function createBallParticles(scene) {
  const texture = createGlowTexture();

  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(MAX * 3);
  const col = new Float32Array(MAX * 3);
  const siz = new Float32Array(MAX);
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('size', new THREE.BufferAttribute(siz, 1));

  const mat = new THREE.PointsMaterial({
    map: texture,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    transparent: true,
    vertexColors: true,
    size: 0.45,
  });

  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  scene.add(points);

  const life = new Float32Array(MAX);
  const vel = new Float32Array(MAX * 3);
  const baseSize = new Float32Array(MAX);
  const currentColor = new THREE.Color(0xffffff);
  let refX = 0, refY = 2, refZ = 0; // 屏幕中心参考点

  /* ---- 屏幕范围（世界坐标，远大于轨道宽度）---- */
  const BOX = { hx: 16, yLo: -1.5, yHi: 9, hz: 32 };

  function respawn(idx) {
    const b = idx * 3;
    pos[b]     = refX + (Math.random() - 0.5) * BOX.hx * 2;
    pos[b + 1] = refY + BOX.yLo + Math.random() * (BOX.yHi - BOX.yLo);
    pos[b + 2] = refZ + (Math.random() - 0.5) * BOX.hz * 2;

    vel[b]     = (Math.random() - 0.5) * 0.6;
    vel[b + 1] = 0.08 + Math.random() * 0.45;
    vel[b + 2] = (Math.random() - 0.5) * 0.6;

    life[idx] = 3 + Math.random() * 8;
    baseSize[idx] = 0.15 + Math.random() * 0.5;
    siz[idx] = 0;

    const c = currentColor.clone();
    c.r = Math.min(1, Math.max(0, c.r + (Math.random() - 0.5) * 0.3));
    c.g = Math.min(1, Math.max(0, c.g + (Math.random() - 0.5) * 0.3));
    c.b = Math.min(1, Math.max(0, c.b + (Math.random() - 0.5) * 0.3));
    col[b]     = c.r;
    col[b + 1] = c.g;
    col[b + 2] = c.b;
  }

  // 初始化
  for (let i = 0; i < MAX; i++) {
    life[i] = Math.random() * 8;
    respawn(i);
    const t = Math.random();
    const b = i * 3;
    pos[b]     += vel[b] * t * 3;
    pos[b + 1] += vel[b + 1] * t * 3;
    pos[b + 2] += vel[b + 2] * t * 3;
    siz[i] = baseSize[i] * (0.2 + 0.8 * Math.random());
  }

  function tick(dt) {
    for (let i = 0; i < MAX; i++) {
      life[i] -= dt;

      if (life[i] <= 0) {
        respawn(i);
        siz[i] = 0;
        continue;
      }

      const b = i * 3;
      pos[b]     += vel[b] * dt;
      pos[b + 1] += vel[b + 1] * dt;
      pos[b + 2] += vel[b + 2] * dt;

      // 软边界反弹
      if (Math.abs(pos[b] - refX) > BOX.hx) vel[b] *= -1;
      if (pos[b + 1] - refY > BOX.yHi || pos[b + 1] - refY < BOX.yLo) vel[b + 1] *= -1;
      if (Math.abs(pos[b + 2] - refZ) > BOX.hz) vel[b + 2] *= -1;

      // 大小淡入淡出
      const ratio = life[i] / 8;
      if (ratio > 0.85) {
        siz[i] = baseSize[i] * (1 - (ratio - 0.85) / 0.15 * 0.7);
      } else if (ratio < 0.2) {
        siz[i] = baseSize[i] * (ratio / 0.2 * 0.7 + 0.3);
      } else {
        siz[i] = baseSize[i];
      }

      // 微闪烁
      const flicker = 0.7 + 0.3 * Math.sin(pos[b] * 1.7 + pos[b + 1] * 2.9 + life[i] * 4);
      siz[i] *= flicker;
    }

    geo.attributes.position.needsUpdate = true;
    geo.attributes.color.needsUpdate = true;
    geo.attributes.size.needsUpdate = true;
  }

  /* ---- 爆散 ---- */
  function spawnBurst(x, y, z, count) {
    for (let n = 0; n < count; n++) {
      let best = 0;
      for (let i = 1; i < MAX; i++) {
        if (life[i] < life[best]) best = i;
      }
      const b = best * 3;
      pos[b]     = x + (Math.random() - 0.5) * 1.8;
      pos[b + 1] = y + Math.random() * 1.5;
      pos[b + 2] = z + (Math.random() - 0.5) * 1.8;

      const theta = Math.random() * Math.PI * 2;
      const phi   = Math.random() * Math.PI * 0.5;
      const spd   = 1.5 + Math.random() * 5;
      vel[b]     = Math.cos(theta) * Math.sin(phi) * spd;
      vel[b + 1] = Math.cos(phi) * spd * 1.8;
      vel[b + 2] = Math.sin(theta) * Math.sin(phi) * spd;

      life[best] = 0.3 + Math.random() * 0.7;
      baseSize[best] = 0.25 + Math.random() * 0.6;
    }
  }

  return {
    setColor(hex) { currentColor.setHex(hex); },
    burst(x, y, z) { spawnBurst(x, y, z, 30); },
    explode(x, y, z) { spawnBurst(x, y, z, 65); },
    update(dt, ballPos) {
      if (ballPos) { refX = ballPos.x; refY = ballPos.y; refZ = ballPos.z; }
      tick(dt);
    },
    dispose() {
      geo.dispose();
      mat.dispose();
      texture.dispose();
      scene.remove(points);
    }
  };
}