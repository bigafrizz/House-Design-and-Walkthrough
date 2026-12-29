import type {
  DoorSwingSide,
  FloorLevel,
  Opening,
  Point2D,
  Room,
  Staircase,
  Wall,
} from '../types/project';

/** Vertical elevation of finished basement floor relative to main floor y = 0 (-9' 0") */
export const BASEMENT_FLOOR_Y = -2.7432;
/** Clear basement wall height (8' 6" — meets underside of main floor slab at -0.14m flush) */
export const BASEMENT_WALL_HEIGHT = 2.6032;

export function normalizeLevel(level?: FloorLevel): FloorLevel {
  return level === 'basement' ? 'basement' : 'main';
}

export function getLevelElevation(level?: FloorLevel): number {
  return level === 'basement' ? BASEMENT_FLOOR_Y : 0;
}

export interface WallRectSegment {
  uStart: number;
  uEnd: number;
  yBottom: number;
  yTop: number;
}

export interface ResolvedOpening extends Opening {
  /** Clamped center distance along wall from wall start */
  clampedOffset: number;
  uStart: number;
  uEnd: number;
  yBottom: number;
  yTop: number;
}

export interface SplitWallResult {
  pillars: WallRectSegment[];
  headers: WallRectSegment[];
  spandrels: WallRectSegment[];
  resolvedOpenings: ResolvedOpening[];
}

export interface WallJoinAdjustment {
  extendStart: number;
  extendEnd: number;
}

export function distance2D(a: Point2D, b: Point2D): number {
  return Math.hypot(b.x - a.x, b.z - a.z);
}

export function wallLength(wall: Pick<Wall, 'start' | 'end'>): number {
  return distance2D(wall.start, wall.end);
}

/**
 * Returns Three.js rotation.y angle so local +X aligns with (start -> end).
 * With +X = East and +Z = South: local +Z faces inward for clockwise perimeter walls.
 */
export function wallAngle(wall: Pick<Wall, 'start' | 'end'>): number {
  return Math.atan2(-(wall.end.z - wall.start.z), wall.end.x - wall.start.x);
}

/**
 * Determines which side of a wall a 2D world point falls on.
 * Matches Three.js local +Z ('in') and local -Z ('out') normal (-dz/len, +dx/len).
 */
export function getWallCursorSide(
  point: Point2D,
  wall: Pick<Wall, 'start' | 'end'>,
): DoorSwingSide {
  const dx = wall.end.x - wall.start.x;
  const dz = wall.end.z - wall.start.z;
  const len = Math.hypot(dx, dz);
  if (len < 1e-8) return 'in';
  const signedDist = ((point.x - wall.start.x) * -dz + (point.z - wall.start.z) * dx) / len;
  return signedDist >= 0 ? 'in' : 'out';
}

export function projectPointOnSegment(
  point: Point2D,
  start: Point2D,
  end: Point2D,
): { t: number; closest: Point2D; dist: number; along: number; length: number } {
  const dx = end.x - start.x;
  const dz = end.z - start.z;
  const lenSq = dx * dx + dz * dz;
  if (lenSq < 1e-8) {
    return {
      t: 0,
      closest: { x: start.x, z: start.z },
      dist: distance2D(point, start),
      along: 0,
      length: 0,
    };
  }
  const length = Math.sqrt(lenSq);
  const rawT = ((point.x - start.x) * dx + (point.z - start.z) * dz) / lenSq;
  const t = Math.max(0, Math.min(1, rawT));
  const closest = { x: start.x + t * dx, z: start.z + t * dz };
  return {
    t,
    closest,
    dist: distance2D(point, closest),
    along: t * length,
    length,
  };
}

export function pointToSegmentDistance(
  point: Point2D,
  start: Point2D,
  end: Point2D,
): number {
  return projectPointOnSegment(point, start, end).dist;
}

