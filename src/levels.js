/* 每关的全部差异都在这里：
 *   trackMode  轨道结构。'mixed' = 大块 / 竖条组交替；'allLong' = 全同色长直板（目前没有关卡使用）
 *   stripRun   两个大块之间连刷几组竖条 [最少, 最多]。大块是唯一的「歇脚点」（染色且必定安全），
 *              间隔越长越没得歇，这是各关难度的主要变量。落地节奏恒为 0.833 s，不随关卡变
 *   bounces    累计安全落地多少次后刷出黑洞（Infinity = 无尽模式）
 * 需要判颜色的落地占比：第1关 1/2 → 第2关 71% → 第3关 78% → 第4关 85% → 无尽 88%。
 * 目标跳数逐关翻倍（20 / 40 / 80 / 160），不再是 1 / 10 / 20 / 200 那种 10 倍的断崖。 */
export const LEVELS = [
  {
    name: '火星启程',
    en: 'MARS',
    planet: 0,
    trackMode: 'mixed',
    stripRun: [1, 1],
    bounces: 20
  },
  {
    name: '地球巡航',
    en: 'EARTH',
    planet: 1,
    trackMode: 'mixed',
    stripRun: [2, 3],
    bounces: 40
  },
  {
    name: '金星迷航',
    en: 'VENUS',
    planet: 2,
    trackMode: 'mixed',
    stripRun: [2, 5],
    bounces: 80
  },
  {
    name: '水星逃亡',
    en: 'MERCURY',
    planet: 3,
    trackMode: 'mixed',
    stripRun: [4, 7],
    bounces: 160
  },
  {
    name: '无限模式',
    en: 'INFINITY',
    planet: 0,
    trackMode: 'mixed',
    stripRun: [5, 9],
    bounces: Infinity,
    infinite: true
  }
];
