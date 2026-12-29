import * as THREE from 'three';
import type { Staircase } from '../types/project';
import { BASEMENT_FLOOR_Y } from '../utils/geometry';

const RISER_COUNT = 14;
const TREAD_COUNT = RISER_COUNT - 1; // 13 treads; top floor y=0 acts as step 14 landing

/**
 * Builds a procedural 3D staircase connecting Main Floor (y = 0 at local -Z)
 * down to Basement Floor (y = BASEMENT_FLOOR_Y at local +Z).
 */
export function buildStairGroup(stair: Staircase, isSelected: boolean): THREE.Group {
  const group = new THREE.Group();
  const w = Math.max(0.7, stair.width);
  const L = Math.max(2.0, stair.length);
  const totalDrop = Math.abs(BASEMENT_FLOOR_Y);
  const riserH = totalDrop / RISER_COUNT;
  const treadD = L / TREAD_COUNT;
  const tag = { selection: { kind: 'stair' as const, id: stair.id } };

  const woodColor = stair.colorOverride ?? '#a47e58';
  const treadMat = new THREE.MeshStandardMaterial({
    color: isSelected ? '#93c5fd' : woodColor,
    roughness: 0.56,
    metalness: 0.04,
  });
  const riserMat = new THREE.MeshStandardMaterial({
    color: isSelected ? '#e0f2fe' : '#f1eee8',
    roughness: 0.68,
    metalness: 0.02,
  });
  const stringerMat = new THREE.MeshStandardMaterial({
    color: isSelected ? '#60a5fa' : '#4a3d31',
    roughness: 0.62,
    metalness: 0.08,
  });
  const railMetalMat = new THREE.MeshStandardMaterial({
    color: isSelected ? '#38bdf8' : '#262d36',
    roughness: 0.34,
    metalness: 0.72,
  });
  const handrailWoodMat = new THREE.MeshStandardMaterial({
    color: isSelected ? '#7dd3fc' : '#6f4e34',
    roughness: 0.44,
    metalness: 0.04,
  });

  const addMesh = (
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    x: number,
    y: number,
    z: number,
    cast = true,
  ): THREE.Mesh => {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = cast;
    mesh.receiveShadow = true;
    mesh.userData = tag;
    group.add(mesh);
    return mesh;
  };

  // Treads & closed risers descending from local -L/2 (y = 0) toward +L/2 (y = BASEMENT_FLOOR_Y)
  const treadThick = 0.04;
  const nosing = 0.025;
  for (let i = 0; i < RISER_COUNT; i++) {
    // Riser i drops down from step top level (-i * riserH) to (-(i + 1) * riserH)
    const riserY = -(i + 0.5) * riserH;
    const riserZ = -L * 0.5 + i * treadD;
    if (i < TREAD_COUNT) {
      addMesh(
        new THREE.BoxGeometry(w - 0.04, riserH, 0.028),
        riserMat,
        0,
        riserY,
        riserZ + 0.014,
      );
      // Tread sits at bottom of riser i (level -(i + 1) * riserH)
      const treadTopY = -(i + 1) * riserH;
      addMesh(
        new THREE.BoxGeometry(w - 0.02, treadThick, treadD + nosing),
        treadMat,
        0,
        treadTopY - treadThick * 0.5,
        riserZ + (treadD + nosing) * 0.5,
      );
    } else {
      // Final bottom riser landing down flush to BASEMENT_FLOOR_Y
      addMesh(
        new THREE.BoxGeometry(w - 0.04, riserH, 0.028),
        riserMat,
        0,
        riserY,
        L * 0.5 - 0.014,
      );
    }
  }

  // Twin sloped side stringers running from top (-L/2, -0.09) to bottom (+L/2, -totalDrop + 0.04)
  const slopeLen = Math.hypot(L, totalDrop);
  const slopeAngle = Math.atan2(totalDrop, L);
  for (const sx of [-w * 0.5 + 0.025, w * 0.5 - 0.025]) {
    const stringer = addMesh(
      new THREE.BoxGeometry(0.05, 0.24, slopeLen + 0.08),
      stringerMat,
      sx,
      -totalDrop * 0.5 - 0.08,
      0,
    );
    stringer.rotation.x = slopeAngle;
  }

  // Flight handrails & balusters on left (-X), right (+X), both, or none
  const buildLeft = stair.railings === 'both' || stair.railings === 'left';
  const buildRight = stair.railings === 'both' || stair.railings === 'right';
  const railHeight = 0.92;
  const sideFlags: number[] = [];
  if (buildLeft) sideFlags.push(-1);
  if (buildRight) sideFlags.push(1);

  for (const side of sideFlags) {
    const rx = side * (w * 0.5 - 0.035);
    // Top and bottom newel posts
    addMesh(new THREE.BoxGeometry(0.075, railHeight + 0.08, 0.075), stringerMat, rx, railHeight * 0.5, -L * 0.5 + 0.04);
    addMesh(
      new THREE.BoxGeometry(0.075, railHeight + 0.08, 0.075),
      stringerMat,
      rx,
      BASEMENT_FLOOR_Y + railHeight * 0.5,
      L * 0.5 - 0.04,
    );

    // Sloped handrail bar
    const railBar = addMesh(
      new THREE.BoxGeometry(0.065, 0.048, slopeLen + 0.08),
      handrailWoodMat,
      rx,
      -totalDrop * 0.5 + railHeight,
      0,
    );
    railBar.rotation.x = slopeAngle;

    // Vertical balusters on each tread
    for (let i = 1; i < TREAD_COUNT; i++) {
      const bz = -L * 0.5 + (i + 0.5) * treadD;
      const t = (bz + L * 0.5) / L;
      const stepY = -t * totalDrop;
      const topRailY = stepY + railHeight;
      const balH = topRailY - stepY;
      addMesh(
        new THREE.BoxGeometry(0.024, balH, 0.024),
        railMetalMat,
        rx,
        stepY + balH * 0.5,
        bz,
        false,
      );
    }
  }

  // Main-floor stairwell opening rim trim & protective guardrail (open at top entry -L/2)
  if (stair.topGuardrail) {
    const guardH = 0.94;
    const rimThick = 0.05;
    const slabH = 0.14;
    const rimY = -slabH * 0.5;

    // Rim fascia boards around opening (left, right, back, top threshold edge)
    addMesh(new THREE.BoxGeometry(rimThick, slabH, L + rimThick), riserMat, -w * 0.5 - rimThick * 0.5, rimY, 0, false);
    addMesh(new THREE.BoxGeometry(rimThick, slabH, L + rimThick), riserMat, w * 0.5 + rimThick * 0.5, rimY, 0, false);
    addMesh(new THREE.BoxGeometry(w + rimThick * 2, slabH, rimThick), riserMat, 0, rimY, L * 0.5 + rimThick * 0.5, false);

    // Side guardrails along stairwell perimeter on Main Floor (y = 0 .. guardH)
    for (const side of [-1, 1] as const) {
      const gx = side * (w * 0.5 + 0.025);
      // Corner posts
      addMesh(new THREE.BoxGeometry(0.07, guardH + 0.04, 0.07), stringerMat, gx, guardH * 0.5, -L * 0.5 + 0.03);
      addMesh(new THREE.BoxGeometry(0.07, guardH + 0.04, 0.07), stringerMat, gx, guardH * 0.5, L * 0.5 + 0.025);
      // Top cap rail + bottom shoe rail
      addMesh(new THREE.BoxGeometry(0.068, 0.05, L + 0.09), handrailWoodMat, gx, guardH, 0);
      addMesh(new THREE.BoxGeometry(0.045, 0.035, L + 0.04), stringerMat, gx, 0.04, 0, false);
      // Evenly spaced balusters
      const balCount = Math.max(4, Math.floor(L / 0.24));
      for (let k = 1; k < balCount; k++) {
        const bz = -L * 0.5 + (k / balCount) * L;
        addMesh(new THREE.BoxGeometry(0.022, guardH - 0.06, 0.022), railMetalMat, gx, guardH * 0.5, bz, false);
      }
    }

    // Rear end guardrail (at +L/2, above the deep bottom of stairwell)
    const endGz = L * 0.5 + 0.025;
    addMesh(new THREE.BoxGeometry(w + 0.12, 0.05, 0.068), handrailWoodMat, 0, guardH, endGz);
    addMesh(new THREE.BoxGeometry(w + 0.06, 0.035, 0.045), stringerMat, 0, 0.04, endGz, false);
    const endBals = Math.max(2, Math.floor(w / 0.22));
    for (let k = 1; k < endBals; k++) {
      const bx = -w * 0.5 + (k / endBals) * w;
      addMesh(new THREE.BoxGeometry(0.022, guardH - 0.06, 0.022), railMetalMat, bx, guardH * 0.5, endGz, false);
    }
  }

  // Selection highlight frame at main-floor level
  if (isSelected) {
    const pts = [
      new THREE.Vector3(-w * 0.5 - 0.08, 0.025, -L * 0.5 - 0.08),
      new THREE.Vector3(w * 0.5 + 0.08, 0.025, -L * 0.5 - 0.08),
      new THREE.Vector3(w * 0.5 + 0.08, 0.025, L * 0.5 + 0.08),
      new THREE.Vector3(-w * 0.5 - 0.08, 0.025, L * 0.5 + 0.08),
      new THREE.Vector3(-w * 0.5 - 0.08, 0.025, -L * 0.5 - 0.08),
    ];
    const lineGeo = new THREE.BufferGeometry().setFromPoints(pts);
    const line = new THREE.Line(
      lineGeo,
      new THREE.LineBasicMaterial({ color: '#38bdf8' }),
    );
    line.userData = tag;
    group.add(line);
  }

  group.position.set(stair.position.x, 0, stair.position.z);
  group.rotation.y = stair.rotationY;

  return group;
}