export function snapValue(value: number, step: number): number {
  if (step <= 0) return value;
  return Math.round(value / step) * step;
}

export function snapPointToGrid(
  point: Point2D,
  gridSize: number,
  enabled: boolean,
): Point2D {
  if (!enabled || gridSize <= 0) return { x: point.x, z: point.z };
  return {
    x: snapValue(point.x, gridSize),
    z: snapValue(point.z, gridSize),
  };
}

export function findNearestEndpoint(
  point: Point2D,
  walls: Wall[],
  threshold: number,
  excludeWallId?: string,
): Point2D | null {
  let best: Point2D | null = null;
  let bestDist = threshold;
  for (const wall of walls) {
    if (wall.id === excludeWallId) continue;
    for (const candidate of [wall.start, wall.end]) {
      const d = distance2D(point, candidate);
      if (d <= bestDist) {
        bestDist = d;
        best = { x: candidate.x, z: candidate.z };
      }
    }
  }
  return best;
}

export function polygonSignedArea(points: Point2D[]): number {
  if (points.length < 3) return 0;
  let sum = 0;
  for (let i = 0; i < points.length; i++) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    sum += a.x * b.z - b.x * a.z;
  }
  return sum * 0.5;
}

export function polygonArea(points: Point2D[]): number {
  return Math.abs(polygonSignedArea(points));
}

export function polygonCentroid(points: Point2D[]): Point2D {
  if (points.length === 0) return { x: 0, z: 0 };
  if (points.length < 3) {
    const sx = points.reduce((acc, p) => acc + p.x, 0);
    const sz = points.reduce((acc, p) => acc + p.z, 0);
    return { x: sx / points.length, z: sz / points.length };
  }
  const signedArea = polygonSignedArea(points);
  if (Math.abs(signedArea) < 1e-6) {
    const sx = points.reduce((acc, p) => acc + p.x, 0);
    const sz = points.reduce((acc, p) => acc + p.z, 0);
    return { x: sx / points.length, z: sz / points.length };
  }
  let cx = 0;
  let cz = 0;
  for (let i = 0; i < points.length; i++) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    const cross = a.x * b.z - b.x * a.z;
    cx += (a.x + b.x) * cross;
    cz += (a.z + b.z) * cross;
  }
  const factor = 1 / (6 * signedArea);
  return { x: cx * factor, z: cz * factor };
}

export function pointInPolygon(point: Point2D, polygon: Point2D[]): boolean {
  if (polygon.length < 3) return false;
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const pi = polygon[i];
    const pj = polygon[j];
    const intersects =
      pi.z > point.z !== pj.z > point.z &&
      point.x < ((pj.x - pi.x) * (point.z - pi.z)) / (pj.z - pi.z + 1e-12) + pi.x;
    if (intersects) inside = !inside;
  }
  return inside;
}

export function clampOpeningToWall(
  offset: number,
  width: number,
  length: number,
  minMargin = 0.08,
): number {
  const safeWidth = Math.max(0.2, Math.min(width, Math.max(0.2, length - minMargin * 2)));
  const half = safeWidth * 0.5;
  const minOffset = Math.min(length * 0.5, half + minMargin);
  const maxOffset = Math.max(length * 0.5, length - half - minMargin);
  return Math.max(minOffset, Math.min(maxOffset, offset));
}

/**
 * Splits a wall into exact, non-overlapping solid rectangular boxes:
 * - full-height pillars between openings
 * - headers above openings
 * - spandrels below windows (or elevated openings)
 * Avoids THREE.Path earcut glitches when doors sit flush at y = 0.
 */
