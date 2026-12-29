import * as THREE from 'three';
import { resolveMaterial } from '../data/catalog';
import type { ProjectData } from '../types/project';
import { computeMainRoofBounds } from '../utils/geometry';
import { DEFAULT_ROOF_CONFIG } from '../utils/projectIO';
import { applyFloorPlanarUVs, getProceduralMaterial } from './proceduralTextures';

type Vec3 = [number, number, number];
type Tri = [Vec3, Vec3, Vec3];

function pushQuad(tris: Tri[], a: Vec3, b: Vec3, c: Vec3, d: Vec3): void {
  tris.push([a, b, c], [a, c, d]);
}

/**
 * Builds a BufferGeometry from explicit outward-CCW triangles with exact face normals
 * and surface-tangent UVs so shingles run horizontally and metal seams run vertically
 * along every roof slope regardless of orientation or pitch.
 */
function createSlopedMesh(
  tris: Tri[],
  material: THREE.Material,
  tileScale = 1.6,
): THREE.Mesh {
  const positions = new Float32Array(tris.length * 9);
  const normals = new Float32Array(tris.length * 9);
  const uvs = new Float32Array(tris.length * 6);

  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const ab = new THREE.Vector3();
  const ac = new THREE.Vector3();
  const n = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  const uDir = new THREE.Vector3();
  const vDir = new THREE.Vector3();
  const p = new THREE.Vector3();

  for (let i = 0; i < tris.length; i++) {
    const [va, vb, vc] = tris[i];
    a.set(va[0], va[1], va[2]);
    b.set(vb[0], vb[1], vb[2]);
    c.set(vc[0], vc[1], vc[2]);
    ab.subVectors(b, a);
    ac.subVectors(c, a);
    n.crossVectors(ab, ac).normalize();

    if (Math.abs(n.y) > 0.98) {
      uDir.set(1, 0, 0);
      vDir.set(0, 0, 1);
    } else if (Math.abs(n.y) < 0.05) {
      uDir.crossVectors(up, n).normalize();
      vDir.copy(up);
    } else {
      uDir.crossVectors(up, n).normalize();
      vDir.crossVectors(n, uDir).normalize();
    }

    const verts = [va, vb, vc];
    for (let k = 0; k < 3; k++) {
      const pi = i * 9 + k * 3;
      const ui = i * 6 + k * 2;
      const v = verts[k];
      positions[pi] = v[0];
      positions[pi + 1] = v[1];
      positions[pi + 2] = v[2];
      normals[pi] = n.x;
      normals[pi + 1] = n.y;
      normals[pi + 2] = n.z;
      p.set(v[0], v[1], v[2]);
      uvs[ui] = p.dot(uDir) / tileScale;
      uvs[ui + 1] = p.dot(vDir) / tileScale;
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));

  const mesh = new THREE.Mesh(geo, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function addShadowBox(
  parent: THREE.Group,
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  material: THREE.Material,
): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function addBeamBetween(
  parent: THREE.Group,
  p1: THREE.Vector3,
  p2: THREE.Vector3,
  thickness: number,
  height: number,
  material: THREE.Material,
): void {
  const len = p1.distanceTo(p2);
  if (len < 0.05) return;
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(len, height, thickness), material);
  const mid = new THREE.Vector3().addVectors(p1, p2).multiplyScalar(0.5);
  mesh.position.copy(mid);
  const dir = new THREE.Vector3().subVectors(p2, p1).normalize();
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), dir);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
}

function applyWallExtrudeUVs(geo: THREE.BufferGeometry, tileSize = 1.6): void {
  const pos = geo.getAttribute('position');
  const uv = geo.getAttribute('uv');
  if (!pos || !uv) return;
  for (let i = 0; i < pos.count; i++) {
    uv.setXY(i, pos.getZ(i) / tileSize, pos.getY(i) / tileSize);
  }
  uv.needsUpdate = true;
}

function resolvePrimaryExteriorPaintId(project: ProjectData): string {
  const counts = new Map<string, number>();
  for (const w of project.walls) {
    if (w.level === 'basement') continue;
    counts.set(w.exteriorPaintId, (counts.get(w.exteriorPaintId) ?? 0) + 1);
  }
  let bestId = 'paint-swiss-coffee';
  let bestCount = 0;
  for (const [id, count] of counts) {
    if (count > bestCount) {
      bestId = id;
      bestCount = count;
    }
  }
  return bestId;
}

/**
 * Generates a procedural 3D roof group positioned over the main-floor footprint.
 * Roof meshes intentionally omit `userData.selection` so clicking the roof in 3D Orbit
 * clears selection and opens the Plan Summary + Roof controls sidebar card.
 */
