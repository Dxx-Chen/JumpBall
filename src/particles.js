import * as THREE from 'three';
import { GRAVITY, SHARD_COUNT, SHATTER_SECONDS } from './config.js';

function createShardGeometry() {
  const geometry = new THREE.TetrahedronGeometry(0.17);
  const position = geometry.attributes.position;
  const shades = new Float32Array(position.count * 3);
  for (let index = 0; index < position.count; index += 1) {
    const shade = 0.6 + Math.random() * 0.4;
    shades[index * 3] = shade;
    shades[index * 3 + 1] = shade;
    shades[index * 3 + 2] = shade;
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(shades, 3));
  return geometry;
}

export function createShatter(scene) {
  const mesh = new THREE.InstancedMesh(
    createShardGeometry(),
    new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
    SHARD_COUNT
  );
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.frustumCulled = false;
  mesh.visible = false;
  scene.add(mesh);

  const matrix = new THREE.Matrix4();
  const position = new THREE.Vector3();
  const origin = new THREE.Vector3();
  const quaternion = new THREE.Quaternion();
  const euler = new THREE.Euler();
  const scale = new THREE.Vector3();
  const color = new THREE.Color();
  const offsets = new Float32Array(SHARD_COUNT * 3);
  const velocities = new Float32Array(SHARD_COUNT * 3);
  const angles = new Float32Array(SHARD_COUNT * 3);
  const spins = new Float32Array(SHARD_COUNT * 3);
  const sizes = new Float32Array(SHARD_COUNT);
  let life = 0;

  function play(ballOrigin, hex) {
    origin.copy(ballOrigin);
    for (let index = 0; index < SHARD_COUNT; index += 1) {
      const base = index * 3;
      offsets[base] = (Math.random() - 0.5) * 0.6;
      offsets[base + 1] = (Math.random() - 0.5) * 0.6;
      offsets[base + 2] = (Math.random() - 0.5) * 0.6;
      const angle = Math.random() * Math.PI * 2;
      const sideways = 3.5 + Math.random() * 8.5;
      velocities[base] = Math.cos(angle) * sideways;
      velocities[base + 1] = 2.5 + Math.random() * 7.5;
      velocities[base + 2] = Math.sin(angle) * sideways;
      angles[base] = Math.random() * Math.PI;
      angles[base + 1] = Math.random() * Math.PI;
      angles[base + 2] = Math.random() * Math.PI;
      spins[base] = (Math.random() - 0.5) * 16;
      spins[base + 1] = (Math.random() - 0.5) * 16;
      spins[base + 2] = (Math.random() - 0.5) * 16;
      sizes[index] = 0.55 + Math.random() * 0.9;
      color.setHex(hex).multiplyScalar(0.7 + Math.random() * 0.45);
      mesh.setColorAt(index, color);
    }
    mesh.visible = true;
    life = SHATTER_SECONDS;
    writeMatrices();
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }

  function writeMatrices() {
    const shrink = Math.pow(life / SHATTER_SECONDS, 0.65);
    for (let index = 0; index < SHARD_COUNT; index += 1) {
      const base = index * 3;
      position.set(
        origin.x + offsets[base],
        origin.y + offsets[base + 1],
        origin.z + offsets[base + 2]
      );
      quaternion.setFromEuler(euler.set(angles[base], angles[base + 1], angles[base + 2]));
      scale.setScalar(sizes[index] * shrink);
      matrix.compose(position, quaternion, scale);
      mesh.setMatrixAt(index, matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  }

  function update(deltaTime) {
    if (life <= 0) return;
    life = Math.max(0, life - deltaTime);
    for (let index = 0; index < SHARD_COUNT; index += 1) {
      const base = index * 3;
      offsets[base] += velocities[base] * deltaTime;
      offsets[base + 1] += velocities[base + 1] * deltaTime;
      offsets[base + 2] += velocities[base + 2] * deltaTime;
      velocities[base + 1] += GRAVITY * 0.85 * deltaTime;
      angles[base] += spins[base] * deltaTime;
      angles[base + 1] += spins[base + 1] * deltaTime;
      angles[base + 2] += spins[base + 2] * deltaTime;
    }
    if (life === 0) {
      mesh.visible = false;
      return;
    }
    writeMatrices();
  }

  function stop() {
    life = 0;
    mesh.visible = false;
  }

  return { play, update, stop };
}