export function splitWallSegments(
  length: number,
  height: number,
  openings: Opening[],
): SplitWallResult {
  const pillars: WallRectSegment[] = [];
  const headers: WallRectSegment[] = [];
  const spandrels: WallRectSegment[] = [];
  const resolvedOpenings: ResolvedOpening[] = [];

  if (length <= 0.01 || height <= 0.01) {
    return { pillars, headers, spandrels, resolvedOpenings };
  }

  const edgePad = Math.min(0.05, length * 0.02);

  // Clamp and sort openings left-to-right along wall
  const candidates = openings
    .map((op) => {
      const width = Math.max(0.2, Math.min(op.width, Math.max(0.2, length - edgePad * 2)));
      const clampedOffset = clampOpeningToWall(op.offset, width, length, edgePad);
      const uStart = Math.max(edgePad, clampedOffset - width * 0.5);
      const uEnd = Math.min(length - edgePad, clampedOffset + width * 0.5);
      const yBottom = Math.max(0, Math.min(height - 0.15, op.sillHeight));
      const yTop = Math.max(yBottom + 0.15, Math.min(height - 0.04, yBottom + op.height));
      return {
        ...op,
        width: uEnd - uStart,
        clampedOffset: (uStart + uEnd) * 0.5,
        uStart,
        uEnd,
        yBottom,
        yTop,
      } satisfies ResolvedOpening;
    })
    .filter((op) => op.uEnd - op.uStart > 0.08)
    .sort((a, b) => a.uStart - b.uStart);

  // Prevent overlapping openings from producing inverted pillar spans
  const nonOverlapping: ResolvedOpening[] = [];
  for (const op of candidates) {
    const prev = nonOverlapping[nonOverlapping.length - 1];
    if (!prev || op.uStart >= prev.uEnd + 0.04) {
      nonOverlapping.push(op);
    } else {
      const shiftedStart = prev.uEnd + 0.04;
      const maxEnd = length - edgePad;
      if (maxEnd - shiftedStart >= 0.25) {
        const nextEnd = Math.min(maxEnd, shiftedStart + op.width);
        nonOverlapping.push({
          ...op,
          uStart: shiftedStart,
          uEnd: nextEnd,
          width: nextEnd - shiftedStart,
          clampedOffset: (shiftedStart + nextEnd) * 0.5,
        });
      }
    }
  }

  let cursor = 0;
  for (const op of nonOverlapping) {
    if (op.uStart - cursor > 0.005) {
      pillars.push({ uStart: cursor, uEnd: op.uStart, yBottom: 0, yTop: height });
    }
    if (op.yBottom > 0.005) {
      spandrels.push({ uStart: op.uStart, uEnd: op.uEnd, yBottom: 0, yTop: op.yBottom });
    }
    if (height - op.yTop > 0.005) {
      headers.push({ uStart: op.uStart, uEnd: op.uEnd, yBottom: op.yTop, yTop: height });
    }
    resolvedOpenings.push(op);
    cursor = op.uEnd;
  }

  if (length - cursor > 0.005) {
    pillars.push({ uStart: cursor, uEnd: length, yBottom: 0, yTop: height });
  }

  return { pillars, headers, spandrels, resolvedOpenings };
}

/**
 * Deterministic butt-joint endpoint adjustments so orthogonal wall corners
 * meet cleanly without overlapping coplanar end-caps or Z-fighting.
 * Priority: thicker walls extend outward by half the meeting wall thickness,
 * and for equal thickness, earlier walls (or horizontal walls) extend through.
 */
