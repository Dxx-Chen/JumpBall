import { CENTER_MULTIPLIER_MAX, COMBO_VISIBLE_SECONDS, PERFECT_OFFSET, SCENE_DISTANCE } from './config.js';
import { SCENES } from './scenes.js';
import { LEVELS } from './levels.js';

function isLevelUnlocked(index) {
  return index < LEVELS.length;
}

export function createHud(onSelectPlanet, onRestart, onPickLevel) {
  const distanceEl = document.getElementById('distance');
  const gameoverEl = document.getElementById('gameover');
  const gameoverTitleEl = document.getElementById('gameover-title');
  const gameoverReasonEl = document.getElementById('gameover-reason');
  const gameoverScoreEl = document.getElementById('gameover-score');
  const gameoverKickerEl = document.getElementById('gameover-kicker');
  const restartEl = document.getElementById('restart');
  const runInfoEl = document.getElementById('run-info');
  const levelSelectEl = document.getElementById('level-select');
  const levelCardsEl = document.getElementById('level-cards');
  const comboEl = document.getElementById('combo');
  const comboWordEl = document.getElementById('combo-word');
  const comboCountEl = document.getElementById('combo-count');
  const planetNumberEl = document.getElementById('planet-number');
  const planetNameEl = document.getElementById('planet-name');
  const factsEl = document.getElementById('facts');
  const nextNameEl = document.getElementById('next-name');
  const planetListEl = document.getElementById('planet-list');
  const progressBarEl = document.getElementById('progress-bar');
  document.getElementById('scene-step').textContent = SCENE_DISTANCE;

  SCENES.forEach((sceneDef, index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.key = sceneDef.key;
    button.textContent = sceneDef.name;
    button.addEventListener('click', () => onSelectPlanet(index));
    planetListEl.appendChild(button);
  });

  document.getElementById('restart').addEventListener('click', () => onRestart());

  LEVELS.forEach((level, index) => {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'level-card';
    if (!isLevelUnlocked(index)) card.classList.add('locked');
    card.style.setProperty('--accent', '#' + SCENES[level.planet].palette.rim.toString(16).padStart(6, '0'));
    const numberEl = document.createElement('span');
    numberEl.className = 'level-card-no';
    numberEl.textContent = '第' + (index + 1) + '关';
    const nameEl = document.createElement('span');
    nameEl.className = 'level-card-name';
    nameEl.textContent = level.name;
    const metaEl = document.createElement('span');
    metaEl.className = 'level-card-meta';
    metaEl.textContent = level.en + (isFinite(level.bounces) ? ' · 黑洞目标 ' + level.bounces + ' 跳' : ' · 无尽挑战');
    card.appendChild(numberEl);
    card.appendChild(nameEl);
    card.appendChild(metaEl);
    card.addEventListener('click', () => {
      if (isLevelUnlocked(index)) onPickLevel(index);
    });
    levelCardsEl.appendChild(card);
  });

  const GAMEOVER_COPY = {
    shatter: ['小球碎了', '砸在了异色竖条上'],
    fall: ['坠入太空', '落进了轨道的缝隙']
  };

  const scoreEl = document.getElementById('score-display');

  let comboVisible = false;
  let comboCount = 0;
  let comboTimer = 0;
  let centerStreak = 0;
  let score = 0;

  function popElement(el) {
    el.classList.remove('combo-pop');
    void el.offsetWidth;
    el.classList.add('combo-pop');
  }

  return {
    registerHit(colorHex, centered = false, offset = Infinity) {
      comboTimer = COMBO_VISIBLE_SECONDS;
      comboEl.style.setProperty('--glow', '#' + colorHex.toString(16).padStart(6, '0'));
      comboEl.style.opacity = '1';

      let multiplier;
      if (centered) {
        centerStreak += 1;
        multiplier = Math.min(CENTER_MULTIPLIER_MAX, Math.pow(2, centerStreak)); // 2, 4, 8 … 封顶
        comboWordEl.textContent = 'CENTER';
        comboCountEl.textContent = 'x' + multiplier;
        popElement(comboWordEl);
        popElement(comboCountEl);
      } else {
        centerStreak = 0;
        multiplier = 1;
        if (comboVisible) {
          comboCount += 1;
        } else {
          comboVisible = true;
          comboCount = 1;
          // 落点越接近轨道片中心越好看：贴边、靠吸附容差救回来的只给 GREAT
          comboWordEl.textContent = offset < PERFECT_OFFSET ? 'PERFECT' : 'GREAT';
          popElement(comboWordEl);
        }
        comboCountEl.textContent = 'x' + comboCount;
        popElement(comboCountEl);
      }
      score += multiplier;
      if (scoreEl) scoreEl.textContent = '得分 ' + score;
      comboEl.hidden = false;
    },
    tick(deltaTime) {
      if (!comboVisible) return;
      comboTimer -= deltaTime;
      if (comboTimer <= 0.45) {
        comboEl.style.opacity = Math.max(0, comboTimer / 0.45).toFixed(3);
      }
      if (comboTimer <= 0) {
        comboVisible = false;
        comboCount = 0;
        comboEl.hidden = true;
        comboEl.style.opacity = '1';
      }
    },
    hideCombo() {
      comboVisible = false;
      comboCount = 0;
      comboTimer = 0;
      centerStreak = 0;
      comboEl.hidden = true;
      comboEl.style.opacity = '1';
    },
    getScore() { return score; },
    resetScore() {
      score = 0;
      centerStreak = 0;
      if (scoreEl) scoreEl.textContent = '得分 0';
    },
    showGameOver(kind, distance, levelLabel) {
      const copy = GAMEOVER_COPY[kind] || GAMEOVER_COPY.shatter;
      gameoverEl.classList.remove('victory');
      gameoverKickerEl.textContent = 'GAME OVER';
      restartEl.textContent = '重新开始';
      gameoverTitleEl.textContent = copy[0];
      gameoverReasonEl.textContent = levelLabel ? levelLabel + ' · ' + copy[1] : copy[1];
      gameoverScoreEl.textContent = '这次跑了 ' + Math.floor(distance) + ' m · 得分 ' + score;
      gameoverEl.hidden = false;
    },
    showVictory(options) {
      const { levelLabel, distance, bounces, hasNext, nextLabel } = options;
      gameoverEl.classList.add('victory');
      gameoverKickerEl.textContent = hasNext ? 'VICTORY' : 'ALL CLEAR';
      gameoverTitleEl.textContent = hasNext ? '通过「' + levelLabel + '」' : '全部通关';
      gameoverReasonEl.textContent = hasNext
        ? '黑洞已达，下一站「' + nextLabel + '」'
        : '四颗行星全部穿越，你就是黑洞旅人';
      gameoverScoreEl.textContent = '跑了 ' + Math.floor(distance) + ' m · 碰撞 ' + bounces + ' 次 · 得分 ' + score;
      restartEl.textContent = hasNext ? '下一关' : '再来一局';
      gameoverEl.hidden = false;
    },
    hideGameOver() {
      gameoverEl.classList.remove('victory');
      gameoverEl.hidden = true;
    },
    showLevelSelect() {
      levelSelectEl.hidden = false;
    },
    hideLevelSelect() {
      levelSelectEl.hidden = true;
    },
    renderPlanet(index) {
      const sceneDef = SCENES[index];
      planetNumberEl.textContent = sceneDef.number;
      planetNameEl.textContent = sceneDef.name.toUpperCase();
      factsEl.innerHTML = sceneDef.facts
        .map(([label, value]) => `<dt>${label}</dt><dd>${value}</dd>`)
        .join('');
      nextNameEl.textContent = SCENES[(index + 1) % SCENES.length].name;
      for (const button of planetListEl.children) {
        button.classList.toggle('active', button.dataset.key === sceneDef.key);
      }
    },
    setDistance(distance) {
      distanceEl.textContent = Math.floor(distance) + ' m';
    },
    setRunInfo(levelLabel, bounces, target) {
      const infinite = !isFinite(target);
      runInfoEl.textContent = infinite
        ? levelLabel + ' · 碰撞 ' + bounces
        : bounces >= target
          ? levelLabel + ' · 跳进黑洞！'
          : levelLabel + ' · 碰撞 ' + bounces + ' / ' + target;
    },
    setProgress(ratio) {
      progressBarEl.style.width = (100 * ratio).toFixed(1) + '%';
    },
    setAccent(color) {
      const hex = '#' + color.getHexString();
      progressBarEl.style.background = hex;
      planetNameEl.style.color = hex;
    }
  };
}
