import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const buildDir = path.join(repo, 'tools', 'standalone-build');
// 优先用 npm 安装的跨平台 esbuild（npm i 即可），旧仓库里 vendor 的 exe 作为兜底
const binName = process.platform === 'win32' ? 'esbuild.exe' : 'esbuild';
const esbuildCandidates = [
  path.join(repo, 'node_modules', '.bin', binName),
  path.join(repo, 'tools', 'esbuild-pkg', 'package', binName)
];
const esbuild = esbuildCandidates.find((p) => fs.existsSync(p));
if (!esbuild) {
  console.error('未找到 esbuild，请先执行 npm install（package.json 已声明 devDependencies.esbuild）');
  process.exit(1);
}
const assetDir = path.join(repo, 'public', 'sky');
const mimeByExt = { '.mp4': 'video/mp4', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.svg': 'image/svg+xml' };

fs.rmSync(buildDir, { recursive: true, force: true });
fs.mkdirSync(path.join(buildDir, 'src'), { recursive: true });

const dataCache = new Map();
function dataUriFor(fileName) {
  if (!dataCache.has(fileName)) {
    const filePath = path.join(assetDir, fileName);
    if (!fs.existsSync(filePath)) throw new Error('missing asset ' + fileName);
    const ext = path.extname(fileName).toLowerCase();
    const b64 = fs.readFileSync(filePath).toString('base64');
    dataCache.set(fileName, `data:${mimeByExt[ext] || 'application/octet-stream'};base64,${b64}`);
  }
  return dataCache.get(fileName);
}

let inlinedAssets = 0;
for (const entry of fs.readdirSync(path.join(repo, 'src'))) {
  let text = fs.readFileSync(path.join(repo, 'src', entry), 'utf8');
  if (entry === 'scenes.js') {
    text = text.replace(/ASSET_BASE \+ '([^']+)'/g, (match, file) => {
      inlinedAssets += 1;
      return JSON.stringify(dataUriFor(file));
    });
  }
  if (entry === 'main.js') {
    // 单机 file:// 版没有本地 http 服务来取 mediapipe wasm/模型，手势模块打桩禁用
    text = text.replace(/import\('\.\/hands\.js'\)/g, () =>
      "Promise.reject(new Error('手势模式需要 npm start 本地服务'))");
  }
  fs.writeFileSync(path.join(buildDir, 'src', entry), text);
}

const bundle = execFileSync(esbuild, [
  path.join(buildDir, 'src', 'main.js'),
  '--bundle', '--minify', '--format=iife', '--target=es2020', '--legal-comments=none'
], { encoding: 'utf8', maxBuffer: 512 * 1024 * 1024 });

function safeInline(js) {
  return js.replace(/<\/script/gi, () => '<\\/script');
}

let overlay = fs.readFileSync(path.join(repo, 'src', 'error-overlay.js'), 'utf8');
overlay = overlay.replace(/setTimeout\(\(\) => \{[\s\S]*?\}, 12000\);/, () =>
  "setTimeout(() => { if (window.__sceneReady) return; showError('场景未能启动：请用较新的 Edge 或 Chrome 浏览器打开本文件；若仍黑屏，请在浏览器设置中开启「使用硬件加速」后重试。'); }, 10000);");
overlay = safeInline(overlay);

const css = fs.readFileSync(path.join(repo, 'styles', 'main.css'), 'utf8');
let html = fs.readFileSync(path.join(repo, 'index.html'), 'utf8');

html = html.replace(/<script type="importmap">[\s\S]*?<\/script>/, () => '');
html = html.replace('<link rel="stylesheet" href="styles/main.css" />', () => '<style>\n' + css + '\n</style>');
html = html.replace('<script src="src/error-overlay.js"></script>', () => '<script>' + overlay + '</script>');
html = html.replace('<script type="module" src="src/main.js"></script>', () => '<script>' + safeInline(bundle) + '</script>');

for (const leftover of ['node_modules', 'importmap', 'type="module"', 'styles/main.css', 'src/main.js', 'public/', 'ASSET_BASE']) {
  if (html.includes(leftover)) {
    const j = html.indexOf(leftover);
    console.error('LEFTOVER [' + leftover + '] context: ' + JSON.stringify(html.slice(Math.max(0, j - 120), j + 80)));
    throw new Error('leftover reference in single-file html: ' + leftover);
  }
}

const outDir = path.join(repo, 'release');
fs.mkdirSync(outDir, { recursive: true });
const outFile = path.join(outDir, '弹球太空之旅.html');
fs.writeFileSync(outFile, html);
console.log('assets inlined:', inlinedAssets, '| bundle MB:', (bundle.length / 1048576).toFixed(1), '| html MB:', (html.length / 1048576).toFixed(1));
console.log('written:', outFile);