export function computeWallJoinAdjustments(
  walls: Wall[],
): Record<string, WallJoinAdjustment> {
  const result: Record<string, WallJoinAdjustment> = {};
  for (const w of walls) {
    result[w.id] = { extendStart: 0, extendEnd: 0 };
  }

  const endpointTol = 0.06;

  for (let i = 0; i < walls.length; i++) {
    const a = walls[i];
    const lenA = wallLength(a);
    if (lenA < 0.05) continue;
    const dirAx = (a.end.x - a.start.x) / lenA;
    const dirAz = (a.end.z - a.start.z) / lenA;

    for (const endKey of ['start', 'end'] as const) {
      const pt = a[endKey];
      let maxExtend = 0;
      let maxTrim = 0;

      for (let j = 0; j < walls.length; j++) {
        if (i === j) continue;
        const b = walls[j];
        if (normalizeLevel(a.level) !== normalizeLevel(b.level)) continue;
        const lenB = wallLength(b);
        if (lenB < 0.05) continue;
        const dirBx = (b.end.x - b.start.x) / lenB;
        const dirBz = (b.end.z - b.start.z) / lenB;

        const dot = Math.abs(dirAx * dirBx + dirAz * dirBz);
        // Only adjust near-orthogonal corners and T-junctions
        if (dot > 0.35) continue;

        const nearStartB = distance2D(pt, b.start) <= endpointTol;
        const nearEndB = distance2D(pt, b.end) <= endpointTol;
        const proj = projectPointOnSegment(pt, b.start, b.end);

        if (nearStartB || nearEndB) {
          // L-corner: decide deterministically who extends over the corner
          const aWins =
            a.thickness > b.thickness + 1e-4 ||
            (Math.abs(a.thickness - b.thickness) <= 1e-4 && i < j);
          if (aWins) {
            maxExtend = Math.max(maxExtend, b.thickness * 0.5);
          } else {
            maxTrim = Math.max(maxTrim, b.thickness * 0.5);
          }
        } else if (proj.dist <= endpointTol && proj.along > endpointTol && proj.along < lenB - endpointTol) {
          // T-junction: trim the terminating wall neatly up to the spine wall face
          maxTrim = Math.max(maxTrim, b.thickness * 0.5);
        }
      }

      const delta = maxExtend > 0 && maxTrim === 0 ? maxExtend : -maxTrim;
      // Avoid inverting a very short wall
      if (delta < 0 && Math.abs(delta) > lenA * 0.3) continue;
      if (endKey === 'start') {
        result[a.id].extendStart = delta;
      } else {
        result[a.id].extendEnd = delta;
      }
    }
  }

  return result;
}

/**
 * Simple circle-vs-solid-wall-segment collision resolver for first-person walkthrough.
 * Allows smooth passage through any doorway opening where sillHeight < 0.25m and width >= 0.6m.
 */
export function resolveWalkthroughCollision(
  prevX: number,
  prevZ: number,
  nextX: number,
  nextZ: number,
  radius: number,
  walls: Wall[],
  openings: Opening[],
): Point2D {
  let x = nextX;
  let z = nextZ;

  // Run two passes for clean corner sliding
  for (let pass = 0; pass < 2; pass++) {
    for (const wall of walls) {
      const len = wallLength(wall);
      if (len < 0.05) continue;
      const dx = wall.end.x - wall.start.x;
      const dz = wall.end.z - wall.start.z;
      const ux = dx / len;
      const uz = dz / len;

      const wallOpenings = openings.filter(
        (o) =>
          o.wallId === wall.id &&
          o.type === 'door' &&
          o.sillHeight < 0.25 &&
          o.width >= 0.6 &&
          !(o.doorStyle === 'garage' && !o.doorOpen),
      );
      const { pillars } = splitWallSegments(len, wall.height, wallOpenings);

      for (const seg of pillars) {
        const segStart = {
          x: wall.start.x + ux * seg.uStart,
          z: wall.start.z + uz * seg.uStart,
        };
        const segEnd = {
          x: wall.start.x + ux * seg.uEnd,
          z: wall.start.z + uz * seg.uEnd,
        };
        const proj = projectPointOnSegment({ x, z }, segStart, segEnd);
        const minDist = radius + wall.thickness * 0.5;
        if (proj.dist < minDist) {
          let nx = x - proj.closest.x;
          let nz = z - proj.closest.z;
          const nLen = Math.hypot(nx, nz);
          if (nLen < 1e-5) {
            // Fall back to direction of previous position relative to wall normal
            const prevRelX = prevX - proj.closest.x;
            const prevRelZ = prevZ - proj.closest.z;
            const wallNx = -uz;
            const wallNz = ux;
            const sign = prevRelX * wallNx + prevRelZ * wallNz >= 0 ? 1 : -1;
            nx = wallNx * sign;
            nz = wallNz * sign;
          } else {
            nx /= nLen;
            nz /= nLen;
          }
          const push = minDist - proj.dist;
          x += nx * push;
          z += nz * push;
        }
      }
    }
  }

  return { x, z };
}

