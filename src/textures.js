import * as THREE from 'three';
import { SCENES } from './scenes.js';

const GROUND_RECIPES = {
  mars: {
    base: '#6e3a22', blotches: ['#8a4a2a', '#5a2c18', '#9c5a32'],
    light: '#c98a5a', dark: '#3a1c10', blotchCount: 60, speckles: 4000, craters: 26
  },
  earth: {
    base: '#1c3527', blotches: ['#25503a', '#16324a', '#2f6a44', '#123a52'],
    light: '#7fb08a', dark: '#0c1f16', blotchCount: 70, speckles: 4000, craters: 0
  },
  venus: {
    base: '#7a5c22', blotches: ['#96762e', '#5e4416', '#b08c3a'],
    light: '#e0c070', dark: '#3e2c0e', blotchCount: 90, speckles: 3000, craters: 0
  },
  mercury: {
    base: '#4a4a52', blotches: ['#5a5a64', '#3a3a42', '#6a6a74'],
    light: '#9a9aa4', dark: '#26262c', blotchCount: 60, speckles: 4500, craters: 60
  }
};

export function createGroundTexture(key, renderer) {
  const recipe = GROUND_RECIPES[key];
  const size = 1024;
  const textureCanvas = document.createElement('canvas');
  textureCanvas.width = size;
  textureCanvas.height = size;
  const ctx = textureCanvas.getContext('2d');
  ctx.fillStyle = recipe.base;
  ctx.fillRect(0, 0, size, size);
  for (let index = 0; index < recipe.blotchCount; index += 1) {
    ctx.globalAlpha = 0.05 + Math.random() * 0.12;
    ctx.fillStyle = recipe.blotches[index % recipe.blotches.length];
    ctx.beginPath();
    ctx.arc(Math.random() * size, Math.random() * size, 40 + Math.random() * 160, 0, Math.PI * 2);
    ctx.fill();
  }
  for (let index = 0; index < recipe.speckles; index += 1) {
    ctx.globalAlpha = 0.06 + Math.random() * 0.18;
    ctx.fillStyle = Math.random() > 0.5 ? recipe.light : recipe.dark;
    const dot = 1 + Math.random() * 3;
    ctx.fillRect(Math.random() * size, Math.random() * size, dot, dot);
  }
  for (let index = 0; index < recipe.craters; index += 1) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const craterRadius = 8 + Math.random() * 40;
    ctx.globalAlpha = 0.4;
    ctx.fillStyle = recipe.dark;
    ctx.beginPath();
    ctx.arc(x, y, craterRadius, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 0.32;
    ctx.fillStyle = recipe.light;
    ctx.beginPath();
    ctx.arc(x - craterRadius * 0.16, y - craterRadius * 0.16, craterRadius * 0.84, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  const texture = new THREE.CanvasTexture(textureCanvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(24, 24);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = renderer.capabilities.getMaxAnisotropy();
  return texture;
}

export function createGroundTextures(renderer) {
  return SCENES.map((sceneDef) => createGroundTexture(sceneDef.key, renderer));
}