export function buildRoofGroup(project: ProjectData): THREE.Group | null {
  const roof = project.roof ?? DEFAULT_ROOF_CONFIG;
  if (roof.style === 'none') return null;

  const bounds = computeMainRoofBounds(project.walls, project.rooms);
  if (!bounds.valid) return null;

  const roofMatDef = resolveMaterial(project, roof.materialId);
  const roofMat = getProceduralMaterial(roofMatDef, false);
  const fasciaMat = getProceduralMaterial(resolveMaterial(project, roof.fasciaColorId), false);
  const wallInfillMat = getProceduralMaterial(
    resolveMaterial(project, resolvePrimaryExteriorPaintId(project)),
    false,
  );
  const tileScale = roofMatDef.textureScale ?? 1.6;

  // Determine effective ridge axis; canonical builder puts ridge along local X.
  const useNorthSouth =
    roof.style === 'flat'
      ? false
      : roof.style === 'hip'
        ? bounds.depth > bounds.width
        : roof.ridgeAxis === 'north-south' ||
          (roof.ridgeAxis === 'auto' && bounds.depth > bounds.width);

  const baseW = useNorthSouth ? bounds.depth : bounds.width;
  const baseD = useNorthSouth ? bounds.width : bounds.depth;
  const ov = Math.max(0, Math.min(1.2, roof.overhang));
  const whx = baseW * 0.5;
  const whz = baseD * 0.5;
  const spanX = baseW + ov * 2;
  const spanZ = baseD + ov * 2;
  const hx = spanX * 0.5;
  const hz = spanZ * 0.5;
  const slope = Math.max(1, Math.min(12, roof.pitch)) / 12;

  const group = new THREE.Group();
  group.position.set(bounds.centerX, bounds.wallTopY, bounds.centerZ);
  if (useNorthSouth) {
    group.rotation.y = Math.PI / 2;
  }

  // Soffit deck sits 6 mm above wallTopY to prevent z-fighting with interior room ceilings.
  const soffitBaseY = 0.006;
  const fasciaH = roof.style === 'flat' ? 0.24 : 0.18;
  const y0 = soffitBaseY + fasciaH;
  addShadowBox(group, spanX, fasciaH, spanZ, 0, soffitBaseY + fasciaH * 0.5, 0, fasciaMat);

  // Outer fascia trim strips extend 2 cm below wallTopY to seal exterior eaves cleanly.
  const fThick = 0.035;
  const fTotalH = fasciaH + 0.026;
  const fCenterY = (y0 - 0.02) * 0.5;
  addShadowBox(group, spanX + fThick * 2, fTotalH, fThick, 0, fCenterY, hz + fThick * 0.5, fasciaMat);
  addShadowBox(group, spanX + fThick * 2, fTotalH, fThick, 0, fCenterY, -hz - fThick * 0.5, fasciaMat);
  addShadowBox(group, fThick, fTotalH, spanZ, hx + fThick * 0.5, fCenterY, 0, fasciaMat);
  addShadowBox(group, fThick, fTotalH, spanZ, -hx - fThick * 0.5, fCenterY, 0, fasciaMat);

  if (roof.style === 'hip') {
    const drip = 0.045;
    const ehx = hx + drip;
    const ehz = hz + drip;
    const rise = Math.max(0.35, ehz * slope);
    const ridgeY = y0 + rise;
    const rh = Math.max(0, ehx - ehz);

    const sw: Vec3 = [-ehx, y0, ehz];
    const se: Vec3 = [ehx, y0, ehz];
    const ne: Vec3 = [ehx, y0, -ehz];
    const nw: Vec3 = [-ehx, y0, -ehz];
    const rw: Vec3 = [-rh, ridgeY, 0];
    const re: Vec3 = [rh, ridgeY, 0];

    const tris: Tri[] = [];
    if (rh <= 1e-4) {
      const apex: Vec3 = [0, ridgeY, 0];
      tris.push([sw, se, apex], [ne, nw, apex], [se, ne, apex], [nw, sw, apex]);
    } else {
      pushQuad(tris, sw, se, re, rw); // South (+Z, +Y)
      pushQuad(tris, ne, nw, rw, re); // North (-Z, +Y)
      tris.push([se, ne, re]); // East hip (+X, +Y)
      tris.push([nw, sw, rw]); // West hip (-X, +Y)
    }

    group.add(createSlopedMesh(tris, roofMat, tileScale));

    // Drip-edge rim around hip base
    const trimH = 0.04;
    addShadowBox(group, ehx * 2 + 0.02, trimH, 0.05, 0, y0 - trimH * 0.35, ehz, roofMat);
    addShadowBox(group, ehx * 2 + 0.02, trimH, 0.05, 0, y0 - trimH * 0.35, -ehz, roofMat);
    addShadowBox(group, 0.05, trimH, ehz * 2 + 0.02, ehx, y0 - trimH * 0.35, 0, roofMat);
    addShadowBox(group, 0.05, trimH, ehz * 2 + 0.02, -ehx, y0 - trimH * 0.35, 0, roofMat);

    // Ridge & hip cap beams for crisp silhouette
    if (rh > 0.05) {
      addShadowBox(group, rh * 2 + 0.14, 0.07, 0.14, 0, ridgeY + 0.015, 0, roofMat);
    }
    const vRw = new THREE.Vector3(rw[0], rw[1] + 0.01, rw[2]);
    const vRe = new THREE.Vector3(re[0], re[1] + 0.01, re[2]);
    addBeamBetween(group, new THREE.Vector3(sw[0], sw[1], sw[2]), vRw, 0.11, 0.06, roofMat);
    addBeamBetween(group, new THREE.Vector3(nw[0], nw[1], nw[2]), vRw, 0.11, 0.06, roofMat);
    addBeamBetween(group, new THREE.Vector3(se[0], se[1], se[2]), vRe, 0.11, 0.06, roofMat);
    addBeamBetween(group, new THREE.Vector3(ne[0], ne[1], ne[2]), vRe, 0.11, 0.06, roofMat);
  } else if (roof.style === 'gable') {
    const drip = 0.05;
    const ehx = hx + drip;
    const ehz = hz + drip;
    const rise = Math.max(0.4, ehz * slope);
    const ridgeY = y0 + rise;
    const thick = 0.12;

    const sw: Vec3 = [-ehx, y0 + thick, ehz];
    const se: Vec3 = [ehx, y0 + thick, ehz];
    const ne: Vec3 = [ehx, y0 + thick, -ehz];
    const nw: Vec3 = [-ehx, y0 + thick, -ehz];
    const rw: Vec3 = [-ehx, ridgeY + thick, 0];
    const re: Vec3 = [ehx, ridgeY + thick, 0];

    const bsw: Vec3 = [-ehx, y0, ehz];
    const bse: Vec3 = [ehx, y0, ehz];
    const bne: Vec3 = [ehx, y0, -ehz];
    const bnw: Vec3 = [-ehx, y0, -ehz];
    const brw: Vec3 = [-ehx, ridgeY, 0];
    const bre: Vec3 = [ehx, ridgeY, 0];

    const topTris: Tri[] = [];
    pushQuad(topTris, sw, se, re, rw); // South top
    pushQuad(topTris, ne, nw, rw, re); // North top
    group.add(createSlopedMesh(topTris, roofMat, tileScale));

    const trimTris: Tri[] = [];
    // Underside overhang slopes
    pushQuad(trimTris, brw, bre, bse, bsw);
    pushQuad(trimTris, bre, brw, bnw, bne);
    // Eave edge caps
    pushQuad(trimTris, bsw, bse, se, sw);
    pushQuad(trimTris, bne, bnw, nw, ne);
    // East & West rake edge caps
    pushQuad(trimTris, bse, bre, re, se);
    pushQuad(trimTris, bne, ne, re, bre);
    pushQuad(trimTris, bsw, sw, rw, brw);
    pushQuad(trimTris, bnw, brw, rw, nw);
    group.add(createSlopedMesh(trimTris, fasciaMat, 1.6));

    // Ridge cap
    addShadowBox(group, ehx * 2 + 0.04, 0.075, 0.16, 0, ridgeY + thick + 0.015, 0, roofMat);

    // Solid exterior-painted gable end infill walls (flush with ±whx)
    const wallAtZ = y0 + (ehz - whz) * slope + 0.02;
    const gableShape = new THREE.Shape([
      new THREE.Vector2(-whz, 0),
      new THREE.Vector2(whz, 0),
      new THREE.Vector2(whz, wallAtZ),
      new THREE.Vector2(0, ridgeY + 0.02),
      new THREE.Vector2(-whz, wallAtZ),
    ]);
    const gableGeo = new THREE.ExtrudeGeometry(gableShape, { depth: 0.18, bevelEnabled: false });
    gableGeo.rotateY(-Math.PI / 2);
    applyWallExtrudeUVs(gableGeo, 1.6);

    const eastGable = new THREE.Mesh(gableGeo, wallInfillMat);
    eastGable.position.set(whx, 0, 0);
    eastGable.castShadow = true;
    eastGable.receiveShadow = true;
    group.add(eastGable);

    const westGable = new THREE.Mesh(gableGeo.clone(), wallInfillMat);
    westGable.position.set(-whx + 0.18, 0, 0);
    westGable.castShadow = true;
    westGable.receiveShadow = true;
    group.add(westGable);
  } else if (roof.style === 'shed') {
    const drip = 0.05;
    const ehx = hx + drip;
    const ehz = hz + drip;
    const rise = Math.max(0.4, ehz * slope);
    const yLow = y0;
    const yHigh = y0 + rise;
    const thick = 0.12;
    const yAt = (z: number) => yLow + ((z + ehz) / (2 * ehz)) * rise;

    const sw: Vec3 = [-ehx, yHigh + thick, ehz];
    const se: Vec3 = [ehx, yHigh + thick, ehz];
    const ne: Vec3 = [ehx, yLow + thick, -ehz];
    const nw: Vec3 = [-ehx, yLow + thick, -ehz];

    const bsw: Vec3 = [-ehx, yHigh, ehz];
    const bse: Vec3 = [ehx, yHigh, ehz];
    const bne: Vec3 = [ehx, yLow, -ehz];
    const bnw: Vec3 = [-ehx, yLow, -ehz];

    const topTris: Tri[] = [];
    pushQuad(topTris, sw, se, ne, nw);
    group.add(createSlopedMesh(topTris, roofMat, tileScale));

    const trimTris: Tri[] = [];
    pushQuad(trimTris, bnw, bne, bse, bsw); // underside
    pushQuad(trimTris, bsw, bse, se, sw); // south high eave
    pushQuad(trimTris, bne, bnw, nw, ne); // north low eave
    pushQuad(trimTris, bse, bne, ne, se); // east rake
    pushQuad(trimTris, bnw, bsw, sw, nw); // west rake
    group.add(createSlopedMesh(trimTris, fasciaMat, 1.6));

    // High-side clerestory wall (+whz)
    const highH = yAt(whz) + 0.02;
    addShadowBox(group, baseW, highH, 0.18, 0, highH * 0.5, whz - 0.09, wallInfillMat);

    // Tapered side trapezoid walls (±whx)
    const lowH = yAt(-whz) + 0.02;
    const trapShape = new THREE.Shape([
      new THREE.Vector2(-whz, 0),
      new THREE.Vector2(whz, 0),
      new THREE.Vector2(whz, highH),
      new THREE.Vector2(-whz, lowH),
    ]);
    const trapGeo = new THREE.ExtrudeGeometry(trapShape, { depth: 0.18, bevelEnabled: false });
    trapGeo.rotateY(-Math.PI / 2);
    applyWallExtrudeUVs(trapGeo, 1.6);

    const eastSide = new THREE.Mesh(trapGeo, wallInfillMat);
    eastSide.position.set(whx, 0, 0);
    eastSide.castShadow = true;
    eastSide.receiveShadow = true;
    group.add(eastSide);

    const westSide = new THREE.Mesh(trapGeo.clone(), wallInfillMat);
    westSide.position.set(-whx + 0.18, 0, 0);
    westSide.castShadow = true;
    westSide.receiveShadow = true;
    group.add(westSide);
  } else if (roof.style === 'flat') {
    const pThick = 0.18;
    const pHeight = 0.16;
    const pCenterY = y0 + pHeight * 0.5;
    addShadowBox(group, spanX, pHeight, pThick, 0, pCenterY, hz - pThick * 0.5, fasciaMat);
    addShadowBox(group, spanX, pHeight, pThick, 0, pCenterY, -hz + pThick * 0.5, fasciaMat);
    addShadowBox(
      group,
      pThick,
      pHeight,
      Math.max(0.1, spanZ - pThick * 2),
      hx - pThick * 0.5,
      pCenterY,
      0,
      fasciaMat,
    );
    addShadowBox(
      group,
      pThick,
      pHeight,
      Math.max(0.1, spanZ - pThick * 2),
      -hx + pThick * 0.5,
      pCenterY,
      0,
      fasciaMat,
    );

    const deckW = Math.max(0.2, spanX - pThick * 2);
    const deckD = Math.max(0.2, spanZ - pThick * 2);
    const deckGeo = new THREE.BoxGeometry(deckW, 0.06, deckD);
    applyFloorPlanarUVs(deckGeo, tileScale);
    const deckMesh = new THREE.Mesh(deckGeo, roofMat);
    deckMesh.position.set(0, y0 + 0.03, 0);
    deckMesh.castShadow = true;
    deckMesh.receiveShadow = true;
    group.add(deckMesh);
  }

  return group;
}
