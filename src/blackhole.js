import * as THREE from 'three';
import {
  BLACKHOLE_AHEAD,
  BLACKHOLE_CENTER_Y,
  BLACKHOLE_PARTICLES,
  BLACKHOLE_RADIUS,
  BLACKHOLE_RESPAWN_GAP
} from './config.js';

const DISC_SEGMENTS = 96;
const HALO_INNER_RATIO = 0.4;
const HALO_OUTER_RATIO = 1.14;

const discVertexShader = `
varying vec2 vCentered;
void main() {
  vCentered = position.xy;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const discFragmentShader = `
uniform float uTime;
uniform float uSuck;
uniform float uSpawn;
uniform float uRadius;
uniform vec3 uColor;
varying vec2 vCentered;

void main() {
  float r = length(vCentered);
  float ang = atan(vCentered.y, vCentered.x);
  float norm = r / uRadius;
  float core = 1.0 - smoothstep(0.30, 0.44, norm);
  float innerFade = smoothstep(0.42, 0.60, norm);
  float outerFade = 1.0 - smoothstep(0.80, 1.00, norm);
  float spin = uTime * (2.1 + uSuck * 5.0);
  float arms = 0.5 + 0.5 * sin(3.0 * ang - 2.5 / (0.25 + norm) - spin);
  arms *= innerFade * outerFade;
  float density = 1.05 / (0.30 + norm * 1.6);
  float rim = smoothstep(0.44, 0.56, norm) * (1.0 - smoothstep(0.60, 0.84, norm));
  vec3 swirl = uColor * arms * density
    + vec3(1.0, 0.96, 0.92) * pow(arms, 3.0) * density * 0.30
    + uColor * rim * 0.55;
  float alpha = clamp((arms * density * 0.85 + rim * 0.5) * uSpawn, 0.0, 1.0);
  alpha = max(alpha, core * uSpawn);
  gl_FragColor = vec4(swirl * (1.0 - core), alpha);
  #include <colorspace_fragment>
}
`;

const haloVertexShader = `
uniform float uOuter;
varying float vNorm;
void main() {
  vNorm = length(position.xy) / uOuter;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const haloFragmentShader = `
uniform float uSpawn;
uniform vec3 uColor;
varying float vNorm;

void main() {
  float band = exp(-pow((vNorm - 0.72) * 3.6, 2.0));
  gl_FragColor = vec4(uColor * 0.9 + vec3(0.18), band * 0.32 * uSpawn);
  #include <colorspace_fragment>
}
`;

const particleVertexShader = `
uniform float uSuck;
uniform float uPixelRatio;
attribute float aSize;
attribute float aAlpha;
varying float vAlpha;
void main() {
  vec4 viewPos = modelViewMatrix * vec4(position, 1.0);
  float pull = 1.0 + uSuck * 1.4;
  gl_PointSize = aSize * uPixelRatio * pull * (120.0 / max(1.0, -viewPos.z));
  vAlpha = aAlpha;
  gl_Position = projectionMatrix * viewPos;
}
`;

const particleFragmentShader = `
uniform vec3 uColor;
uniform float uSpawn;
varying float vAlpha;
void main() {
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  float d = dot(p, p);
  if (d > 1.0) discard;
  float glow = pow(1.0 - d, 2.0);
  gl_FragColor = vec4(uColor + vec3(0.45), glow * vAlpha * uSpawn);
  #include <colorspace_fragment>
}
`;

export function createBlackHole(scene) {
  const group = new THREE.Group();
  group.visible = false;
  group.position.set(0, BLACKHOLE_CENTER_Y, 0);
  scene.add(group);

  const uColor = new THREE.Color(0xffffff);
  const shared = {
    uTime: { value: 0 },
    uSuck: { value: 0 },
    uSpawn: { value: 0 },
    uColor: { value: uColor }
  };

  const disc = new THREE.Mesh(
    new THREE.CircleGeometry(BLACKHOLE_RADIUS, DISC_SEGMENTS),
    new THREE.ShaderMaterial({
      uniforms: { ...shared, uRadius: { value: BLACKHOLE_RADIUS } },
      vertexShader: discVertexShader,
      fragmentShader: discFragmentShader,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide
    })
  );
  disc.renderOrder = 24;
  group.add(disc);

  const halo = new THREE.Mesh(
    new THREE.RingGeometry(
      BLACKHOLE_RADIUS * HALO_INNER_RATIO,
      BLACKHOLE_RADIUS * HALO_OUTER_RATIO,
      DISC_SEGMENTS
    ),
    new THREE.ShaderMaterial({
      uniforms: { uSpawn: shared.uSpawn, uColor: shared.uColor, uOuter: { value: HALO_OUTER_RATIO } },
      vertexShader: haloVertexShader,
      fragmentShader: haloFragmentShader,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide
    })
  );
  halo.renderOrder = 23;
  group.add(halo);

  const count = BLACKHOLE_PARTICLES;
  const positions = new Float32Array(count * 3);
  const sizes = new Float32Array(count);
  const alphas = new Float32Array(count);
  const orbits = new Float32Array(count * 2);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
  geometry.setAttribute('aAlpha', new THREE.BufferAttribute(alphas, 1));
  const pixelRatio = typeof window !== 'undefined' ? Math.min(window.devicePixelRatio || 1, 2) : 1;
  const points = new THREE.Points(
    geometry,
    new THREE.ShaderMaterial({
      uniforms: {
        uSuck: shared.uSuck,
        uSpawn: shared.uSpawn,
        uColor: shared.uColor,
        uPixelRatio: { value: pixelRatio }
      },
      vertexShader: particleVertexShader,
      fragmentShader: particleFragmentShader,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    })
  );
  points.renderOrder = 25;
  points.frustumCulled = false;
  group.add(points);

  const swallowRadius = BLACKHOLE_RADIUS * 0.36;
  let active = false;
  let spawnAnim = 0;
  let previousDepth = 0;
  let capturedDepth = 0;

  function seedParticle(i, scatter) {
    const r = scatter
      ? swallowRadius + Math.random() * (BLACKHOLE_RADIUS * 1.2 - swallowRadius)
      : BLACKHOLE_RADIUS * (0.82 + Math.random() * 0.36);
    const angle = Math.random() * Math.PI * 2;
    orbits[i * 2] = r;
    orbits[i * 2 + 1] = angle;
    sizes[i] = 2.4 + Math.random() * 3.6;
    alphas[i] = 0.45 + Math.random() * 0.5;
    positions[i * 3] = Math.cos(angle) * r;
    positions[i * 3 + 1] = Math.sin(angle) * r;
    positions[i * 3 + 2] = 0.08;
  }

  function updateParticles(deltaTime) {
    const pull = 1 + shared.uSuck.value * 3.2;
    for (let i = 0; i < count; i++) {
      let r = orbits[i * 2];
      let angle = orbits[i * 2 + 1];
      const norm = r / BLACKHOLE_RADIUS;
      angle += (1.1 + Math.max(0, 1.35 - norm) * 2.6) * deltaTime;
      r -= (0.5 + norm * 1.1) * deltaTime * pull;
      if (r < swallowRadius) {
        seedParticle(i, false);
        continue;
      }
      orbits[i * 2] = r;
      orbits[i * 2 + 1] = angle;
      positions[i * 3] = Math.cos(angle) * r;
      positions[i * 3 + 1] = Math.sin(angle) * r;
    }
    geometry.attributes.position.needsUpdate = true;
  }

  return {
    spawn(depth, colorHex) {
      group.position.set(0, BLACKHOLE_CENTER_Y, depth - BLACKHOLE_AHEAD);
      uColor.setHex(colorHex);
      shared.uSuck.value = 0;
      shared.uSpawn.value = 0;
      spawnAnim = 0;
      for (let i = 0; i < count; i++) seedParticle(i, true);
      geometry.attributes.position.needsUpdate = true;
      geometry.attributes.aSize.needsUpdate = true;
      geometry.attributes.aAlpha.needsUpdate = true;
      previousDepth = depth;
      capturedDepth = 0;
      active = true;
      group.visible = true;
    },
    despawn() {
      active = false;
      group.visible = false;
    },
    isActive() {
      return active;
    },
    setSucking(on) {
      shared.uSuck.value = on ? 1 : 0;
    },
    getCaptureCenter() {
      return { x: group.position.x, y: group.position.y, z: capturedDepth };
    },
    getDepth() {
      return group.position.z;
    },
    update(deltaTime, ballState) {
      if (!active) return null;
      shared.uTime.value += deltaTime;
      if (spawnAnim < 1) {
        spawnAnim = Math.min(1, spawnAnim + deltaTime / 0.45);
        shared.uSpawn.value = spawnAnim * (2 - spawnAnim);
      }
      updateParticles(deltaTime);
      if (!ballState.alive) return null;
      const depth = ballState.depth;
      if (previousDepth > group.position.z && depth <= group.position.z) {
        const dx = ballState.lateralX - group.position.x;
        const dy = ballState.height - group.position.y;
        if (Math.hypot(dx, dy) <= BLACKHOLE_RADIUS * 0.96) {
          capturedDepth = depth;
          previousDepth = depth;
          return 'captured';
        }
      }
      previousDepth = depth;
      if (group.position.z - depth > BLACKHOLE_RESPAWN_GAP) {
        group.position.z = depth - BLACKHOLE_AHEAD;
        previousDepth = depth;
        spawnAnim = 0;
      }
      return null;
    }
  };
}
