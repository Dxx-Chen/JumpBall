export const RADIUS = 1;
export const GRAVITY = -24;
export const BOUNCE_SPEED = 10;
export const JUMP_SPEED = 14.5;
// 主动跳跃次数上限：Infinity = 同一次腾空可无限连跳（原为 2 段跳）。
export const MAX_AIR_JUMPS = Infinity;
// 落点横向吸附容差：球半径大、竖条窄，纯点命中会在边缘误杀「看着同色」的落点。
// 基础容差修复贴边误判；「同色吸附辅助」手势开启后放宽到 ASSIST_EDGE。
export const LANDING_EDGE = 0.35;
export const ASSIST_EDGE = 0.9;
export const MOUSE_STEER_SENSITIVITY = 0.006;
export const STEER_MAX_X = 3;
export const STEER_SMOOTH = 0.0001;
export const SHARD_COUNT = 120;
export const SHATTER_SECONDS = 1;
export const COMBO_VISIBLE_SECONDS = 1.2;
export const PERFECT_CHANCE = 0.8;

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
export const CAM_HEIGHT = 4.2;
export const CAM_BACK = 9.2;
export const CAM_LOOK_AHEAD = 5;
