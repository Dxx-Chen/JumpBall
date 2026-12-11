import http from 'node:http';
import https from 'node:https';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pipeline } from 'node:stream';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
const port = Number(process.env.PORT) || 5173;
// HOST=127.0.0.1 只允许本机访问；不设则监听所有网卡（手机 / 平板走局域网需要）
const host = process.env.HOST || undefined;
const lanOpen = !host || host === '0.0.0.0' || host === '::';

// 扩展名白名单：不在表里的文件一律 404
const mimeTypes = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.ico': 'image/x-icon',
  '.wasm': 'application/wasm',
  '.task': 'application/octet-stream'
};

// 路径白名单：只放行游戏运行用到的文件。
// .git、server.js、package.json、tools/（含自签证书私钥）等其余内容一律 404。
const SERVED = [
  'index.html',
  'src/',
  'styles/',
  'public/',
  'node_modules/three/',
  'node_modules/@mediapipe/tasks-vision/'
];

function cacheControl(rel) {
  if (rel.startsWith('node_modules/')) return 'public, max-age=86400';
  if (rel.startsWith('public/')) return 'public, max-age=3600';
  return 'no-cache'; // 源码每次带 ETag 校验，改完刷新即生效
}

function reply(response, status, body = '') {
  response.writeHead(status, { 'Content-Type': 'text/plain; charset=utf-8' }).end(body);
}

const handler = (request, response) => {
  const headOnly = request.method === 'HEAD';
  if (request.method !== 'GET' && !headOnly) {
    response.writeHead(405, { Allow: 'GET, HEAD' }).end();
    return;
  }

  let urlPath;
  try {
    urlPath = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
  } catch {
    reply(response, 400, 'Bad Request'); // 畸形百分号编码
    return;
  }
  if (urlPath.includes('\0')) {
    reply(response, 400, 'Bad Request');
    return;
  }

  const filePath = path.resolve(root, '.' + (urlPath === '/' ? '/index.html' : urlPath));
  // Windows 下 path.resolve 会把分隔符换成反斜杠，比较前统一成正斜杠，
  // 否则 'src/main.js'.startsWith('src/') 会失败，所有资源都返回 400
  const rel = path.relative(root, filePath).split(path.sep).join('/');
  const allowed = SERVED.some((entry) => (entry.endsWith('/') ? rel.startsWith(entry) : rel === entry));
  const type = mimeTypes[path.extname(filePath).toLowerCase()];
  if (!allowed || !type) {
    reply(response, 404, '404 Not Found');
    return;
  }

  fs.stat(filePath, (error, stat) => {
    if (error || !stat.isFile()) {
      reply(response, 404, '404 Not Found');
      return;
    }
    const etag = `W/"${stat.size.toString(16)}-${Math.floor(stat.mtimeMs).toString(16)}"`;
    const cache = { ETag: etag, 'Cache-Control': cacheControl(rel) };
    if (request.headers['if-none-match'] === etag) {
      response.writeHead(304, cache).end();
      return;
    }

    let start = 0;
    let end = stat.size - 1;
    let partial = false;
    const match = /^bytes=(\d*)-(\d*)$/.exec(request.headers.range || '');
    if (match && (match[1] !== '' || match[2] !== '')) {
      if (match[1] === '') {
        start = Math.max(0, stat.size - Number(match[2])); // bytes=-N：取末尾 N 字节
      } else {
        start = Number(match[1]);
        if (match[2] !== '') end = Math.min(end, Number(match[2]));
      }
      if (start > end) {
        response.writeHead(416, { 'Content-Range': `bytes */${stat.size}` }).end();
        return;
      }
      partial = true;
    }

    const headers = {
      ...cache,
      'Content-Type': type,
      'Accept-Ranges': 'bytes',
      'Content-Length': end - start + 1
    };
    if (partial) headers['Content-Range'] = `bytes ${start}-${end}/${stat.size}`;
    response.writeHead(partial ? 206 : 200, headers);
    if (headOnly || stat.size === 0) {
      response.end();
      return;
    }
    // 流式发送，不把 15 MB 的视频 / wasm 整个读进内存；客户端 seek 或关页面会中断连接，属正常，忽略
    pipeline(fs.createReadStream(filePath, { start, end }), response, () => {});
  });
};

const VIRTUAL_NIC = /vEthernet|WSL|Hyper-V|Docker|VMware|VirtualBox|Loopback|TAP/i;

function lanAddresses() {
  const result = [];
  const seen = new Set();
  for (const [name, addresses] of Object.entries(os.networkInterfaces())) {
    for (const net of addresses || []) {
      if (net.family !== 'IPv4' || net.internal || seen.has(net.address)) continue;
      seen.add(net.address);
      if (!VIRTUAL_NIC.test(name)) result.push({ name, address: net.address });
    }
  }
  return result;
}

function onListenError(error) {
  console.error(error.code === 'EADDRINUSE'
    ? `端口 ${port} 已被占用，换一个端口再试（PORT=${port + 1} npm start）`
    : error);
  process.exit(1);
}

const server = http.createServer(handler);
server.on('error', onListenError);
server.listen(port, host, () => {
  console.log(`Three.js scene running at http://localhost:${port}`);
  const lans = lanOpen ? lanAddresses() : [];
  for (const nic of lans) {
    console.log(`手机 / 平板访问（同一 Wi-Fi）: http://${nic.address}:${port}  [${nic.name}]`);
  }

  // 摄像头手势需要安全上下文（localhost 或 https），为手机追加 https 监听
  const keyPath = path.join(root, 'tools', 'certs', 'dev-key.pem');
  const certPath = path.join(root, 'tools', 'certs', 'dev-cert.pem');
  if (fs.existsSync(keyPath) && fs.existsSync(certPath)) {
    const httpsPort = Number(process.env.HTTPS_PORT) || port + 1;
    const secure = https.createServer({ key: fs.readFileSync(keyPath), cert: fs.readFileSync(certPath) }, handler);
    secure.on('error', onListenError);
    secure.listen(httpsPort, host, () => {
      console.log(`HTTPS（手机摄像头手势用）: https://localhost:${httpsPort}`);
      for (const nic of lans) {
        console.log(`  手机: https://${nic.address}:${httpsPort}  [${nic.name}]（首次需接受自签证书警告）`);
      }
    });
  } else if (lans.length > 0) {
    console.log('提示: 运行 npm run cert 生成自签证书后，手机可走 https 使用摄像头手势控球');
  }
});
