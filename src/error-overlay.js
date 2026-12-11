const errorBox = document.getElementById('error');

function showError(message) {
  errorBox.style.display = 'grid';
  errorBox.textContent = message;
}

window.addEventListener('error', (event) => {
  showError('场景加载失败：' + (event.message || '未知错误'));
});
document.getElementById('app').addEventListener('webglcontextcreationerror', (event) => {
  showError('无法创建 WebGL 上下文：' + (event.statusMessage || '请在浏览器设置中开启硬件加速'));
});
setTimeout(() => {
  if (window.__sceneReady) return;
  showError('场景未能启动。请依次检查：1) 先执行 npm install，确认 node_modules/three 存在；'
    + '2) 用 npm start 启动后访问 npm 输出里的地址（电脑用 localhost，手机用同 Wi-Fi 的局域网 IP），'
    + '不要直接双击 index.html（file:// 下浏览器会因跨域策略拦截本地 ES 模块）；'
    + '3) 打开浏览器控制台查看具体报错。');
}, 12000);
