import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const outDir = path.join(path.dirname(fileURLToPath(import.meta.url)), 'certs');
fs.mkdirSync(outDir, { recursive: true });
const keyPath = path.join(outDir, 'dev-key.pem');
const certPath = path.join(outDir, 'dev-cert.pem');

const sans = ['DNS:localhost', 'IP:127.0.0.1'];
for (const addresses of Object.values(os.networkInterfaces())) {
  for (const net of addresses || []) {
    if (net.family === 'IPv4' && !net.internal && !sans.includes('IP:' + net.address)) {
      sans.push('IP:' + net.address);
    }
  }
}

try {
  execFileSync('openssl', [
    'req', '-x509', '-newkey', 'rsa:2048',
    '-keyout', keyPath, '-out', certPath,
    '-days', '3650', '-nodes',
    '-subj', '/CN=small-game-dev',
    '-addext', 'subjectAltName=' + sans.join(','),
    '-addext', 'basicConstraints=critical,CA:TRUE'
  ], { stdio: 'pipe' });
} catch (error) {
  console.error('生成证书失败：未找到 openssl 或执行报错。');
  console.error('可手动安装 Git for Windows（自带 openssl）后重试。');
  console.error(error.message);
  process.exit(1);
}

console.log('自签证书已生成: ' + certPath);
console.log('SAN 覆盖: ' + sans.join(', '));
console.log('之后 npm start 会自动同时监听 https，手机用 https://<局域网IP>:<端口+1> 访问即可开启摄像头手势。');
console.log('浏览器会提示"不安全"（自签证书正常现象），点「高级 → 继续访问」即可。');
