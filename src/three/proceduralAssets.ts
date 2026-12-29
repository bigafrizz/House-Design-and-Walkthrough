import * as THREE from 'three';
import { getAssetMeta } from '../data/catalog';
import type { PlacedItem } from '../types/project';

function stdMat(
  color: string | number,
  roughness = 0.72,
  metalness = 0,
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness });
}

function addBox(
  group: THREE.Group,
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  mat: THREE.Material,
): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  group.add(m);
  return m;
}

export function buildAssetMesh(
  item: PlacedItem,
  kind: 'decor' | 'foliage',
  isSelected = false,
): THREE.Group {
  const group = new THREE.Group();
  const meta = getAssetMeta(item.assetId);
  const accent = item.colorOverride ?? meta?.defaultColor ?? '#7a8896';

  const darkWood = stdMat('#4d392b', 0.62);
  const oakWood = stdMat('#9b7752', 0.58);
  const stoneTop = stdMat('#e4dfd6', 0.42);
  const steelMat = stdMat('#6b7280', 0.35, 0.75);
  const trunkMat = stdMat('#5f4734', 0.9);
  const potMat = stdMat('#9ca3af', 0.85);
  const accentMat = stdMat(accent, 0.78);

  switch (item.assetId) {
    case 'sofa-modern': {
      // Base frame + 4 legs
      addBox(group, 2.24, 0.24, 0.92, 0, 0.22, 0, accentMat);
      for (const lx of [-1.0, 1.0]) {
        for (const lz of [-0.36, 0.36]) {
          addBox(group, 0.06, 0.1, 0.06, lx, 0.05, lz, darkWood);
        }
      }
      // Seat cushions
      for (const sx of [-0.66, 0, 0.66]) {
        addBox(group, 0.64, 0.14, 0.72, sx, 0.41, 0.06, stdMat(accent, 0.86));
      }
      // Backrest & arms
      addBox(group, 2.24, 0.48, 0.2, 0, 0.56, -0.36, accentMat);
      addBox(group, 0.16, 0.34, 0.92, -1.04, 0.48, 0, accentMat);
      addBox(group, 0.16, 0.34, 0.92, 1.04, 0.48, 0, accentMat);
      // Throw pillows
      const pillowMat = stdMat('#e8e2d8', 0.9);
      const p1 = addBox(group, 0.36, 0.32, 0.12, -0.82, 0.62, -0.18, pillowMat);
      p1.rotation.z = 0.14;
      const p2 = addBox(group, 0.36, 0.32, 0.12, 0.82, 0.62, -0.18, pillowMat);
      p2.rotation.z = -0.14;
      break;
    }

    case 'dining-table': {
      // Tabletop
      addBox(group, 1.88, 0.06, 0.96, 0, 0.73, 0, oakWood);
      // Legs
      for (const lx of [-0.82, 0.82]) {
        for (const lz of [-0.38, 0.38]) {
          addBox(group, 0.07, 0.7, 0.07, lx, 0.35, lz, darkWood);
        }
      }
      // 6 simple chairs
      const chairSeatMat = stdMat('#4a545e', 0.78);
      for (const cx of [-0.58, 0, 0.58]) {
        for (const side of [-1, 1] as const) {
          const cz = side * 0.62;
          addBox(group, 0.42, 0.05, 0.42, cx, 0.45, cz, chairSeatMat);
          addBox(group, 0.42, 0.38, 0.05, cx, 0.66, cz + side * 0.18, oakWood);
          addBox(group, 0.36, 0.44, 0.04, cx, 0.22, cz - side * 0.14, darkWood);
          addBox(group, 0.36, 0.44, 0.04, cx, 0.22, cz + side * 0.14, darkWood);
        }
      }
      break;
    }

    case 'coffee-table': {
      addBox(group, 1.24, 0.05, 0.66, 0, 0.39, 0, oakWood);
      addBox(group, 1.08, 0.03, 0.52, 0, 0.16, 0, darkWood);
      for (const lx of [-0.54, 0.54]) {
        for (const lz of [-0.26, 0.26]) {
          addBox(group, 0.05, 0.38, 0.05, lx, 0.19, lz, steelMat);
        }
      }
      break;
    }

    case 'bed-queen': {
      // Platform base
      addBox(group, 1.72, 0.26, 2.16, 0, 0.13, 0, oakWood);
      // Headboard
      addBox(group, 1.84, 1.05, 0.1, 0, 0.525, -1.03, darkWood);
      // Mattress
      addBox(group, 1.56, 0.24, 2.0, 0, 0.38, 0.02, stdMat('#f4f2ee', 0.92));
      // Duvet / comforter
      addBox(group, 1.62, 0.12, 1.48, 0, 0.48, 0.28, accentMat);
      // Pillows
      const pillow = stdMat('#ffffff', 0.9);
      addBox(group, 0.62, 0.14, 0.38, -0.38, 0.56, -0.72, pillow);
      addBox(group, 0.62, 0.14, 0.38, 0.38, 0.56, -0.72, pillow);
      // Nightstands
      for (const sx of [-1.14, 1.14]) {
        addBox(group, 0.44, 0.46, 0.4, sx, 0.23, -0.82, oakWood);
      }
      break;
    }

    case 'kitchen-island': {
      // Cabinetry base
      addBox(group, 2.38, 0.87, 0.78, 0, 0.435, -0.1, accentMat);
      // Stone waterfall countertop overhanging front for seating
      addBox(group, 2.48, 0.055, 1.08, 0, 0.895, 0.02, stoneTop);
      // Recessed sink basin accent
      addBox(group, 0.62, 0.02, 0.42, -0.45, 0.92, -0.06, steelMat);
      // 3 counter stools on +Z side
      for (const sx of [-0.72, 0, 0.72]) {
        const seat = new THREE.Mesh(
          new THREE.CylinderGeometry(0.17, 0.15, 0.05, 14),
          oakWood,
        );
        seat.position.set(sx, 0.62, 0.44);
        seat.castShadow = true;
        group.add(seat);
        const leg = new THREE.Mesh(
          new THREE.CylinderGeometry(0.025, 0.03, 0.6, 8),
          steelMat,
        );
        leg.position.set(sx, 0.3, 0.44);
        group.add(leg);
      }
      break;
    }

    case 'accent-chair': {
      addBox(group, 0.72, 0.16, 0.72, 0, 0.34, 0.02, accentMat);
      addBox(group, 0.72, 0.44, 0.16, 0, 0.58, -0.28, accentMat);
      addBox(group, 0.08, 0.3, 0.68, -0.34, 0.46, 0.0, oakWood);
      addBox(group, 0.08, 0.3, 0.68, 0.34, 0.46, 0.0, oakWood);
      for (const lx of [-0.3, 0.3]) {
        for (const lz of [-0.28, 0.28]) {
          addBox(group, 0.05, 0.28, 0.05, lx, 0.14, lz, darkWood);
        }
      }
      break;
    }

    case 'desk-work': {
      addBox(group, 1.42, 0.05, 0.68, 0, 0.725, 0, accentMat);
      for (const lx of [-0.64, 0.64]) {
        addBox(group, 0.06, 0.7, 0.58, lx, 0.35, 0, steelMat);
      }
      // Subtle monitor silhouette
      addBox(group, 0.58, 0.34, 0.03, 0, 1.02, -0.18, stdMat('#1f2937', 0.4, 0.2));
      addBox(group, 0.14, 0.12, 0.08, 0, 0.81, -0.18, steelMat);
      // Task chair
      addBox(group, 0.48, 0.06, 0.46, 0, 0.46, 0.48, stdMat('#4b5563', 0.8));
      addBox(group, 0.44, 0.38, 0.06, 0, 0.68, 0.68, stdMat('#4b5563', 0.8));
      addBox(group, 0.06, 0.42, 0.06, 0, 0.21, 0.48, steelMat);
      break;
    }

    case 'rug-area': {
      // Positioned proud of y = 0 so it never Z-fights the interior floor slab
      const rugMesh = new THREE.Mesh(
        new THREE.BoxGeometry(2.74, 0.016, 1.98),
        stdMat(accent, 0.96),
      );
      rugMesh.position.set(0, 0.012, 0);
      rugMesh.receiveShadow = true;
      group.add(rugMesh);
      break;
    }

    case 'tree-maple': {
      const trunk = new THREE.Mesh(
        new THREE.CylinderGeometry(0.18, 0.26, 2.2, 10),
        trunkMat,
      );
      trunk.position.set(0, 1.1, 0);
      trunk.castShadow = true;
      group.add(trunk);

      const leafMain = new THREE.Mesh(new THREE.DodecahedronGeometry(1.45, 1), accentMat);
      leafMain.position.set(0, 3.2, 0);
      leafMain.scale.set(1.15, 0.92, 1.1);
      leafMain.castShadow = true;
      leafMain.receiveShadow = true;
      group.add(leafMain);

      const leafAlt = stdMat('#658c4d', 0.86);
      const lobe1 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.95, 1), leafAlt);
      lobe1.position.set(0.85, 2.95, 0.45);
      lobe1.castShadow = true;
      group.add(lobe1);

      const lobe2 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.9, 1), leafAlt);
      lobe2.position.set(-0.82, 3.1, -0.45);
      lobe2.castShadow = true;
      group.add(lobe2);
      break;
    }

    case 'tree-cypress': {
      const trunk = new THREE.Mesh(
        new THREE.CylinderGeometry(0.09, 0.13, 0.9, 8),
        trunkMat,
      );
      trunk.position.set(0, 0.45, 0);
      trunk.castShadow = true;
      group.add(trunk);

      const cone = new THREE.Mesh(new THREE.ConeGeometry(0.58, 4.1, 10), accentMat);
      cone.position.set(0, 2.7, 0);
      cone.castShadow = true;
      cone.receiveShadow = true;
      group.add(cone);
      break;
    }

    case 'shrub-boxwood': {
      const main = new THREE.Mesh(new THREE.DodecahedronGeometry(0.52, 1), accentMat);
      main.position.set(0, 0.42, 0);
      main.scale.set(1.08, 0.82, 1.05);
      main.castShadow = true;
      main.receiveShadow = true;
      group.add(main);
      break;
    }

    case 'planter-olive': {
      const pot = new THREE.Mesh(
        new THREE.CylinderGeometry(0.32, 0.24, 0.56, 12),
        potMat,
      );
      pot.position.set(0, 0.28, 0);
      pot.castShadow = true;
      pot.receiveShadow = true;
      group.add(pot);

      const soil = new THREE.Mesh(
        new THREE.CylinderGeometry(0.28, 0.28, 0.04, 12),
        stdMat('#3f3228', 0.95),
      );
      soil.position.set(0, 0.55, 0);
      group.add(soil);

      const stem = new THREE.Mesh(
        new THREE.CylinderGeometry(0.035, 0.05, 0.92, 8),
        trunkMat,
      );
      stem.position.set(0, 0.98, 0);
      stem.castShadow = true;
      group.add(stem);

      const crown = new THREE.Mesh(new THREE.DodecahedronGeometry(0.46, 1), accentMat);
      crown.position.set(0, 1.56, 0);
      crown.castShadow = true;
      group.add(crown);
      break;
    }

    case 'patio-slab': {
      const slab = new THREE.Mesh(
        new THREE.BoxGeometry(1.8, 0.08, 1.2),
        stdMat(accent, 0.86),
      );
      slab.position.set(0, -0.06, 0);
      slab.receiveShadow = true;
      group.add(slab);
      break;
    }

    default: {
      addBox(group, 1.0, 0.8, 1.0, 0, 0.4, 0, accentMat);
      break;
    }
  }

  // Selection highlight ring on ground
  if (isSelected) {
    const ringRadius = Math.max(meta?.width ?? 1, meta?.depth ?? 1) * 0.56;
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(ringRadius * 0.92, ringRadius, 32),
      new THREE.MeshBasicMaterial({
        color: '#38bdf8',
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.9,
      }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.025;
    group.add(ring);
  }

  group.position.set(item.position.x, item.position.y, item.position.z);
  group.rotation.y = item.rotationY;
  group.scale.setScalar(item.scale);

  // Tag every descendant mesh with selection metadata for raycasting
  group.traverse((obj) => {
    obj.userData = { ...obj.userData, selection: { kind, id: item.id } };
  });

  return group;
}

/**
 * Safely disposes geometries and non-cached materials under a Three.js Object3D
 * to prevent WebGL memory leaks when rebuilding or unmounting scenes.
 */
export function disposeObject3D(root: THREE.Object3D): void {
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh || obj instanceof THREE.Line || obj instanceof THREE.LineSegments) {
      if (obj.geometry) {
        obj.geometry.dispose();
      }
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const mat of mats) {
        if (mat && !mat.userData?.isCachedMaterial) {
          mat.dispose();
        }
      }
    }
  });
}
