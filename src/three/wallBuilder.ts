import * as THREE from 'three';
import { resolveMaterial } from '../data/catalog';
import type { Opening, ProjectData, Wall } from '../types/project';
import {
  getLevelElevation,
  splitWallSegments,
  wallAngle,
  wallLength,
  type WallJoinAdjustment,
  type WallRectSegment,
} from '../utils/geometry';
import { getProceduralMaterial } from './proceduralTextures';

const BASEBOARD_HEIGHT = 0.11;
const BASEBOARD_DEPTH = 0.014;
const CASING_WIDTH = 0.075;
const CASING_PROUD = 0.018;

function scaleFaceUVs(geo: THREE.BoxGeometry, width: number, height: number, scale = 1.8): void {
  const uv = geo.getAttribute('uv');
  if (!uv) return;
  const rx = Math.max(0.2, width / scale);
  const ry = Math.max(0.2, height / scale);
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, uv.getX(i) * rx, uv.getY(i) * ry);
  }
  uv.needsUpdate = true;
}

function addWallBox(
  group: THREE.Group,
  seg: WallRectSegment,
  thickness: number,
  materials: THREE.Material[],
  wallId: string,
): void {
  const w = seg.uEnd - seg.uStart;
  const h = seg.yTop - seg.yBottom;
  if (w < 0.005 || h < 0.005) return;

  const geo = new THREE.BoxGeometry(w, h, thickness);
  scaleFaceUVs(geo, w, h, 2.2);
  // BoxGeometry material groups: [+x, -x, +y, -y, +z (interior), -z (exterior)]
  const mesh = new THREE.Mesh(geo, materials);
  mesh.position.set(seg.uStart + w * 0.5, seg.yBottom + h * 0.5, 0);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.userData = { selection: { kind: 'wall', id: wallId } };
  group.add(mesh);
}

/**
 * Builds a complete Three.js Group for one wall with:
 * - Butt-joint corner adjustments (extendStart/extendEnd)
 * - Exact rectangular solid segments (zero earcut glitches at floor level)
 * - Distinct Interior (+Z), Exterior (-Z), and Trim materials
 * - Interior baseboard molding
 * - Parametric door assemblies (slightly ajar leaf + handle + casing)
 * - Parametric window assemblies (translucent glass + sill + mullion + casing)
 */
