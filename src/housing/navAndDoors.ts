import * as THREE from 'three';

export interface SolidBox2D {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  label?: string;
}

export interface DoorLeaf {
  pivot: THREE.Group;
  closedAngle: number;
  openAngle: number;
}

export interface HingedDoor {
  localX: number;
  localZ: number;
  worldPos: THREE.Vector3;
  leaves: DoorLeaf[];
  openProgress: number;
}

export interface SleepSlot {
  pos: THREE.Vector3;
  pillowPos: THREE.Vector3;
  footPos: THREE.Vector3;
  approachPos: THREE.Vector3;
  bedTopY: number;
  rotY: number;
  occupantId: number | null;
}

export interface SeatSlot {
  pos: THREE.Vector3;
  approachPos: THREE.Vector3;
  seatY: number;
  rotY: number;
  category: 'dining' | 'sofa' | 'armchair' | 'hujra' | 'dastarkhwan' | 'veranda';
  occupantId: number | null;
}

export interface StandSlot {
  pos: THREE.Vector3;
  rotY: number;
  category: 'kitchen' | 'sink' | 'bathroom' | 'yard' | 'veranda' | 'hearth';
  occupantId: number | null;
}

export interface HouseNavGrid {
  minX: number;
  minZ: number;
  cellSize: number;
  cols: number;
  rows: number;
  walkable: Uint8Array;
}

/**
 * Rasterizes local-space solid AABBs (walls with real doorway gaps + furniture)
 * into a compact 0.35m 2D walkable grid padded by 0.22m NPC body radius.
 */
export function buildNavGrid(
  minX: number,
  maxX: number,
  minZ: number,
  maxZ: number,
  solidBoxes: SolidBox2D[],
  cellSize = 0.35,
  bodyRadius = 0.22
): HouseNavGrid {
  const cols = Math.max(4, Math.ceil((maxX - minX) / cellSize));
  const rows = Math.max(4, Math.ceil((maxZ - minZ) / cellSize));
  const walkable = new Uint8Array(cols * rows);
  walkable.fill(1);

  for (const b of solidBoxes) {
    const bx0 = b.minX - bodyRadius;
    const bx1 = b.maxX + bodyRadius;
    const bz0 = b.minZ - bodyRadius;
    const bz1 = b.maxZ + bodyRadius;
    const c0 = Math.max(0, Math.floor((bx0 - minX) / cellSize));
    const c1 = Math.min(cols - 1, Math.floor((bx1 - minX) / cellSize));
    const r0 = Math.max(0, Math.floor((bz0 - minZ) / cellSize));
    const r1 = Math.min(rows - 1, Math.floor((bz1 - minZ) / cellSize));
    for (let r = r0; r <= r1; r++) {
      const rowOff = r * cols;
      for (let c = c0; c <= c1; c++) {
        walkable[rowOff + c] = 0;
      }
    }
  }
  return { minX, minZ, cellSize, cols, rows, walkable };
}

function worldCell(grid: HouseNavGrid, c: number, r: number): [number, number] {
  return [grid.minX + (c + 0.5) * grid.cellSize, grid.minZ + (r + 0.5) * grid.cellSize];
}

function nearestWalkableCell(grid: HouseNavGrid, lx: number, lz: number): number {
  const c0 = Math.max(0, Math.min(grid.cols - 1, Math.floor((lx - grid.minX) / grid.cellSize)));
  const r0 = Math.max(0, Math.min(grid.rows - 1, Math.floor((lz - grid.minZ) / grid.cellSize)));
  if (grid.walkable[r0 * grid.cols + c0]) return r0 * grid.cols + c0;
  for (let rad = 1; rad <= 6; rad++) {
    for (let dr = -rad; dr <= rad; dr++) {
      const r = r0 + dr;
      if (r < 0 || r >= grid.rows) continue;
      for (let dc = -rad; dc <= rad; dc++) {
        const c = c0 + dc;
        if (c < 0 || c >= grid.cols) continue;
        const idx = r * grid.cols + c;
        if (grid.walkable[idx]) return idx;
      }
    }
  }
  return r0 * grid.cols + c0;
}

/**
 * Lightweight 8-directional BFS/A* on the local house navGrid, returning smoothed local [x, z] waypoints.
 */
