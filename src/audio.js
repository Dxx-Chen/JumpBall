/* 音效：全部用 WebAudio 实时合成，不引入任何音频文件。
 *
 * 零额外体积，且避开 file:// 下单文件版的加载与跨域问题；音高与音量能随
 * 落地冲击强度实时变化，这是预录素材做不到的。
 *
 * AudioContext 必须在用户手势之后创建，因此主页「开始闯关」的点击里调用
 * unlock()。在此之前所有播放请求都被静默忽略（音量数值仍会记录并持久化）。 */

const VOLUME_KEY = 'jumpball2.volume';
const DEFAULT_VOLUME = 0.7;

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

export function createAudio() {
  let ctx = null;
  let master = null;
  let volume = DEFAULT_VOLUME;
  let noiseBuffer = null;
  let landCount = 0;

  try {
    const saved = parseFloat(localStorage.getItem(VOLUME_KEY));
    if (!isNaN(saved)) volume = clamp(saved, 0, 1);
  } catch (e) {
    /* 隐私模式读不到，用默认值 */
  }

  function persist() {
    try {
      localStorage.setItem(VOLUME_KEY, String(volume));
    } catch (e) {
      /* 存不下就算了，不影响本次游玩 */
    }
  }

  /** 懒建 AudioContext；返回 null 表示当前不可发声 */
  function ensureContext() {
    if (ctx) {
      if (ctx.state === 'suspended' && ctx.resume) ctx.resume();
      return ctx;
    }
    const Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) return null;
    ctx = new Ctor();
    master = ctx.createGain();
    master.gain.value = volume;
    master.connect(ctx.destination);
    return ctx;
  }

  /** 30ms 指数衰减白噪声，给落地一点「冲击感」 */
  function getNoise(context) {
    if (noiseBuffer) return noiseBuffer;
    const length = Math.floor(context.sampleRate * 0.03);
    noiseBuffer = context.createBuffer(1, length, context.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) {
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, 3);
    }
    return noiseBuffer;
  }

  /** 单音：一个振荡器 + 快速起音、指数衰减 */
  function tone(frequency, duration, gain, type) {
    const context = ensureContext();
    if (!context || volume <= 0) return;
    const now = context.currentTime;
    const osc = context.createOscillator();
    const env = context.createGain();
    osc.type = type || 'triangle';
    osc.frequency.setValueAtTime(frequency, now);
    env.gain.setValueAtTime(0, now);
    env.gain.linearRampToValueAtTime(gain, now + 0.008);
    env.gain.exponentialRampToValueAtTime(0.0008, now + duration);
    osc.connect(env);
    env.connect(master);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  /**
   * 落地音。
   * @param {number} power 撞击强度，取自 ball.state.squash（0 ~ 0.28）
   *
   * 强度同时驱动音量、起始音高与噪声低通截止频率，于是「跳得高、落得重」
   * 听起来更沉更响，轻落地只是闷闷的一小声。
   */
  function land(power) {
    landCount += 1;
    const context = ensureContext();
    if (!context || volume <= 0) return;

    const now = context.currentTime;
    const strength = clamp(power == null ? 0.12 : power, 0.02, 0.28) / 0.28;
    const base = 240 + strength * 170;

    const osc = context.createOscillator();
    const env = context.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(base, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(64, base * 0.34), now + 0.1);
    env.gain.setValueAtTime(0, now);
    env.gain.linearRampToValueAtTime(0.34 + 0.5 * strength, now + 0.006);
    env.gain.exponentialRampToValueAtTime(0.0008, now + 0.16);
    osc.connect(env);
    env.connect(master);
    osc.start(now);
    osc.stop(now + 0.18);

    const noise = context.createBufferSource();
    noise.buffer = getNoise(context);
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 900 + 2800 * strength;
    const noiseGain = context.createGain();
    noiseGain.gain.value = 0.1 + 0.26 * strength;
    noise.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(master);
    noise.start(now);
  }

  return {
    /** 在用户手势里调用一次，解锁 AudioContext */
    unlock() {
      ensureContext();
    },
    /** 0 ~ 1；返回归一化后的实际值 */
    setVolume(value) {
      volume = clamp(value, 0, 1);
      if (master) master.gain.value = volume;
      persist();
      return volume;
    },
    getVolume() {
      return volume;
    },
    land,
    jump() {
      tone(520, 0.09, 0.12, 'sine');
    },
    click() {
      tone(660, 0.06, 0.1, 'sine');
    },
    /** 想跳但跳不了（冷却 / 额度用完）：一声短促低音，告诉玩家按键收到了 */
    deny() {
      tone(150, 0.07, 0.08, 'square');
    },
    /** 通关琶音 */
    clear() {
      [523, 659, 784, 1046].forEach((freq, i) => {
        setTimeout(() => tone(freq, 0.5, 0.16, 'triangle'), i * 130);
      });
    },
    /** 死亡低频下坠 */
    death() {
      tone(180, 0.55, 0.16, 'sawtooth');
      setTimeout(() => tone(96, 0.7, 0.12, 'triangle'), 90);
    },
    dispose() {
      if (ctx && ctx.close) ctx.close();
      ctx = null;
      master = null;
    },
    /** 自检用 */
    status() {
      return {
        context: ctx ? ctx.state : 'none',
        volume,
        masterGain: master ? master.gain.value : null,
        landCount
      };
    }
  };
}
