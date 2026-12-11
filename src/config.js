export const RADIUS = 1;
export const GRAVITY = -24;
export const BOUNCE_SPEED = 10;
export const JUMP_SPEED = 14.5;
// 一次腾空内最多再往前推进几排轨道（按排计，✌ 连跳一次算 2；竖条组的 3 条算一排）。
// 实测峰值（300 个种子）：1 排中位 9 m、最高 12 m，球始终在画面内；
// 2 排中位 19 m、最高 28 m，16:9 / 4:3 下约 4 成的跳球顶会短暂出屏；3 排起可达 50 m 以上。
export const MAX_AIR_JUMPS = 2;
// 跳跃冷却：每推进 1 排，之后要再安全落地这么多次才能再跳（跳 2 排 = 两倍）。
// 没有冷却时，每次落地后都按 Space，两个大块之间要判颜色的竖条排数从平均 3.41 降到 0.73（少 79%），
// 最优策略就是一直按。无头模拟的贪心 bot（每次落地后能跳就跳，60 个种子 × 400 秒）：
//   冷却 1 → 1.74 排   2 → 2.22 排   3 → 2.47 排（少 28%）   4 → 2.63 排   6 → 2.83 排
// 取 3：约每 4 次落地能跳一次，仍是有用的应急工具，但不再能当常规走法。
export const JUMP_COOLDOWN_LANDINGS = 3;
// 落点横向吸附容差：球半径大、竖条窄，纯点命中会在边缘误杀「看着同色」的落点。
// 基础容差修复贴边误判；「同色吸附辅助」手势开启后放宽到 ASSIST_EDGE。
export const LANDING_EDGE = 0.35;
export const ASSIST_EDGE = 0.9;
// 鼠标 / 触屏横向灵敏度按屏宽换算（见 steer-config.js）：横扫「屏宽 × span」刚好走完整条球道。
// 旧版按固定像素换算，1920 宽屏第 1 关要横扫 1000 px，390 宽手机第 1 关甚至一屏扫不到边；
// 且每关换一档（×1.0 … ×4.0），肌肉记忆每关作废。现在全关统一，玩家在设置里自己调。
export const MOUSE_SPAN_MAX = 0.6;  // 灵敏度滑杆最低档：要扫 60% 屏宽
export const MOUSE_SPAN_MIN = 0.15; // 最高档：15% 屏宽
export const TOUCH_SPAN_FACTOR = 1.8; // 手指能划的范围比鼠标小，触屏的 span 取鼠标的这么多倍
export const STEER_MAX_X = 3;
export const STEER_SMOOTH = 0.0001;
// 键盘（A/D、←/→）按住时目标点的横向速度，单位 世界单位/秒，不随关卡变。
// 无头模拟（每次落地后才知道走哪条道的最坏情况）：8 以上在 0.15 s 反应下不会因来不及换道而死，
// 12 在 0.3 s 反应下也不会。
export const KEY_STEER_SPEED = 12;
// 居中命中得分倍率的上限。倍率每次翻倍，不封顶的话约 50 次后超出安全整数、1000 次后变 Infinity。
export const CENTER_MULTIPLIER_MAX = 64;
export const SHARD_COUNT = 120;
export const SHATTER_SECONDS = 1;
export const COMBO_VISIBLE_SECONDS = 1.2;
// 非居中落地的评价：落点偏离所在轨道片中心不到这个距离算 PERFECT，否则 GREAT（贴边、靠吸附容差救回来的）。
export const PERFECT_OFFSET = 0.7;

export const BLACKHOLE_AHEAD = 34;
export const BLACKHOLE_RADIUS = 3.0;
export const BLACKHOLE_CENTER_Y = 2.6;
export const BLACKHOLE_RESPAWN_GAP = 10;
export const BLACKHOLE_PARTICLES = 110;
export const VICTORY_SUCK_SECONDS = 0.9;

export const DECK_HEIGHT = 0.5;
export const TRACK_WIDTH = 6.0;
export const LANDING_Y = RADIUS + DECK_HEIGHT;

export const LONG_PIECE_LEN = 6;
export const LANE_PIECE_LEN_Z = 6;
export const LANE_WIDTH_X = 2;
export const LANE_SPACING_X = 2.8;
export const GAP_MIN = 2;
export const GAP_MAX = 5;
export const TRACK_COLORS = [0xff68fd, 0xffe528, 0x15befc];
export const PIECE_POOL = 48;
export const AHEAD_COVERAGE = 70;
export const BEHIND_COVERAGE = 30;

export const GROUND_RADIUS = 90;
export const GRID_SIZE = 140;
export const GRID_DIVISIONS = 140;
export const GRID_CELL = GRID_SIZE / GRID_DIVISIONS;
export const FOG_FAR = 56;
export const REBASE_STEP = 64;
export const REBASE_LIMIT = 4096;

export const DOME_RADIUS = 400;
export const SCENE_DISTANCE = 150;
export const SCENE_FADE_SECONDS = 1.6;
export const ASSET_BASE = 'public/sky/';

// 固定正视角：相机钉在轨道中轴线上（x 恒为 0），由球的深度推导位置，不可转动。
// CAM_LOOK_AHEAD = 0 时球严格居中；取正值让注视点前移，球略低于中心、前路看得更远。
export const CAM_FOV = 45;
// 窄屏（竖屏手机）下，球贴边时的外沿最多落在画面半宽的这个比例处，超出就自动加大竖直视角（见 camera-fit.js）。
export const CAM_FIT_NDC = 0.9;
export const CAM_HEIGHT = 4.2;
export const CAM_BACK = 9.2;
export const CAM_LOOK_AHEAD = 5;
