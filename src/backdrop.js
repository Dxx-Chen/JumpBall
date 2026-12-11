import * as THREE from 'three';
import {
  DOME_RADIUS,
  FOG_FAR,
  GRID_CELL,
  GRID_DIVISIONS,
  GRID_SIZE,
  GROUND_RADIUS,
  SCENE_DISTANCE,
  SCENE_FADE_SECONDS
} from './config.js';
import { PALETTE_KEYS, SCENES } from './scenes.js';
import { createGroundTextures } from './textures.js';

export function createBackdrop(scene, renderer, hooks = {}) {
  scene.fog = new THREE.Fog(0x1a0d09, 18, FOG_FAR);

  scene.add(new THREE.HemisphereLight(0xbcd6ff, 0x1a1f2b, 0.55));

  const lightRig = new THREE.Group();
  scene.add(lightRig);

  const keyLight = new THREE.DirectionalLight(0xffb27a, 2.4);
  keyLight.position.set(6, 9, 4);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(2048, 2048);
  keyLight.shadow.camera.near = 0.5;
  keyLight.shadow.camera.far = 30;
  keyLight.shadow.camera.left = -8;
  keyLight.shadow.camera.right = 8;
  keyLight.shadow.camera.top = 8;
  keyLight.shadow.camera.bottom = -8;
  keyLight.shadow.bias = -0.0004;
  keyLight.shadow.normalBias = 0.02;
  lightRig.add(keyLight, keyLight.target);

  const rimLight = new THREE.DirectionalLight(0xff6b3d, 1.1);
  rimLight.position.set(-6, 3, -5);
  lightRig.add(rimLight, rimLight.target);

  const domeGeometry = new THREE.SphereGeometry(DOME_RADIUS, 48, 32);
  const domes = [];
  for (let index = 0; index < 2; index += 1) {
    const dome = new THREE.Mesh(
      domeGeometry,
      new THREE.MeshBasicMaterial({
        side: THREE.BackSide, fog: false, toneMapped: false,
        transparent: false, opacity: 1, depthWrite: false
      })
    );
    dome.frustumCulled = false;
    dome.renderOrder = -1;
    dome.visible = index === 0;
    domes.push(dome);
    scene.add(dome);
  }

  const groundMix = { mapB: { value: null }, uMix: { value: 0 } };
  const groundMaterial = new THREE.MeshStandardMaterial({
    color: 0xffffff, roughness: 0.92, metalness: 0.02
  });
  groundMaterial.onBeforeCompile = (shader) => {
    shader.uniforms.mapB = groundMix.mapB;
    shader.uniforms.uMix = groundMix.uMix;
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nuniform sampler2D mapB;\nuniform float uMix;'
      )
      .replace(
        '#include <map_fragment>',
        '#ifdef USE_MAP\n'
        + 'vec4 sampledDiffuseColor = mix(texture2D(map, vMapUv), texture2D(mapB, vMapUv), uMix);\n'
        + 'diffuseColor *= sampledDiffuseColor;\n'
        + '#endif'
      );
  };

  const ground = new THREE.Mesh(
    new THREE.CircleGeometry(GROUND_RADIUS, 96),
    groundMaterial
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  const grid = new THREE.GridHelper(GRID_SIZE, GRID_DIVISIONS, 0xffffff, 0xc0c0c0);
  grid.position.y = 0.002;
  grid.material.transparent = true;
  grid.material.opacity = 0.3;
  scene.add(grid);

  const groundTextures = createGroundTextures(renderer);
  groundMaterial.map = groundTextures[0];
  groundMix.mapB.value = groundTextures[0];

  const paletteFrom = {};
  const paletteTo = {};
  const paletteNow = {};
  for (const key of PALETTE_KEYS) {
    paletteFrom[key] = new THREE.Color();
    paletteTo[key] = new THREE.Color();
    paletteNow[key] = new THREE.Color();
  }

  function loadPalette(palette, target) {
    for (const key of PALETTE_KEYS) target[key].setHex(palette[key]);
  }

  function applyPalette() {
    scene.fog.color.copy(paletteNow.fog);
    scene.background.copy(paletteNow.fog);
    grid.material.color.copy(paletteNow.grid);
    keyLight.color.copy(paletteNow.key);
    rimLight.color.copy(paletteNow.rim);
    if (hooks.onPalette) hooks.onPalette(paletteNow.ripple);
  }

  loadPalette(SCENES[0].palette, paletteFrom);
  loadPalette(SCENES[0].palette, paletteTo);
  loadPalette(SCENES[0].palette, paletteNow);
  applyPalette();

  const mediaRegistry = new Map();
  const textureLoader = new THREE.TextureLoader();

  function acquireTexture(sceneDef) {
    const existing = mediaRegistry.get(sceneDef.key);
    if (existing) return existing.texture;
    let element = null;
    let texture;
    if (sceneDef.media.type === 'video') {
      element = document.createElement('video');
      element.src = sceneDef.media.src;
      element.muted = true;
      element.loop = true;
      element.playsInline = true;
      element.preload = 'auto';
      const started = element.play();
      if (started && started.catch) started.catch(() => {});
      texture = new THREE.VideoTexture(element);
    } else {
      texture = textureLoader.load(sceneDef.media.src);
    }
    texture.colorSpace = THREE.SRGBColorSpace;
    mediaRegistry.set(sceneDef.key, { element, texture });
    return texture;
  }

  function releaseTexture(key) {
    const entry = mediaRegistry.get(key);
    if (!entry) return;
    if (entry.element) {
      entry.element.pause();
      entry.element.removeAttribute('src');
      entry.element.load();
    }
    entry.texture.dispose();
    mediaRegistry.delete(key);
  }

  function releaseUnusedMedia(extraKeepKey) {
    const keep = new Set([
      SCENES[sceneIndex].key,
      SCENES[(sceneIndex + 1) % SCENES.length].key
    ]);
    if (extraKeepKey) keep.add(extraKeepKey);
    for (const key of Array.from(mediaRegistry.keys())) {
      if (!keep.has(key)) releaseTexture(key);
    }
  }

  let sceneIndex = -1;
  let nextSceneAt = SCENE_DISTANCE;
  let activeDome = domes[0];
  let fadingDome = null;
  let fadeProgress = 1;

  function switchTo(index, distance) {
    if (index === sceneIndex) {
      nextSceneAt = distance + SCENE_DISTANCE;
      return;
    }
    const previousKey = sceneIndex >= 0 ? SCENES[sceneIndex].key : null;
    sceneIndex = index;
    const sceneDef = SCENES[index];
    nextSceneAt = distance + SCENE_DISTANCE;

    for (const key of PALETTE_KEYS) paletteFrom[key].copy(paletteNow[key]);
    loadPalette(sceneDef.palette, paletteTo);
    fadeProgress = 0;

    const incoming = domes.find((dome) => dome !== activeDome);
    incoming.material.map = acquireTexture(sceneDef);
    groundMix.mapB.value = groundTextures[index];
    incoming.material.needsUpdate = true;
    incoming.material.transparent = true;
    incoming.material.opacity = 0;
    incoming.visible = true;
    fadingDome = incoming;

    acquireTexture(SCENES[(index + 1) % SCENES.length]);
    if (hooks.onScene) hooks.onScene(index);
    releaseUnusedMedia(previousKey);
  }

  function update(deltaTime) {
    if (fadeProgress >= 1) return;
    fadeProgress = Math.min(1, fadeProgress + deltaTime / SCENE_FADE_SECONDS);
    const t = fadeProgress * fadeProgress * (3 - 2 * fadeProgress);
    for (const key of PALETTE_KEYS) paletteNow[key].lerpColors(paletteFrom[key], paletteTo[key], t);
    applyPalette();
    if (!fadingDome) return;
    fadingDome.material.opacity = t;
    groundMix.uMix.value = t;
    if (fadeProgress >= 1) {
      activeDome = fadingDome;
      activeDome.material.transparent = false;
      activeDome.material.opacity = 1;
      groundMaterial.map = groundTextures[sceneIndex];
      groundMix.uMix.value = 0;
      fadingDome = null;
      for (const dome of domes) {
        if (dome !== activeDome) dome.visible = false;
      }
      releaseUnusedMedia();
    }
  }

  function follow(depth) {
    lightRig.position.z = depth;
    ground.position.z = depth;
    grid.position.z = Math.round(depth / GRID_CELL) * GRID_CELL;
  }

  function followCamera(cameraPosition) {
    for (const dome of domes) dome.position.copy(cameraPosition);
  }

  function releaseAll() {
    for (const key of Array.from(mediaRegistry.keys())) releaseTexture(key);
  }

  return {
    follow,
    followCamera,
    switchTo,
    update,
    releaseAll,
    get sceneIndex() {
      return sceneIndex;
    },
    get nextSceneAt() {
      return nextSceneAt;
    }
  };
}