export function findLocalNavPath(
  grid: HouseNavGrid,
  sx: number,
  sz: number,
  tx: number,
  tz: number
): Array<[number, number]> {
  const start = nearestWalkableCell(grid, sx, sz);
  const goal = nearestWalkableCell(grid, tx, tz);
  if (start === goal) return [[tx, tz]];

  const total = grid.cols * grid.rows;
  const visited = new Uint8Array(total);
  const parent = new Int32Array(total);
  parent.fill(-1);
  const queue = new Int32Array(total);
  let head = 0;
  let tail = 0;

  visited[start] = 1;
  queue[tail++] = start;

  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
    [1, 1],
    [1, -1],
    [-1, 1],
    [-1, -1]
  ];

  let found = false;
  while (head < tail) {
    const cur = queue[head++];
    if (cur === goal) {
      found = true;
      break;
    }
    const cr = Math.floor(cur / grid.cols);
    const cc = cur - cr * grid.cols;
    for (let d = 0; d < 8; d++) {
      const nc = cc + dirs[d][0];
      const nr = cr + dirs[d][1];
      if (nc < 0 || nc >= grid.cols || nr < 0 || nr >= grid.rows) continue;
      const ni = nr * grid.cols + nc;
      if (visited[ni] || !grid.walkable[ni]) continue;
      // Prevent corner-cutting through diagonal solid wall cells
      if (d >= 4) {
        if (!grid.walkable[cr * grid.cols + nc] || !grid.walkable[nr * grid.cols + cc]) continue;
      }
      visited[ni] = 1;
      parent[ni] = cur;
      queue[tail++] = ni;
    }
  }

  if (!found) return [[tx, tz]];

  const raw: Array<[number, number]> = [];
  let cur = goal;
  while (cur !== -1 && cur !== start) {
    const r = Math.floor(cur / grid.cols);
    const c = cur - r * grid.cols;
    raw.push(worldCell(grid, c, r));
    cur = parent[cur];
  }
  raw.reverse();

  // Remove redundant collinear intermediate points for silky-smooth walking
  const smoothed: Array<[number, number]> = [];
  for (let i = 0; i < raw.length; i++) {
    if (i === 0 || i === raw.length - 1) {
      smoothed.push(raw[i]);
      continue;
    }
    const p = raw[i - 1];
    const m = raw[i];
    const n = raw[i + 1];
    const d1x = m[0] - p[0];
    const d1z = m[1] - p[1];
    const d2x = n[0] - m[0];
    const d2z = n[1] - m[1];
    if (Math.abs(d1x * d2z - d1z * d2x) > 0.01) {
      smoothed.push(m);
    }
  }
  if (smoothed.length === 0) smoothed.push([tx, tz]);
  else smoothed[smoothed.length - 1] = [tx, tz];
  return smoothed;
}

/** Smoothly opens doors within 1.4m of any NPC and closes them gently once clear (>1.55m). */
export function updateHingedDoors(
  doors: HingedDoor[],
  npcPositions: ReadonlyArray<{ x: number; z: number }>,
  dt: number
): void {
  const rate = 1 / 0.25; // ~0.25s smooth open/close
  for (const d of doors) {
    let near = false;
    const thr = d.openProgress > 0.05 ? 1.55 : 1.4;
    const thr2 = thr * thr;
    for (let i = 0; i < npcPositions.length; i++) {
      const dx = npcPositions[i].x - d.worldPos.x;
      const dz = npcPositions[i].z - d.worldPos.z;
      if (dx * dx + dz * dz <= thr2) {
        near = true;
        break;
      }
    }
    const target = near ? 1 : 0;
    if (d.openProgress === target) continue;
    d.openProgress =
      target > d.openProgress
        ? Math.min(1, d.openProgress + dt * rate)
        : Math.max(0, d.openProgress - dt * rate);
    const t = d.openProgress;
    const sm = t * t * (3 - 2 * t);
    for (const leaf of d.leaves) {
      leaf.pivot.rotation.y = leaf.closedAngle + (leaf.openAngle - leaf.closedAngle) * sm;
    }
  }
}

/** Hard clamp preventing an NPC local point from penetrating any solid wall or furniture box. */
export function clampOutsideSolidBoxes(
  lx: number,
  lz: number,
  solidBoxes: SolidBox2D[],
  pad = 0.2
): [number, number] {
  let x = lx;
  let z = lz;
  for (let i = 0; i < solidBoxes.length; i++) {
    const b = solidBoxes[i];
    const minX = b.minX - pad;
    const maxX = b.maxX + pad;
    const minZ = b.minZ - pad;
    const maxZ = b.maxZ + pad;
    if (x > minX && x < maxX && z > minZ && z < maxZ) {
      const dl = x - minX;
      const dr = maxX - x;
      const dt = z - minZ;
      const db = maxZ - z;
      const m = Math.min(dl, dr, dt, db);
      if (m === dl) x = minX;
      else if (m === dr) x = maxX;
      else if (m === dt) z = minZ;
      else z = maxZ;
    }
  }
  return [x, z];
}