/** Converts staircase local (lx, lz) into world (x, z) matching Three.js rotation.y */
export function stairLocalToWorld(
  stair: Pick<Staircase, 'position' | 'rotationY'>,
  lx: number,
  lz: number,
): Point2D {
  const cos = Math.cos(stair.rotationY);
  const sin = Math.sin(stair.rotationY);
  return {
    x: stair.position.x + lx * cos + lz * sin,
    z: stair.position.z - lx * sin + lz * cos,
  };
}

/** Converts world (wx, wz) into staircase local (lx, lz) matching Three.js rotation.y */
export function worldToStairLocal(
  stair: Pick<Staircase, 'position' | 'rotationY'>,
  wx: number,
  wz: number,
): { lx: number; lz: number } {
  const dx = wx - stair.position.x;
  const dz = wz - stair.position.z;
  const cos = Math.cos(stair.rotationY);
  const sin = Math.sin(stair.rotationY);
  return {
    lx: dx * cos - dz * sin,
    lz: dx * sin + dz * cos,
  };
}

/** Returns the 4 world-space corners of a staircase opening footprint */
export function getStairFootprintPolygon(
  stair: Pick<Staircase, 'position' | 'width' | 'length' | 'rotationY'>,
  inset = 0,
): Point2D[] {
  const hw = Math.max(0.1, stair.width * 0.5 - inset);
  const hl = Math.max(0.1, stair.length * 0.5 - inset);
  return [
    stairLocalToWorld(stair, -hw, -hl),
    stairLocalToWorld(stair, hw, -hl),
    stairLocalToWorld(stair, hw, hl),
    stairLocalToWorld(stair, -hw, hl),
  ];
}

function orient2D(a: Point2D, b: Point2D, c: Point2D): number {
  return (b.x - a.x) * (c.z - a.z) - (b.z - a.z) * (c.x - a.x);
}

/** Strict/proper segment intersection test (including touching endpoints) */
export function segmentsIntersect(a1: Point2D, a2: Point2D, b1: Point2D, b2: Point2D): boolean {
  const o1 = orient2D(a1, a2, b1);
  const o2 = orient2D(a1, a2, b2);
  const o3 = orient2D(b1, b2, a1);
  const o4 = orient2D(b1, b2, a2);
  const eps = 1e-7;

  if ((o1 > eps && o2 < -eps || o1 < -eps && o2 > eps) && (o3 > eps && o4 < -eps || o3 < -eps && o4 > eps)) {
    return true;
  }
  if (Math.abs(o1) <= eps && projectPointOnSegment(b1, a1, a2).dist <= eps) return true;
  if (Math.abs(o2) <= eps && projectPointOnSegment(b2, a1, a2).dist <= eps) return true;
  if (Math.abs(o3) <= eps && projectPointOnSegment(a1, b1, b2).dist <= eps) return true;
  if (Math.abs(o4) <= eps && projectPointOnSegment(a2, b1, b2).dist <= eps) return true;
  return false;
}

