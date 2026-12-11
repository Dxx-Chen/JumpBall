import * as THREE from 'three';
import {
  AHEAD_COVERAGE,
  BEHIND_COVERAGE,
  DECK_HEIGHT,
  GAP_MAX,
  GAP_MIN,
  LANE_PIECE_LEN_Z,
  LANE_SPACING_X,
  LANE_WIDTH_X,
  LONG_PIECE_LEN,
  PIECE_POOL,
  TRACK_COLORS,
  TRACK_WIDTH
} from './config.js';

function createPieceGeometry() {
  const geometry = new THREE.BoxGeometry(1, DECK_HEIGHT, 1);
  const position = geometry.attributes.position;
  const shades = new Float32Array(position.count * 3);
  for (let index = 0; index < position.count; index += 1) {
    const t = (position.getY(index) + DECK_HEIGHT / 2) / DECK_HEIGHT;
    const shade = 0.35 + 0.65 * t;
    shades[index * 3] = shade;
    shades[index * 3 + 1] = shade;
    shades[index * 3 + 2] = shade;
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(shades, 3));
  return geometry;
}

const LONG_KIND = 0;
const LANE_FIRST = 1;
const LANE_REST = 2;
const LONG_GROUP_SIZE = 1;
const SQUARE_GROUP_SIZE = 3;
const DEFAULT_STRIP_RUN = [2, 5];

