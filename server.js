import http from 'node:http';
import https from 'node:https';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
const port = Number(process.env.PORT) || 5173;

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

const handler = (request, response) => {
  const urlPath = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
  const relativePath = urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, '');
  const filePath = path.join(root, relativePath);

  if (!filePath.startsWith(root)) {
    response.writeHead(403).end('Forbidden');
    return;
  }

  fs.readFile(filePath, (error, data) => {
    if (error) {
      response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }).end('404 Not Found');
      return;
    }
    const type = mimeTypes[path.extname(filePath).toLowerCase()] || 'application/octet-stream';
    const range = request.headers.range;
    if (range) {
      const match = /^bytes=(\d*)-(\d*)$/.exec(range);
      if (match && (match[1] !== '' || match[2] !== '')) {
        const start = match[1] === '' ? 0 : Number(match[1]);
        const requestedEnd = match[2] === '' ? data.length - 1 : Number(match[2]);
        const end = Math.min(requestedEnd, data.length - 1);
        if (start <= end) {
          response.writeHead(206, {
            'Content-Type': type,
            'Cache-Control': 'no-cache',
            'Accept-Ranges': 'bytes',
            'Content-Range': `bytes ${start}-${end}/${data.length}`,
            'Content-Length': end - start + 1
          }).end(data.subarray(start, end + 1));
          return;
        }
      }
    }
    response.writeHead(200, {
      'Content-Type': type,
      'Cache-Control': 'no-cache',
      'Accept-Ranges': 'bytes',
      'Content-Length': data.length
    }).end(data);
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

const server = http.createServer(handler);
server.listen(port, () => {
  console.log(`Three.js scene running at http://localhost:${port}`);
  const lans = lanAddresses();
  for (const nic of lans) {
    console.log(`手机 / 平板访问（同一 Wi-Fi）: http://${nic.address}:${port}  [${nic.name}]`);
  }

  // 摄像头手势需要安全上下文（localhost 或 https），为手机追加 https 监听
  const keyPath = path.join(root, 'tools', 'certs', 'dev-key.pem');
  const certPath = path.join(root, 'tools', 'certs', 'dev-cert.pem');
  if (fs.existsSync(keyPath) && fs.existsSync(certPath)) {
    const httpsPort = Number(process.env.HTTPS_PORT) || port + 1;
    https.createServer({ key: fs.readFileSync(keyPath), cert: fs.readFileSync(certPath) }, handler)
      .listen(httpsPort, () => {
        console.log(`HTTPS（手机摄像头手势用）: https://localhost:${httpsPort}`);
        for (const nic of lans) {
          console.log(`  手机: https://${nic.address}:${httpsPort}  [${nic.name}]（首次需接受自签证书警告）`);
        }
      });
  } else if (lans.length > 0) {
    console.log('提示: 运行 npm run cert 生成自签证书后，手机可走 https 使用摄像头手势控球');
  }
});