export function buildWallGroup(
  wall: Wall,
  openings: Opening[],
  project: ProjectData,
  joinAdjust: WallJoinAdjustment | undefined,
  isWallSelected: boolean,
  selectedOpeningId: string | null,
): THREE.Group {
  const group = new THREE.Group();
  const baseLen = wallLength(wall);
  if (baseLen < 0.05) return group;

  const extendStart = joinAdjust?.extendStart ?? 0;
  const extendEnd = joinAdjust?.extendEnd ?? 0;
  const effectiveLen = Math.max(0.08, baseLen + extendStart + extendEnd);

  const dx = wall.end.x - wall.start.x;
  const dz = wall.end.z - wall.start.z;
  const ux = dx / baseLen;
  const uz = dz / baseLen;

  // Shift local origin to adjusted start point
  const originX = wall.start.x - ux * extendStart;
  const originZ = wall.start.z - uz * extendStart;

  group.position.set(originX, getLevelElevation(wall.level), originZ);
  group.rotation.y = wallAngle(wall);

  // Shift openings into adjusted local coordinates
  const shiftedOpenings: Opening[] = openings.map((op) => ({
    ...op,
    offset: op.offset + extendStart,
  }));

  const intMatDef = resolveMaterial(project, wall.interiorPaintId);
  const extMatDef = resolveMaterial(project, wall.exteriorPaintId);
  const trimMatDef = resolveMaterial(project, wall.trimId);

  const interiorMat = getProceduralMaterial(intMatDef, isWallSelected);
  const exteriorMat = getProceduralMaterial(extMatDef, isWallSelected);
  const trimMat = getProceduralMaterial(trimMatDef, isWallSelected);

  // [+x, -x, +y, -y, +z (interior), -z (exterior)]
  const wallMaterials = [exteriorMat, exteriorMat, trimMat, exteriorMat, interiorMat, exteriorMat];

  const { pillars, headers, spandrels, resolvedOpenings } = splitWallSegments(
    effectiveLen,
    wall.height,
    shiftedOpenings,
  );

  for (const seg of pillars) {
    addWallBox(group, seg, wall.thickness, wallMaterials, wall.id);
    // Add proud interior baseboard along floor-touching pillars
    const w = seg.uEnd - seg.uStart;
    if (w > 0.04) {
      const bbGeo = new THREE.BoxGeometry(w, BASEBOARD_HEIGHT, BASEBOARD_DEPTH);
      const bb = new THREE.Mesh(bbGeo, trimMat);
      bb.position.set(
        seg.uStart + w * 0.5,
        BASEBOARD_HEIGHT * 0.5,
        wall.thickness * 0.5 + BASEBOARD_DEPTH * 0.5 - 0.002,
      );
      bb.receiveShadow = true;
      bb.userData = { selection: { kind: 'wall', id: wall.id } };
      group.add(bb);
    }
  }

  for (const seg of headers) {
    addWallBox(group, seg, wall.thickness, wallMaterials, wall.id);
  }

  for (const seg of spandrels) {
    addWallBox(group, seg, wall.thickness, wallMaterials, wall.id);
    // Add baseboard beneath windows too
    const w = seg.uEnd - seg.uStart;
    if (w > 0.04 && seg.yBottom === 0) {
      const bbGeo = new THREE.BoxGeometry(w, BASEBOARD_HEIGHT, BASEBOARD_DEPTH);
      const bb = new THREE.Mesh(bbGeo, trimMat);
      bb.position.set(
        seg.uStart + w * 0.5,
        BASEBOARD_HEIGHT * 0.5,
        wall.thickness * 0.5 + BASEBOARD_DEPTH * 0.5 - 0.002,
      );
      bb.receiveShadow = true;
      bb.userData = { selection: { kind: 'wall', id: wall.id } };
      group.add(bb);
    }
  }

  if (resolvedOpenings.length === 0) {
    return group;
  }

  // Build parametric opening assemblies
  const handleMat = new THREE.MeshStandardMaterial({
    color: '#c9b48a',
    metalness: 0.78,
    roughness: 0.28,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: '#cfe8f5',
    transparent: true,
    opacity: 0.26,
    roughness: 0.08,
    metalness: 0.12,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const frameDarkMat = new THREE.MeshStandardMaterial({
    color: '#343c47',
    roughness: 0.45,
    metalness: 0.25,
  });

  for (const op of resolvedOpenings) {
    const isOpSelected = selectedOpeningId === op.id;
    const opTrimDef = resolveMaterial(project, op.trimId ?? wall.trimId);
    const opTrimMat = getProceduralMaterial(opTrimDef, isOpSelected);
    const opGroup = new THREE.Group();
    const opW = op.uEnd - op.uStart;
    const opH = op.yTop - op.yBottom;
    const centerU = (op.uStart + op.uEnd) * 0.5;
    const casingDepth = wall.thickness + CASING_PROUD * 2;
    const tag = { selection: { kind: 'opening', id: op.id } };

    // Left jamb & casing
    const leftJamb = new THREE.Mesh(
      new THREE.BoxGeometry(CASING_WIDTH, opH + CASING_WIDTH * 0.5, casingDepth),
      opTrimMat,
    );
    leftJamb.position.set(
      op.uStart - CASING_WIDTH * 0.35,
      op.yBottom + opH * 0.5 + CASING_WIDTH * 0.25,
      0,
    );
    leftJamb.castShadow = true;
    leftJamb.receiveShadow = true;
    leftJamb.userData = tag;
    opGroup.add(leftJamb);

    // Right jamb & casing
    const rightJamb = new THREE.Mesh(
      new THREE.BoxGeometry(CASING_WIDTH, opH + CASING_WIDTH * 0.5, casingDepth),
      opTrimMat,
    );
    rightJamb.position.set(
      op.uEnd + CASING_WIDTH * 0.35,
      op.yBottom + opH * 0.5 + CASING_WIDTH * 0.25,
      0,
    );
    rightJamb.castShadow = true;
    rightJamb.receiveShadow = true;
    rightJamb.userData = tag;
    opGroup.add(rightJamb);

    // Head casing
    const headJamb = new THREE.Mesh(
      new THREE.BoxGeometry(opW + CASING_WIDTH * 1.7, CASING_WIDTH, casingDepth),
      opTrimMat,
    );
    headJamb.position.set(centerU, op.yTop + CASING_WIDTH * 0.35, 0);
    headJamb.castShadow = true;
    headJamb.receiveShadow = true;
    headJamb.userData = tag;
    opGroup.add(headJamb);

    if (op.type === 'door') {
      const doorStyle = op.doorStyle ?? 'standard';
      const leafThickness = 0.044;
      const isDouble = opW >= 1.45;
      const hingeAtLeft = op.swing !== 'right';
      const swingDir = op.swingSide === 'out' ? -1 : 1;

      if (doorStyle === 'sliding') {
        // Aluminum/dark top & bottom tracks
        const topTrack = new THREE.Mesh(
          new THREE.BoxGeometry(opW, 0.048, wall.thickness * 0.65),
          frameDarkMat,
        );
        topTrack.position.set(centerU, op.yTop - 0.024, 0);
        topTrack.userData = tag;
        opGroup.add(topTrack);

        const botTrack = new THREE.Mesh(
          new THREE.BoxGeometry(opW, 0.036, wall.thickness * 0.65),
          frameDarkMat,
        );
        botTrack.position.set(centerU, op.yBottom + 0.018, 0);
        botTrack.userData = tag;
        opGroup.add(botTrack);

        // Two overlapping slim-stile glass panels (right panel slid partially open)
        const panelW = opW * 0.52;
        const panelH = opH - 0.08;
        const panelY = op.yBottom + 0.036 + panelH * 0.5;
        const addSlidingPanel = (cx: number, cz: number, withHandle: boolean) => {
          const stileW = 0.055;
          const leftStile = new THREE.Mesh(
            new THREE.BoxGeometry(stileW, panelH, 0.038),
            frameDarkMat,
          );
          leftStile.position.set(cx - panelW * 0.5 + stileW * 0.5, panelY, cz);
          leftStile.castShadow = true;
          leftStile.userData = tag;
          opGroup.add(leftStile);

          const rightStile = new THREE.Mesh(
            new THREE.BoxGeometry(stileW, panelH, 0.038),
            frameDarkMat,
          );
          rightStile.position.set(cx + panelW * 0.5 - stileW * 0.5, panelY, cz);
          rightStile.castShadow = true;
          rightStile.userData = tag;
          opGroup.add(rightStile);

          const topRail = new THREE.Mesh(
            new THREE.BoxGeometry(panelW, 0.06, 0.038),
            frameDarkMat,
          );
          topRail.position.set(cx, panelY + panelH * 0.5 - 0.03, cz);
          topRail.userData = tag;
          opGroup.add(topRail);

          const botRail = new THREE.Mesh(
            new THREE.BoxGeometry(panelW, 0.075, 0.038),
            frameDarkMat,
          );
          botRail.position.set(cx, panelY - panelH * 0.5 + 0.0375, cz);
          botRail.userData = tag;
          opGroup.add(botRail);

          const pane = new THREE.Mesh(
            new THREE.PlaneGeometry(panelW - stileW * 2, panelH - 0.135),
            glassMat,
          );
          pane.position.set(cx, panelY + 0.008, cz);
          pane.userData = tag;
          opGroup.add(pane);

          if (withHandle) {
            const pull = new THREE.Mesh(
              new THREE.BoxGeometry(0.02, 0.24, 0.065),
              handleMat,
            );
            pull.position.set(cx - panelW * 0.5 + 0.075, 1.0, cz + 0.025);
            pull.userData = tag;
            opGroup.add(pull);
          }
        };

        // Fixed panel on left (-Z side), sliding panel offset inward (+Z) and slid slightly left
        addSlidingPanel(op.uStart + panelW * 0.5, -0.026, false);
        const slideOffset = Math.min(opW * 0.18, opW - panelW);
        addSlidingPanel(op.uEnd - panelW * 0.5 - slideOffset, 0.026, true);
      } else if (doorStyle === 'garage') {
        const railMat = new THREE.MeshStandardMaterial({
          color: '#6b7280',
          metalness: 0.72,
          roughness: 0.35,
        });
        const panelMat = new THREE.MeshStandardMaterial({
          color: isOpSelected ? '#e0f2fe' : '#e8e6e1',
          roughness: 0.52,
          metalness: 0.08,
        });
        const trackLen = Math.min(2.2, opH * 0.96);

        if (op.doorOpen) {
          // Retracted overhead sectional door tucked horizontally toward swingDir (+Z = 'in', -Z = 'out')
          const slabZ = swingDir * (wall.thickness * 0.5 + trackLen * 0.5);
          const overheadSlab = new THREE.Mesh(
            new THREE.BoxGeometry(opW - 0.04, 0.06, trackLen),
            panelMat,
          );
          overheadSlab.position.set(centerU, op.yTop - 0.04, slabZ);
          overheadSlab.castShadow = true;
          overheadSlab.receiveShadow = true;
          overheadSlab.userData = tag;
          opGroup.add(overheadSlab);

          for (const rx of [op.uStart + 0.04, op.uEnd - 0.04]) {
            const rail = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, trackLen + 0.08), railMat);
            rail.position.set(rx, op.yTop - 0.06, slabZ);
            rail.userData = tag;
            opGroup.add(rail);
          }
        } else {
          // 4 stacked horizontal sectional panels + top window lites + center handle
          const sectionCount = 4;
          const secH = opH / sectionCount;
          for (let i = 0; i < sectionCount; i++) {
            const sy = op.yBottom + secH * (i + 0.5);
            const panel = new THREE.Mesh(
              new THREE.BoxGeometry(opW - 0.03, secH - 0.018, 0.055),
              panelMat,
            );
            panel.position.set(centerU, sy, 0);
            panel.castShadow = true;
            panel.receiveShadow = true;
            panel.userData = tag;
            opGroup.add(panel);

            // Top section frosted window lites
            if (i === sectionCount - 1) {
              const lites = opW >= 3.6 ? 4 : 2;
              const spacing = (opW - 0.25) / lites;
              const liteW = Math.min(0.62, spacing * 0.72);
              for (let k = 0; k < lites; k++) {
                const lx = op.uStart + 0.125 + spacing * (k + 0.5);
                const lite = new THREE.Mesh(
                  new THREE.BoxGeometry(liteW, secH * 0.42, 0.068),
                  glassMat,
                );
                lite.position.set(lx, sy, 0);
                lite.userData = tag;
                opGroup.add(lite);
                const trim = new THREE.Mesh(
                  new THREE.BoxGeometry(liteW + 0.04, secH * 0.42 + 0.04, 0.062),
                  frameDarkMat,
                );
                trim.position.set(lx, sy, -0.002);
                trim.userData = tag;
                opGroup.add(trim);
              }
            }
          }

          // Exterior lift handle on lower panel (opposite overhead rail side)
          const handle = new THREE.Mesh(
            new THREE.BoxGeometry(0.18, 0.035, 0.035),
            frameDarkMat,
          );
          handle.position.set(centerU, op.yBottom + secH * 0.65, -swingDir * 0.04);
          handle.userData = tag;
          opGroup.add(handle);
        }
      } else if (isDouble) {
        const panelW = opW * 0.5 - 0.015;
        for (const side of [-1, 1] as const) {
          const pivot = new THREE.Group();
          pivot.position.set(
            side === -1 ? op.uStart + 0.01 : op.uEnd - 0.01,
            op.yBottom,
            swingDir * wall.thickness * 0.15,
          );
          pivot.rotation.y = (side === -1 ? -0.32 : 0.32) * swingDir;

          // Glass-paned patio door frame
          const leafMesh = new THREE.Mesh(
            new THREE.BoxGeometry(panelW, opH - 0.02, leafThickness),
            opTrimMat,
          );
          leafMesh.position.set(side === -1 ? panelW * 0.5 : -panelW * 0.5, opH * 0.5, 0);
          leafMesh.castShadow = true;
          leafMesh.receiveShadow = true;
          leafMesh.userData = tag;
          pivot.add(leafMesh);

          const pane = new THREE.Mesh(
            new THREE.BoxGeometry(panelW * 0.72, opH * 0.78, 0.016),
            glassMat,
          );
          pane.position.set(side === -1 ? panelW * 0.5 : -panelW * 0.5, opH * 0.52, 0.018);
          pane.userData = tag;
          pivot.add(pane);

          opGroup.add(pivot);
        }
      } else {
        const pivot = new THREE.Group();
        pivot.position.set(
          hingeAtLeft ? op.uStart + 0.01 : op.uEnd - 0.01,
          op.yBottom,
          swingDir * wall.thickness * 0.18,
        );
        pivot.rotation.y = (hingeAtLeft ? -0.42 : 0.42) * swingDir;

        const leafW = opW - 0.02;
        const leaf = new THREE.Mesh(
          new THREE.BoxGeometry(leafW, opH - 0.02, leafThickness),
          opTrimMat,
        );
        leaf.position.set(hingeAtLeft ? leafW * 0.5 : -leafW * 0.5, (opH - 0.02) * 0.5, 0);
        leaf.castShadow = true;
        leaf.receiveShadow = true;
        leaf.userData = tag;
        pivot.add(leaf);

        // Lever handles (both sides)
        const handleX = hingeAtLeft ? leafW - 0.1 : -(leafW - 0.1);
        for (const hz of [-1, 1] as const) {
          const handle = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.022, 0.045), handleMat);
          handle.position.set(handleX, 0.96, hz * (leafThickness * 0.5 + 0.02));
          handle.userData = tag;
          pivot.add(handle);
        }

        opGroup.add(pivot);
      }
    } else {
      // Window sill ledge protruding slightly inside & outside
      const sill = new THREE.Mesh(
        new THREE.BoxGeometry(opW + CASING_WIDTH * 1.9, 0.045, wall.thickness + 0.09),
        opTrimMat,
      );
      sill.position.set(centerU, op.yBottom - 0.01, 0.012);
      sill.castShadow = true;
      sill.receiveShadow = true;
      sill.userData = tag;
      opGroup.add(sill);

      // Dark slim sash perimeter
      const sashThick = 0.032;
      const topSash = new THREE.Mesh(
        new THREE.BoxGeometry(opW, sashThick, 0.05),
        frameDarkMat,
      );
      topSash.position.set(centerU, op.yTop - sashThick * 0.5, 0);
      topSash.userData = tag;
      opGroup.add(topSash);

      const botSash = new THREE.Mesh(
        new THREE.BoxGeometry(opW, sashThick, 0.05),
        frameDarkMat,
      );
      botSash.position.set(centerU, op.yBottom + sashThick * 0.5, 0);
      botSash.userData = tag;
      opGroup.add(botSash);

      // Center mullion for wider windows
      if (opW >= 1.1) {
        const mullion = new THREE.Mesh(
          new THREE.BoxGeometry(0.032, opH, 0.052),
          frameDarkMat,
        );
        mullion.position.set(centerU, op.yBottom + opH * 0.5, 0);
        mullion.userData = tag;
        opGroup.add(mullion);
      }

      // Translucent glazing pane
      const glass = new THREE.Mesh(
        new THREE.PlaneGeometry(opW - 0.02, opH - 0.02),
        glassMat,
      );
      glass.position.set(centerU, op.yBottom + opH * 0.5, 0);
      glass.userData = tag;
      opGroup.add(glass);
    }

    group.add(opGroup);
  }

  return group;
}