export function createTrack(scene) {
  const mesh = new THREE.InstancedMesh(
    createPieceGeometry(),
    new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
    PIECE_POOL
  );
  mesh.castShadow = true;
  mesh.frustumCulled = false;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  scene.add(mesh);

  const matrix = new THREE.Matrix4();
  const position = new THREE.Vector3();
  const quaternion = new THREE.Quaternion();
  const scale = new THREE.Vector3();
  const color = new THREE.Color();
  const pieceCenter = new Float64Array(PIECE_POOL);
  const pieceLength = new Float64Array(PIECE_POOL);
  const pieceWidth = new Float64Array(PIECE_POOL);
  const pieceX = new Float64Array(PIECE_POOL);
  const pieceKind = new Uint8Array(PIECE_POOL);
  const pieceColor = new Uint32Array(PIECE_POOL);

  let head = 0;
  let tail = 0;
  let dirty = false;
  const groupQueue = [];
  let squareCountdown = 0; // 距离下一个大方块还要刷几组条形块（每次大方块后随机 2~5）
  let mode = 'mixed';
  let stripRun = DEFAULT_STRIP_RUN;
  let openingColor = TRACK_COLORS[0];

  function slotOf(index) {
    return ((index % PIECE_POOL) + PIECE_POOL) % PIECE_POOL;
  }

  function writeSlot(slot) {
    const length = pieceLength[slot];
    if (length > 0) {
      position.set(pieceX[slot], DECK_HEIGHT / 2, pieceCenter[slot]);
      scale.set(pieceWidth[slot], 1, length);
      color.setHex(pieceColor[slot]);
    } else {
      position.set(0, -50, 0);
      scale.set(0, 0, 0);
      color.setHex(0x000000);
    }
    matrix.compose(position, quaternion, scale);
    mesh.setMatrixAt(slot, matrix);
    mesh.setColorAt(slot, color);
    mesh.instanceMatrix.addUpdateRange(slot * 16, 16);
    mesh.instanceColor.addUpdateRange(slot * 3, 3);
    dirty = true;
  }

  function writePiece(index) {
    writeSlot(slotOf(index));
  }

  function shuffledColorOrder() {
    const order = [0, 1, 2];
    for (let index = order.length - 1; index > 0; index -= 1) {
      const pick = Math.floor(Math.random() * (index + 1));
      const swap = order[index];
      order[index] = order[pick];
      order[pick] = swap;
    }
    return order;
  }

  function pushPieceGroup() {
    if (mode === 'allLong') {
      groupQueue.push(LONG_PIECE_LEN, openingColor, TRACK_WIDTH, 0, LONG_KIND);
      return;
    }
    // 大方块后随机刷 stripRun[0]~stripRun[1] 组条形块，然后再下一个大方块
    if (squareCountdown <= 0) {
      squareCountdown = stripRun[0] + Math.floor(Math.random() * (stripRun[1] - stripRun[0] + 1));
      const color = TRACK_COLORS[Math.floor(Math.random() * TRACK_COLORS.length)];
      groupQueue.push(LONG_PIECE_LEN, color, TRACK_WIDTH, 0, LONG_KIND);
      return;
    }
    squareCountdown -= 1;
    const order = shuffledColorOrder();
    for (let lane = 0; lane < SQUARE_GROUP_SIZE; lane += 1) {
      groupQueue.push(
        LANE_PIECE_LEN_Z,
        TRACK_COLORS[order[lane]],
        LANE_WIDTH_X,
        (lane - 1) * LANE_SPACING_X,
        lane === 0 ? LANE_FIRST : LANE_REST
      );
    }
  }

  function pushLongOpening(colorHex) {
    groupQueue.push(LONG_PIECE_LEN, colorHex, TRACK_WIDTH, 0, LONG_KIND);
  }

  function spawnPiece(originDepth) {
    if (groupQueue.length === 0) pushPieceGroup();
    const length = groupQueue.shift();
    const paint = groupQueue.shift();
    const width = groupQueue.shift();
    const lateral = groupQueue.shift();
    const kind = groupQueue.shift();
    const slot = slotOf(head);
    if (head === 0) {
      pieceCenter[slot] = originDepth;
    } else if (kind === LANE_REST) {
      pieceCenter[slot] = pieceCenter[slotOf(head - 1)];
    } else {
      const previous = slotOf(head - 1);
      const gap = GAP_MIN + Math.random() * (GAP_MAX - GAP_MIN);
      pieceCenter[slot] = pieceCenter[previous] - pieceLength[previous] / 2 - gap - length / 2;
    }
    pieceLength[slot] = length;
    pieceWidth[slot] = width;
    pieceX[slot] = lateral;
    pieceKind[slot] = kind;
    pieceColor[slot] = paint;
    head += 1;
    writeSlot(slot);
  }

  function extend(depth) {
    while (head - tail < PIECE_POOL) {
      let frontEdge = depth;
      if (head > 0) {
        const previous = slotOf(head - 1);
        frontEdge = pieceCenter[previous] - pieceLength[previous] / 2;
      }
      if (frontEdge <= depth - AHEAD_COVERAGE) break;
      spawnPiece(depth);
    }
  }

  function recycle(depth, keepIndex) {
    const limit = depth + BEHIND_COVERAGE;
    while (tail < head && tail < keepIndex) {
      const slot = slotOf(tail);
      if (pieceCenter[slot] - pieceLength[slot] / 2 <= limit) break;
      pieceLength[slot] = 0;
      writeSlot(slot);
      tail += 1;
    }
  }

  function rebase(shift) {
    for (let index = tail; index < head; index += 1) {
      pieceCenter[slotOf(index)] -= shift;
      writePiece(index);
    }
  }

  /** 补足轨道片，直到索引 index 已生成（连跳需瞄准较远的片时用） */
  function ensureIndex(index) {
    let guard = 0;
    while (head <= index && guard < PIECE_POOL) {
      const previous = slotOf(head - 1);
      spawnPiece(head === 0 ? 0 : pieceCenter[previous]);
      guard += 1;
    }
  }

  /** 从 index 所在的那一排起往前数 rows 排，返回目标排第一片的序号。
   *  竖条组的 3 条共用一个中心，算一排；长块自己一排。 */
  function rowAhead(index, rows) {
    let target = index;
    for (let step = 0; step < rows; step += 1) {
      ensureIndex(target + SQUARE_GROUP_SIZE); // 一排最多 3 片，下一排的首片必在此范围内
      const center = pieceCenter[slotOf(target)];
      let next = target + 1;
      while (next < head && Math.abs(pieceCenter[slotOf(next)] - center) < 1e-6) next += 1;
      target = next;
    }
    return target;
  }

  function beginFrame() {
    mesh.instanceMatrix.clearUpdateRanges();
    if (mesh.instanceColor) mesh.instanceColor.clearUpdateRanges();
  }

  function flush() {
    if (!dirty) return;
    mesh.instanceMatrix.needsUpdate = true;
    mesh.instanceColor.needsUpdate = true;
    dirty = false;
  }

  function reset(originDepth, nextMode = 'mixed', nextStripRun = DEFAULT_STRIP_RUN) {
    head = 0;
    tail = 0;
    groupQueue.length = 0;
    squareCountdown = 0;
    mode = nextMode;
    stripRun = nextStripRun;
    openingColor = TRACK_COLORS[Math.floor(Math.random() * TRACK_COLORS.length)];
    for (let opening = 0; opening < 3; opening += 1) {
      pushLongOpening(openingColor);
    }
    for (let slot = 0; slot < PIECE_POOL; slot += 1) {
      pieceLength[slot] = 0;
      writeSlot(slot);
    }
    extend(originDepth);
    mesh.instanceMatrix.clearUpdateRanges();
    mesh.instanceColor.clearUpdateRanges();
    mesh.instanceMatrix.needsUpdate = true;
    mesh.instanceColor.needsUpdate = true;
    dirty = false;
  }

  reset(0);

  return {
    mesh,
    beginFrame,
    flush,
    extend,
    recycle,
    rebase,
    reset,
    centerOf(index) {
      return pieceCenter[slotOf(index)];
    },
    indexOf(depth, lateral = 0) {
      for (let index = tail; index < head; index += 1) {
        const slot = slotOf(index);
        if (
          Math.abs(depth - pieceCenter[slot]) * 2 <= pieceLength[slot] &&
          Math.abs(lateral - pieceX[slot]) * 2 <= pieceWidth[slot]
        ) return index;
      }
      return -1;
    },
    ensureIndex,
    rowAhead,
    /** 带容差、同色优先的落点判定（修复「看着同色却死」的边缘误杀）。
     *  - 只在深度命中的那一排里选（长块一排一片，竖条组一排三条，彼此不重叠）；
     *  - 若容差范围内有与 preferColor 同色的块，吸附到离球心最近的同色块 → 存活；
     *  - 否则取容差范围内最近的块，照常按异色碎裂 / 染色处理；
     *  - 完全够不到任何块才返回 -1（真空隙坠亡）。
     * edge 为横向吸附容差（在球半径与缝隙之间取一个防误杀的宽容值）。 */
    resolveLanding(depth, lateral, preferColor, edge = 0) {
      let bestSame = null;
      let bestAny = null;
      for (let index = tail; index < head; index += 1) {
        const slot = slotOf(index);
        const length = pieceLength[slot];
        if (length <= 0) continue;
        // 深度需落在该片（含半格球径余量）范围内
        if (Math.abs(depth - pieceCenter[slot]) > length / 2 + 0.5) continue;
        const dx = Math.abs(lateral - pieceX[slot]);
        const reach = pieceWidth[slot] / 2 + edge;
        if (dx > reach) continue;
        const isSafeColor = pieceKind[slot] === LONG_KIND || pieceColor[slot] === preferColor;
        if (isSafeColor) {
          if (!bestSame || dx < bestSame.dx) bestSame = { index, dx };
        }
        if (!bestAny || dx < bestAny.dx) bestAny = { index, dx };
      }
      if (bestSame) return bestSame.index;
      if (bestAny) return bestAny.index;
      return -1;
    },
    colorOf(index) {
      return pieceColor[slotOf(index)];
    },
    isLong(index) {
      return index >= tail && index < head && pieceKind[slotOf(index)] === LONG_KIND;
    },
    pieceX(index) {
      return pieceX[slotOf(index)];
    },
    liveCount() {
      return head - tail;
    }
  };
}