/** True if inner lies strictly inside outer with at least `margin` edge clearance */
export function polygonStrictlyInside(
  inner: Point2D[],
  outer: Point2D[],
  margin = 0.015,
): boolean {
  if (inner.length < 3 || outer.length < 3) return false;
  for (const p of inner) {
    if (!pointInPolygon(p, outer)) return false;
    for (let j = 0; j < outer.length; j++) {
      if (pointToSegmentDistance(p, outer[j], outer[(j + 1) % outer.length]) < margin) {
        return false;
      }
    }
  }
  for (let i = 0; i < inner.length; i++) {
    const a1 = inner[i];
    const a2 = inner[(i + 1) % inner.length];
    for (let j = 0; j < outer.length; j++) {
      if (segmentsIntersect(a1, a2, outer[j], outer[(j + 1) % outer.length])) {
        return false;
      }
    }
  }
  return true;
}

/** True if two polygons neither overlap nor come closer than `margin` */
export function polygonsDisjoint(a: Point2D[], b: Point2D[], margin = 0.01): boolean {
  if (a.length < 3 || b.length < 3) return true;
  for (const p of a) {
    if (pointInPolygon(p, b)) return false;
    for (let j = 0; j < b.length; j++) {
      if (pointToSegmentDistance(p, b[j], b[(j + 1) % b.length]) < margin) return false;
    }
  }
  for (const p of b) {
    if (pointInPolygon(p, a)) return false;
    for (let i = 0; i < a.length; i++) {
      if (pointToSegmentDistance(p, a[i], a[(i + 1) % a.length]) < margin) return false;
    }
  }
  for (let i = 0; i < a.length; i++) {
    for (let j = 0; j < b.length; j++) {
      if (segmentsIntersect(a[i], a[(i + 1) % a.length], b[j], b[(j + 1) % b.length])) {
        return false;
      }
    }
  }
  return true;
}

/** Offsets a simple polygon inward by `inset` meters; returns original if degenerate */
export function insetPolygon(polygon: Point2D[], inset: number): Point2D[] {
  const n = polygon.length;
  if (n < 3 || inset <= 0) return polygon;
  const origSigned = polygonSignedArea(polygon);
  if (Math.abs(origSigned) < 0.05) return polygon;
  const sign = origSigned >= 0 ? 1 : -1;

  const edges = polygon.map((a, i) => {
    const b = polygon[(i + 1) % n];
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const len = Math.hypot(dx, dz) || 1;
    const ux = dx / len;
    const uz = dz / len;
    const nx = sign * -uz;
    const nz = sign * ux;
    return { p: { x: a.x + nx * inset, z: a.z + nz * inset }, ux, uz, nx, nz };
  });

  const out: Point2D[] = [];
  for (let i = 0; i < n; i++) {
    const prev = edges[(i - 1 + n) % n];
    const curr = edges[i];
    const denom = prev.ux * curr.uz - prev.uz * curr.ux;
    const origCorner = polygon[i];
    if (Math.abs(denom) < 1e-4) {
      const mx = prev.nx + curr.nx;
      const mz = prev.nz + curr.nz;
      const mLen = Math.hypot(mx, mz) || 1;
      out.push({ x: origCorner.x + (mx / mLen) * inset, z: origCorner.z + (mz / mLen) * inset });
      continue;
    }
    const diffX = curr.p.x - prev.p.x;
    const diffZ = curr.p.z - prev.p.z;
    const t = (diffX * curr.uz - diffZ * curr.ux) / denom;
    const ix = prev.p.x + prev.ux * t;
    const iz = prev.p.z + prev.uz * t;
    const miter = Math.hypot(ix - origCorner.x, iz - origCorner.z);
    if (miter > inset * 2.5) {
      const mx = prev.nx + curr.nx;
      const mz = prev.nz + curr.nz;
      const mLen = Math.hypot(mx, mz) || 1;
      out.push({ x: origCorner.x + (mx / mLen) * inset, z: origCorner.z + (mz / mLen) * inset });
    } else {
      out.push({ x: ix, z: iz });
    }
  }

  const nextSigned = polygonSignedArea(out);
  if (Math.abs(nextSigned) < 0.05 || Math.sign(nextSigned) !== Math.sign(origSigned)) {
    return polygon;
  }
  return out;
}

