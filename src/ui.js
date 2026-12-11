/* 界面层：只管「显示什么」和「点了去哪」，不含任何玩法逻辑。
 *
 * 所有面板共用一套显隐机制：元素带 hidden 属性，CSS 用 [hidden] 兜住，
 * 与既有的 #gameover / #level-select 写法保持一致。
 * 按钮回调由 main.js 通过 on()/onRange() 自行绑定，这里不持有任何玩法引用。 */

export function createUI() {
  const els = {};
  const byId = (id) => document.getElementById(id);

  function init() {
    els.home = byId('home');
    els.settings = byId('settings');
    els.pauseMenu = byId('pause-menu');
    els.allclear = byId('allclear');
    els.countdown = byId('countdown');
    els.countNum = byId('countdown-num');
    els.pauseButton = byId('pause');
    els.levelSelect = byId('level-select');
    els.gameover = byId('gameover');
    els.volumeSlider = byId('vol');
    els.volumeValue = byId('vol-value');
    els.gestureSwitch = byId('gesture-toggle');
    els.gestureValue = byId('gesture-value');
    els.sensSlider = byId('sens');
    els.sensValue = byId('sens-value');
    els.gestureHint = byId('gesture-hint');
    return els;
  }

  /** 设置窗口从哪儿打开的，返回时回哪儿 */
  let settingsReturnTo = 'home';

  function show(node, visible) {
    if (node) node.hidden = !visible;
  }

  /** 暂停时压暗整个画面；菜单面板 z-index 更高，保持正常亮度 */
  function setDimmed(on) {
    document.body.classList.toggle('is-paused', !!on);
  }

  function hideOverlays() {
    show(els.settings, false);
    show(els.pauseMenu, false);
    show(els.allclear, false);
    show(els.countdown, false);
    show(els.levelSelect, false);
    show(els.gameover, false);
  }

  return {
    init,
    elements: () => els,

    /* ---------- 主页 ---------- */
    showHome() {
      hideOverlays();
      setDimmed(false);
      show(els.home, true);
      show(els.pauseButton, false);
    },
    isHomeVisible: () => els.home && !els.home.hidden,

    /* ---------- 游戏中 ---------- */
    showGame() {
      hideOverlays();
      setDimmed(false);
      show(els.home, false);
      show(els.pauseButton, true);
    },

    /* ---------- 暂停菜单 ---------- */
    showPauseMenu() {
      show(els.pauseMenu, true);
      show(els.pauseButton, false);
      setDimmed(true);
    },
    hidePauseMenu() {
      show(els.pauseMenu, false);
      show(els.pauseButton, true);
    },
    isPauseMenuVisible: () => els.pauseMenu && !els.pauseMenu.hidden,

    /* ---------- 倒计时（3/2/1 大字） ---------- */
    showCountdown(n) {
      setDimmed(true);
      show(els.pauseMenu, false);
      show(els.pauseButton, false);
      els.countNum.textContent = String(n);
      show(els.countdown, true);
    },
    setCountdown(n) {
      if (els.countNum.textContent !== String(n)) els.countNum.textContent = String(n);
    },
    hideCountdown() {
      show(els.countdown, false);
      setDimmed(false);
      show(els.pauseButton, true);
    },

    /* ---------- 设置窗口 ---------- */
    openSettings(returnTo) {
      settingsReturnTo = returnTo || 'home';
      /* 从暂停菜单或通关界面进入时，把背后的卡片收掉，避免两张卡叠着 */
      if (settingsReturnTo === 'pause') show(els.pauseMenu, false);
      if (settingsReturnTo === 'clear') show(els.allclear, false);
      show(els.settings, true);
    },
    closeSettings() {
      show(els.settings, false);
      const where = settingsReturnTo;
      settingsReturnTo = 'home';
      return where;
    },
    isSettingsVisible: () => els.settings && !els.settings.hidden,

    /* ---------- 全部通关 ---------- */
    showAllClear() {
      hideOverlays();
      setDimmed(true);
      show(els.allclear, true);
      show(els.pauseButton, false);
    },
    isAllClearVisible: () => els.allclear && !els.allclear.hidden,

    /* ---------- 控件回显 ---------- */
    renderVolume(value) {
      const percent = Math.round(value * 100);
      if (els.volumeSlider) els.volumeSlider.value = String(percent);
      if (els.volumeValue) els.volumeValue.textContent = percent + '%';
    },
    renderSensitivity(value) {
      const percent = Math.round(value * 100);
      if (els.sensSlider) els.sensSlider.value = String(percent);
      if (els.sensValue) els.sensValue.textContent = percent + '%';
    },
    renderGesture(on, note) {
      if (els.gestureSwitch) {
        els.gestureSwitch.textContent = on ? '关闭手势' : '开启手势';
        els.gestureSwitch.classList.toggle('on', !!on);
      }
      if (els.gestureValue) els.gestureValue.textContent = on ? '开' : '关';
      if (els.gestureHint && note != null) els.gestureHint.textContent = note;
    },

    /** main.js 需要单独控制压暗（例如从暂停进选关时先撤遮罩） */
    setDimmed,

    /* ---------- 通用绑定 ---------- */
    bind(id, type, handler) {
      const el = byId(id);
      if (el) el.addEventListener(type, (event) => handler(event));
    },
    on(id, handler) {
      this.bind(id, 'click', handler);
    },
    onRange(id, handler) {
      this.bind(id, 'input', (event) => handler(Number(event.target.value) / 100));
    },

    /** 浏览器通常不允许脚本关闭标签页，失败时交回调用方处理 */
    tryCloseWindow(onFailure) {
      try {
        window.close();
      } catch (e) {
        /* 忽略 */
      }
      setTimeout(() => {
        if (!window.closed && onFailure) onFailure();
      }, 120);
    }
  };
}