/** Finds a valid hole polygon strictly inside `outer`, trying progressive insets */
export function fitHoleInsidePolygon(
  hole: Point2D[],
  outer: Point2D[],
  margin = 0.02,
): Point2D[] | null {
  if (polygonStrictlyInside(hole, outer, margin)) return hole;
  for (const k of [0.04, 0.08, 0.14, 0.2]) {
    const candidate = insetPolygon(hole, k);
    if (polygonStrictlyInside(candidate, outer, margin)) return candidate;
  }
  return null;
}

/**
 * Resolves walkthrough standing floor Y elevation as the camera crosses stairs.
 * Only latches when within 0.95m vertically to prevent dropping off the main floor edge.
 */
export function resolveWalkthroughFloorY(
  x: number,
  z: number,
  currentFloorY: number,
  stairs: Staircase[],
): { floorY: number; onStairId: string | null } {
  for (const stair of stairs) {
    const { lx, lz } = worldToStairLocal(stair, x, z);
    if (
      Math.abs(lx) <= stair.width * 0.5 + 0.12 &&
      lz >= -stair.length * 0.5 - 0.18 &&
      lz <= stair.length * 0.5 + 0.18
    ) {
      const t = Math.max(0, Math.min(1, (lz + stair.length * 0.5) / Math.max(0.2, stair.length)));
      const stairY = t * BASEMENT_FLOOR_Y;
      if (Math.abs(currentFloorY - stairY) <= 0.95) {
        return { floorY: stairY, onStairId: stair.id };
      }
    }
  }
  return {
    floorY: currentFloorY < BASEMENT_FLOOR_Y * 0.5 ? BASEMENT_FLOOR_Y : 0,
    onStairId: null,
  };
}

export interface RoofFootprintBounds {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  width: number;
  depth: number;
  centerX: number;
  centerZ: number;
  wallTopY: number;
  valid: boolean;
}

/**
 * Computes the exterior axis-aligned footprint bounds and wall-top elevation
 * for the main-floor house structure (ignoring basement walls and outbuildings).
 */
export function computeMainRoofBounds(walls: Wall[], rooms: Room[]): RoofFootprintBounds {
  const mainWalls = walls.filter((w) => normalizeLevel(w.level) === 'main');
  const mainRooms = rooms.filter((r) => normalizeLevel(r.level) === 'main' && r.polygon.length >= 3);

  if (mainWalls.length === 0 && mainRooms.length === 0) {
    return {
      minX: 0,
      maxX: 0,
      minZ: 0,
      maxZ: 0,
      width: 0,
      depth: 0,
      centerX: 0,
      centerZ: 0,
      wallTopY: 2.7432,
      valid: false,
    };
  }

  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;

  for (const w of mainWalls) {
    const pad = Math.max(0, w.thickness * 0.5);
    minX = Math.min(minX, w.start.x - pad, w.end.x - pad);
    maxX = Math.max(maxX, w.start.x + pad, w.end.x + pad);
    minZ = Math.min(minZ, w.start.z - pad, w.end.z - pad);
    maxZ = Math.max(maxZ, w.start.z + pad, w.end.z + pad);
  }

  for (const r of mainRooms) {
    for (const pt of r.polygon) {
      minX = Math.min(minX, pt.x);
      maxX = Math.max(maxX, pt.x);
      minZ = Math.min(minZ, pt.z);
      maxZ = Math.max(maxZ, pt.z);
    }
  }

  const wallTopY =
    mainWalls.length > 0 ? Math.max(...mainWalls.map((w) => w.height)) : 2.7432;
  const width = maxX - minX;
  const depth = maxZ - minZ;

  return {
    minX,
    maxX,
    minZ,
    maxZ,
    width,
    depth,
    centerX: (minX + maxX) * 0.5,
    centerZ: (minZ + maxZ) * 0.5,
    wallTopY,
    valid: width >= 0.5 && depth >= 0.5,
  };
}
