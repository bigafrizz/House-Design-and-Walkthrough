import * as THREE from 'three';
import { getAssetMeta } from '../data/catalog';
import type { PlacedItem } from '../types/project';
import { getLevelElevation } from '../utils/geometry';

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

    case 'bath-toilet': {
      const porcelain = stdMat(accent, 0.24, 0.02);
      const chrome = stdMat('#c4c9d0', 0.22, 0.88);
      // Rear tank + lid
      addBox(group, 0.4, 0.36, 0.19, 0, 0.58, -0.25, porcelain);
      addBox(group, 0.42, 0.04, 0.21, 0, 0.77, -0.25, porcelain);
      // Flush lever
      addBox(group, 0.06, 0.018, 0.03, -0.15, 0.68, -0.15, chrome);
      // Pedestal base
      addBox(group, 0.26, 0.3, 0.46, 0, 0.15, -0.02, porcelain);
      // Bowl & rim
      const bowl = new THREE.Mesh(
        new THREE.CylinderGeometry(0.19, 0.15, 0.22, 18),
        porcelain,
      );
      bowl.position.set(0, 0.29, 0.12);
      bowl.scale.set(0.95, 1, 1.25);
      bowl.castShadow = true;
      bowl.receiveShadow = true;
      group.add(bowl);
      const seat = new THREE.Mesh(
        new THREE.CylinderGeometry(0.195, 0.195, 0.03, 18),
        stdMat('#ffffff', 0.2),
      );
      seat.position.set(0, 0.415, 0.12);
      seat.scale.set(0.96, 1, 1.26);
      seat.castShadow = true;
      group.add(seat);
      break;
    }

    case 'bath-vanity':
    case 'bath-double-vanity': {
      const isDouble = item.assetId === 'bath-double-vanity';
      const w = isDouble ? 1.68 : 1.12;
      const d = isDouble ? 0.56 : 0.54;
      const chrome = stdMat('#c4c9d0', 0.22, 0.88);
      const porcelain = stdMat('#f4f4f2', 0.22);
      const mirrorMat = new THREE.MeshStandardMaterial({
        color: '#d9e7f0',
        roughness: 0.06,
        metalness: 0.82,
      });

      // Toe kick & cabinet body
      addBox(group, w - 0.06, 0.1, d - 0.08, 0, 0.05, -0.02, darkWood);
      addBox(group, w - 0.02, 0.71, d - 0.03, 0, 0.455, -0.01, accentMat);
      // Countertop slab + small rear backsplash
      addBox(group, w, 0.05, d, 0, 0.835, 0, stoneTop);
      addBox(group, w, 0.08, 0.025, 0, 0.9, -d * 0.5 + 0.015, stoneTop);

      // Door reveal seams & handles
      const seamCount = isDouble ? 4 : 2;
      for (let i = 1; i < seamCount; i++) {
        const sx = -w * 0.5 + (w / seamCount) * i;
        addBox(group, 0.008, 0.66, 0.01, sx, 0.455, d * 0.5 - 0.018, stdMat('#1f2937', 0.6));
      }
      const sinkXs = isDouble ? [-0.42, 0.42] : [0];
      for (const sx of sinkXs) {
        // Recessed basin rim & inner bowl
        addBox(group, 0.46, 0.018, 0.34, sx, 0.862, 0.02, porcelain);
        addBox(group, 0.38, 0.022, 0.26, sx, 0.858, 0.02, stdMat('#d4dadf', 0.3));
        // Chrome gooseneck faucet
        addBox(group, 0.025, 0.16, 0.025, sx, 0.94, -0.16, chrome);
        addBox(group, 0.022, 0.022, 0.14, sx, 1.01, -0.1, chrome);
        // Cabinet pulls
        addBox(group, 0.018, 0.12, 0.025, sx - 0.06, 0.64, d * 0.5 - 0.005, chrome);
        addBox(group, 0.018, 0.12, 0.025, sx + 0.06, 0.64, d * 0.5 - 0.005, chrome);
      }

      // Frameless mirror panel mounted above rear edge
      addBox(group, w - 0.14, 0.8, 0.022, 0, 1.45, -0.25, steelMat);
      addBox(group, w - 0.18, 0.76, 0.024, 0, 1.45, -0.246, mirrorMat);
      break;
    }

    case 'bath-tub': {
      const porcelain = stdMat(accent, 0.2, 0.02);
      const innerBasin = stdMat('#dfe5ea', 0.25);
      const chrome = stdMat('#c4c9d0', 0.22, 0.88);
      // Outer shell built from 4 walls + floor so interior is genuinely recessed
      addBox(group, 1.72, 0.12, 0.8, 0, 0.06, 0, porcelain);
      addBox(group, 1.72, 0.46, 0.08, 0, 0.35, -0.36, porcelain);
      addBox(group, 1.72, 0.46, 0.08, 0, 0.35, 0.36, porcelain);
      addBox(group, 0.11, 0.46, 0.64, -0.805, 0.35, 0, porcelain);
      addBox(group, 0.11, 0.46, 0.64, 0.805, 0.35, 0, porcelain);
      // Inner floor tint
      addBox(group, 1.5, 0.02, 0.64, 0, 0.13, 0, innerBasin);
      // Drain circle
      const drain = new THREE.Mesh(
        new THREE.CylinderGeometry(0.032, 0.032, 0.01, 14),
        chrome,
      );
      drain.position.set(0.54, 0.145, 0);
      group.add(drain);
      // Chrome tub filler spout & mixer on +X end
      addBox(group, 0.03, 0.72, 0.03, 0.92, 0.36, -0.2, chrome);
      addBox(group, 0.18, 0.026, 0.026, 0.82, 0.71, -0.2, chrome);
      addBox(group, 0.04, 0.07, 0.024, 0.92, 0.72, -0.14, chrome);
      break;
    }

    case 'bath-shower': {
      const trayMat = stdMat(accent, 0.48);
      const tileBackMat = stdMat('#d4d9de', 0.62);
      const frameMat = stdMat('#2f3742', 0.4, 0.45);
      const chrome = stdMat('#c4c9d0', 0.22, 0.88);
      const glassMat = new THREE.MeshStandardMaterial({
        color: '#cce6f4',
        transparent: true,
        opacity: 0.24,
        roughness: 0.08,
        metalness: 0.1,
        depthWrite: false,
        side: THREE.DoubleSide,
      });

      // Shower tray + drain
      addBox(group, 1.12, 0.07, 1.12, 0, 0.035, 0, trayMat);
      const drain = new THREE.Mesh(
        new THREE.CylinderGeometry(0.045, 0.045, 0.012, 14),
        chrome,
      );
      drain.position.set(0, 0.072, 0);
      group.add(drain);

      // Rear tiled accent panel (-Z)
      addBox(group, 1.12, 2.15, 0.04, 0, 1.075, -0.54, tileBackMat);

      // Two translucent frameless glass walls (+Z front and -X side)
      addBox(group, 1.1, 2.08, 0.014, 0, 1.11, 0.55, glassMat);
      addBox(group, 0.014, 2.08, 1.08, -0.55, 1.11, 0, glassMat);

      // Slim dark metal corner channels & top rail
      addBox(group, 0.032, 2.09, 0.032, -0.55, 1.11, 0.55, frameMat);
      addBox(group, 0.032, 2.09, 0.032, 0.55, 1.11, 0.55, frameMat);
      addBox(group, 0.032, 2.09, 0.032, -0.55, 1.11, -0.54, frameMat);
      addBox(group, 1.12, 0.028, 0.028, 0, 2.15, 0.55, frameMat);
      addBox(group, 0.028, 0.028, 1.1, -0.55, 2.15, 0, frameMat);
      // Door handle bar
      addBox(group, 0.02, 0.28, 0.055, 0.28, 1.08, 0.56, chrome);

      // Overhead rain showerhead arm & mixer on rear (-Z) side
      addBox(group, 0.03, 0.14, 0.04, 0, 1.15, -0.5, chrome);
      addBox(group, 0.025, 0.025, 0.34, 0, 2.02, -0.36, chrome);
      const rainHead = new THREE.Mesh(
        new THREE.CylinderGeometry(0.11, 0.11, 0.02, 16),
        chrome,
      );
      rainHead.position.set(0, 1.99, -0.2);
      group.add(rainHead);
      break;
    }

    case 'storage-bookshelf': {
      // Side uprights & back panel
      addBox(group, 0.035, 1.98, 0.36, -0.512, 0.99, 0, accentMat);
      addBox(group, 0.035, 1.98, 0.36, 0.512, 0.99, 0, accentMat);
      addBox(group, 1.02, 1.96, 0.02, 0, 0.99, -0.17, darkWood);

      // 5 horizontal shelves + top cap
      const shelfYs = [0.08, 0.48, 0.88, 1.28, 1.68, 1.96];
      for (const sy of shelfYs) {
        addBox(group, 1.06, 0.032, 0.35, 0, sy, 0, accentMat);
      }

      // Accent book clusters & woven storage bins
      const binMat = stdMat('#c8bca8', 0.92);
      addBox(group, 0.38, 0.28, 0.28, -0.24, 0.235, 0.01, binMat);
      addBox(group, 0.38, 0.28, 0.28, 0.24, 0.235, 0.01, binMat);

      const bookColors = ['#48627a', '#9c6644', '#6b8270', '#c7b8a1', '#3b424c'];
      for (let i = 0; i < 5; i++) {
        addBox(group, 0.042, 0.24 + (i % 2) * 0.04, 0.2, -0.38 + i * 0.052, 0.63, -0.02, stdMat(bookColors[i], 0.82));
        addBox(group, 0.045, 0.22 + ((i + 1) % 3) * 0.03, 0.19, 0.12 + i * 0.055, 1.02, -0.02, stdMat(bookColors[(i + 2) % 5], 0.82));
      }
      addBox(group, 0.26, 0.04, 0.19, 0.22, 1.32, 0, stdMat('#dfd8cc', 0.85));
      addBox(group, 0.22, 0.035, 0.16, 0.22, 1.358, 0, stdMat('#4d6272', 0.85));
      break;
    }

    case 'storage-wardrobe': {
      const chrome = stdMat('#b4bbc4', 0.26, 0.82);
      // Recessed toe-kick + main tall cabinet
      addBox(group, 1.32, 0.1, 0.52, 0, 0.05, -0.02, darkWood);
      addBox(group, 1.38, 1.94, 0.58, 0, 1.07, -0.01, accentMat);
      // Subtle crown molding cap
      addBox(group, 1.44, 0.06, 0.62, 0, 2.07, 0.0, oakWood);
      // Door reveal line & twin vertical bar handles
      addBox(group, 0.01, 1.88, 0.015, 0, 1.07, 0.285, stdMat('#2f3742', 0.6));
      addBox(group, 0.02, 0.32, 0.032, -0.065, 1.08, 0.295, chrome);
      addBox(group, 0.02, 0.32, 0.032, 0.065, 1.08, 0.295, chrome);
      break;
    }

    case 'storage-console': {
      const chrome = stdMat('#c4b491', 0.28, 0.78);
      // Sideboard cabinet body + stone/timber top
      addBox(group, 1.56, 0.56, 0.44, 0, 0.48, 0, accentMat);
      addBox(group, 1.58, 0.04, 0.46, 0, 0.78, 0, darkWood);
      // 4 legs
      for (const lx of [-0.68, 0.68]) {
        for (const lz of [-0.16, 0.16]) {
          addBox(group, 0.045, 0.2, 0.045, lx, 0.1, lz, steelMat);
        }
      }
      // 3 cabinet door seams & metallic pulls
      for (const sx of [-0.26, 0.26]) {
        addBox(group, 0.008, 0.52, 0.012, sx, 0.48, 0.222, stdMat('#2d251f', 0.65));
      }
      for (const px of [-0.34, 0, 0.34]) {
        addBox(group, 0.022, 0.1, 0.025, px, 0.56, 0.23, chrome);
      }
      break;
    }

    case 'kitchen-cab-lower':
    case 'kitchen-cab-stack':
    case 'kitchen-cab-sink': {
      const w = 1.22;
      const d = 0.62;
      const chrome = stdMat('#b8bfc8', 0.24, 0.85);
      const isSink = item.assetId === 'kitchen-cab-sink';
      const isStack = item.assetId === 'kitchen-cab-stack';

      // Recessed toe-kick + main lower cabinet carcass
      addBox(group, w - 0.02, 0.1, d - 0.08, 0, 0.05, -0.04, darkWood);
      addBox(group, w, 0.77, d - 0.03, 0, 0.485, -0.015, accentMat);
      // Stone countertop (top sits at y = 0.91)
      addBox(group, w, 0.04, d, 0, 0.89, 0, stoneTop);
      // Short rear backsplash lip (lower/sink units)
      if (!isStack) {
        addBox(group, w, 0.1, 0.025, 0, 0.96, -d * 0.5 + 0.0125, stoneTop);
      }

      // Drawer & double-door seams + pulls
      if (!isSink) {
        addBox(group, w - 0.04, 0.008, 0.012, 0, 0.72, d * 0.5 - 0.022, stdMat('#2f3742', 0.6));
        addBox(group, 0.14, 0.018, 0.026, -0.3, 0.79, d * 0.5 - 0.01, chrome);
        addBox(group, 0.14, 0.018, 0.026, 0.3, 0.79, d * 0.5 - 0.01, chrome);
      }
      addBox(group, 0.008, isSink ? 0.7 : 0.56, 0.012, 0, isSink ? 0.47 : 0.41, d * 0.5 - 0.022, stdMat('#2f3742', 0.6));
      addBox(group, 0.018, 0.14, 0.026, -0.06, 0.56, d * 0.5 - 0.01, chrome);
      addBox(group, 0.018, 0.14, 0.026, 0.06, 0.56, d * 0.5 - 0.01, chrome);

      if (isSink) {
        // Double-bowl recessed stainless sink + chrome gooseneck faucet
        addBox(group, 0.82, 0.016, 0.44, 0, 0.912, 0.02, steelMat);
        addBox(group, 0.36, 0.02, 0.36, -0.195, 0.908, 0.02, stdMat('#4b5563', 0.35, 0.8));
        addBox(group, 0.36, 0.02, 0.36, 0.195, 0.908, 0.02, stdMat('#4b5563', 0.35, 0.8));
        addBox(group, 0.028, 0.28, 0.028, 0, 1.05, -0.22, chrome);
        addBox(group, 0.024, 0.024, 0.18, 0, 1.18, -0.14, chrome);
        addBox(group, 0.022, 0.06, 0.022, 0, 1.15, -0.06, chrome);
        addBox(group, 0.018, 0.08, 0.02, 0.05, 1.0, -0.22, chrome);
      }

      if (isStack) {
        // Rear tile backsplash between counter and upper cabinets (0.91..1.38)
        addBox(group, w, 0.47, 0.024, 0, 1.145, -d * 0.5 + 0.012, stdMat('#dde2e6', 0.55));
        // Shallower upper wall cabinet aligned flush to rear (-Z)
        const ud = 0.36;
        const uz = -d * 0.5 + ud * 0.5;
        addBox(group, w, 0.84, ud, 0, 1.8, uz, accentMat);
        addBox(group, w + 0.03, 0.05, ud + 0.025, 0, 2.245, uz + 0.01, oakWood);
        addBox(group, 0.008, 0.8, 0.012, 0, 1.8, uz + ud * 0.5 + 0.005, stdMat('#2f3742', 0.6));
        addBox(group, 0.018, 0.14, 0.026, -0.06, 1.54, uz + ud * 0.5 + 0.015, chrome);
        addBox(group, 0.018, 0.14, 0.026, 0.06, 1.54, uz + ud * 0.5 + 0.015, chrome);
      }
      break;
    }

    case 'kitchen-cab-upper': {
      const w = 1.22;
      const d = 0.36;
      const chrome = stdMat('#b8bfc8', 0.24, 0.85);
      // Wall-hung cabinet body (y_local = 0..0.84) + crown molding + under-cabinet rail
      addBox(group, w, 0.84, d, 0, 0.42, 0, accentMat);
      addBox(group, w + 0.03, 0.05, d + 0.025, 0, 0.865, 0.01, oakWood);
      addBox(group, w - 0.04, 0.015, 0.02, 0, 0.008, d * 0.5 - 0.04, stdMat('#f6e7c8', 0.4));
      addBox(group, 0.008, 0.8, 0.012, 0, 0.42, d * 0.5 + 0.004, stdMat('#2f3742', 0.6));
      addBox(group, 0.018, 0.14, 0.026, -0.06, 0.16, d * 0.5 + 0.016, chrome);
      addBox(group, 0.018, 0.14, 0.026, 0.06, 0.16, d * 0.5 + 0.016, chrome);
      break;
    }

    case 'kitchen-fridge': {
      const bodyMat = stdMat('#3c434d', 0.6);
      const stainless = stdMat(accent, 0.28, 0.78);
      const chrome = stdMat('#d4dae0', 0.2, 0.9);
      // Main casing
      addBox(group, 0.92, 1.8, 0.68, 0, 0.9, -0.05, bodyMat);
      // French upper doors + bottom freezer drawer
      addBox(group, 0.445, 1.16, 0.08, -0.23, 1.2, 0.33, stainless);
      addBox(group, 0.445, 1.16, 0.08, 0.23, 1.2, 0.33, stainless);
      addBox(group, 0.9, 0.58, 0.08, 0, 0.31, 0.33, stainless);
      // Water / ice dispenser alcove on left door
      addBox(group, 0.18, 0.26, 0.025, -0.24, 1.06, 0.365, stdMat('#1f242c', 0.45));
      // 3 tubular handles
      addBox(group, 0.024, 0.52, 0.04, -0.045, 1.12, 0.395, chrome);
      addBox(group, 0.024, 0.52, 0.04, 0.045, 1.12, 0.395, chrome);
      addBox(group, 0.56, 0.024, 0.04, 0, 0.52, 0.395, chrome);
      break;
    }

    case 'kitchen-range': {
      const stainless = stdMat(accent, 0.3, 0.74);
      const cooktop = stdMat('#1f242c', 0.35, 0.25);
      const grateMat = stdMat('#2c323b', 0.7, 0.4);
      const chrome = stdMat('#d4dae0', 0.2, 0.9);
      // Main chassis (top = 0.91m)
      addBox(group, 0.78, 0.89, 0.66, 0, 0.445, 0, stainless);
      addBox(group, 0.78, 0.025, 0.66, 0, 0.9, 0, cooktop);
      // Rear control console riser
      addBox(group, 0.78, 0.16, 0.08, 0, 0.98, -0.29, stainless);
      addBox(group, 0.24, 0.06, 0.015, 0, 0.99, -0.245, stdMat('#0f172a', 0.3));
      // 4 burner rings
      for (const bx of [-0.19, 0.19]) {
        for (const bz of [-0.12, 0.12]) {
          const burner = new THREE.Mesh(
            new THREE.CylinderGeometry(0.1, 0.1, 0.02, 16),
            grateMat,
          );
          burner.position.set(bx, 0.922, bz);
          group.add(burner);
          const cap = new THREE.Mesh(
            new THREE.CylinderGeometry(0.052, 0.052, 0.026, 12),
            stdMat('#111827', 0.6),
          );
          cap.position.set(bx, 0.925, bz);
          group.add(cap);
        }
      }
      // Front knob panel + 5 knobs
      addBox(group, 0.76, 0.1, 0.03, 0, 0.82, 0.335, stainless);
      for (let i = -2; i <= 2; i++) {
        const knob = new THREE.Mesh(
          new THREE.CylinderGeometry(0.024, 0.024, 0.03, 12),
          chrome,
        );
        knob.rotation.x = Math.PI / 2;
        knob.position.set(i * 0.13, 0.82, 0.358);
        group.add(knob);
      }
      // Oven door + tinted glass window + bar handle + warming drawer
      addBox(group, 0.74, 0.5, 0.03, 0, 0.49, 0.335, stainless);
      addBox(group, 0.54, 0.28, 0.034, 0, 0.47, 0.337, stdMat('#111827', 0.15, 0.4));
      addBox(group, 0.58, 0.022, 0.042, 0, 0.69, 0.372, chrome);
      addBox(group, 0.74, 0.18, 0.03, 0, 0.12, 0.335, stainless);
      addBox(group, 0.32, 0.018, 0.028, 0, 0.17, 0.362, chrome);
      break;
    }

    case 'kitchen-dishwasher': {
      const stainless = stdMat(accent, 0.3, 0.78);
      const chrome = stdMat('#d4dae0', 0.2, 0.9);
      addBox(group, 0.6, 0.1, 0.54, 0, 0.05, -0.04, darkWood);
      addBox(group, 0.62, 0.77, 0.58, 0, 0.485, -0.02, stainless);
      addBox(group, 0.62, 0.09, 0.024, 0, 0.82, 0.275, stdMat('#262d36', 0.42));
      addBox(group, 0.44, 0.022, 0.036, 0, 0.71, 0.295, chrome);
      // Matching stone countertop (top = 0.91m)
      addBox(group, 0.62, 0.04, 0.62, 0, 0.89, 0, stoneTop);
      break;
    }

    case 'kitchen-microwave': {
      const bodyMat = stdMat(accent, 0.38, 0.45);
      const chrome = stdMat('#d4dae0', 0.2, 0.9);
      // Rubber feet + chassis
      for (const fx of [-0.22, 0.22]) {
        for (const fz of [-0.14, 0.14]) {
          addBox(group, 0.04, 0.016, 0.04, fx, 0.008, fz, stdMat('#111827', 0.9));
        }
      }
      addBox(group, 0.54, 0.3, 0.38, 0, 0.166, 0, bodyMat);
      // Dark glass door + handle + keypad + digital clock bar
      addBox(group, 0.36, 0.22, 0.018, -0.06, 0.166, 0.188, stdMat('#111827', 0.16, 0.3));
      addBox(group, 0.018, 0.18, 0.032, 0.095, 0.166, 0.206, chrome);
      addBox(group, 0.1, 0.24, 0.016, 0.195, 0.166, 0.188, stdMat('#1f2937', 0.4));
      addBox(group, 0.072, 0.024, 0.018, 0.195, 0.24, 0.19, stdMat('#38bdf8', 0.25));
      break;
    }

    case 'kitchen-knife-block': {
      const board = addBox(group, 0.24, 0.02, 0.22, -0.03, 0.01, 0, oakWood);
      board.receiveShadow = true;
      // Angled wooden knife block
      const blockPivot = new THREE.Group();
      blockPivot.position.set(0.05, 0.11, -0.01);
      blockPivot.rotation.x = -0.35;
      addBox(blockPivot, 0.11, 0.22, 0.17, 0, 0, 0, accentMat);
      // 5 dark knife handles + metallic bolsters
      const handleMat = stdMat('#1f242c', 0.55);
      const bolsterMat = stdMat('#d4dae0', 0.2, 0.9);
      const offsets: [number, number][] = [
        [-0.028, 0.04],
        [0.028, 0.04],
        [-0.028, 0.0],
        [0.028, 0.0],
        [0, -0.04],
      ];
      for (const [hx, hz] of offsets) {
        addBox(blockPivot, 0.02, 0.022, 0.014, hx, 0.115, hz, bolsterMat);
        addBox(blockPivot, 0.022, 0.095, 0.016, hx, 0.165, hz, handleMat);
      }
      group.add(blockPivot);
      break;
    }

    case 'kitchen-coffee-maker': {
      const bodyMat = stdMat(accent, 0.36, 0.45);
      const chrome = stdMat('#c9d0d8', 0.22, 0.88);
      // Base plate & brewer tower
      addBox(group, 0.26, 0.03, 0.28, 0, 0.015, 0, chrome);
      addBox(group, 0.26, 0.32, 0.13, 0, 0.19, -0.075, bodyMat);
      addBox(group, 0.26, 0.07, 0.24, 0, 0.325, -0.01, chrome);
      // Glass carafe on front warming plate
      const carafe = new THREE.Mesh(
        new THREE.CylinderGeometry(0.068, 0.078, 0.17, 16),
        stdMat('#1f242c', 0.15, 0.25),
      );
      carafe.position.set(0, 0.115, 0.055);
      carafe.castShadow = true;
      group.add(carafe);
      // Carafe handle + brew basket lip
      addBox(group, 0.018, 0.11, 0.042, 0.082, 0.12, 0.055, stdMat('#111827', 0.55));
      addBox(group, 0.12, 0.03, 0.08, 0, 0.265, 0.05, stdMat('#262d36', 0.4));
      break;
    }

    // === Room & Workshop Decor ===
    case 'living-tv-console': {
      addBox(group, 1.8, 0.44, 0.45, 0, 0.34, 0, accentMat);
      for (const lx of [-0.78, 0.78]) {
        for (const lz of [-0.16, 0.16]) {
          addBox(group, 0.05, 0.12, 0.05, lx, 0.06, lz, steelMat);
        }
      }
      // Subtle cabinet door reveals
      for (const sx of [-0.3, 0.3]) {
        addBox(group, 0.008, 0.38, 0.012, sx, 0.34, 0.228, darkWood);
      }
      // Mounted flat-screen TV
      addBox(group, 1.24, 0.7, 0.04, 0, 0.96, -0.06, stdMat('#111827', 0.28, 0.35));
      addBox(group, 0.26, 0.08, 0.04, 0, 0.6, -0.06, steelMat);
      addBox(group, 0.56, 0.025, 0.22, 0, 0.57, -0.04, steelMat);
      break;
    }

    case 'living-fireplace': {
      const stoneMat = stdMat(accent, 0.88);
      const fireboxMat = stdMat('#1c2026', 0.92);
      const emberMat = new THREE.MeshStandardMaterial({
        color: '#f97316',
        emissive: new THREE.Color('#ea580c'),
        emissiveIntensity: 0.75,
        roughness: 0.6,
      });
      // Raised hearth & stone surround
      addBox(group, 1.62, 0.1, 0.6, 0, 0.05, 0.03, stoneMat);
      addBox(group, 1.52, 1.06, 0.5, 0, 0.63, -0.02, stoneMat);
      // Recessed dark firebox + glowing embers
      addBox(group, 0.92, 0.62, 0.18, 0, 0.44, 0.16, fireboxMat);
      addBox(group, 0.56, 0.1, 0.14, 0, 0.16, 0.16, emberMat);
      addBox(group, 0.52, 0.07, 0.07, 0, 0.22, 0.16, darkWood);
      // Timber mantel shelf
      addBox(group, 1.68, 0.08, 0.56, 0, 1.2, 0, oakWood);
      break;
    }

    case 'bed-dresser': {
      const chrome = stdMat('#c4b491', 0.28, 0.78);
      addBox(group, 1.42, 0.72, 0.5, 0, 0.48, 0, accentMat);
      addBox(group, 1.46, 0.04, 0.52, 0, 0.86, 0, darkWood);
      for (const lx of [-0.62, 0.62]) {
        for (const lz of [-0.18, 0.18]) {
          addBox(group, 0.05, 0.12, 0.05, lx, 0.06, lz, darkWood);
        }
      }
      // 6 drawers (2 columns × 3 rows)
      addBox(group, 0.01, 0.66, 0.015, 0, 0.48, 0.252, darkWood);
      for (const ry of [0.28, 0.48, 0.68]) {
        addBox(group, 1.38, 0.008, 0.014, 0, ry - 0.1, 0.252, darkWood);
        addBox(group, 0.12, 0.018, 0.024, -0.35, ry, 0.26, chrome);
        addBox(group, 0.12, 0.018, 0.024, 0.35, ry, 0.26, chrome);
      }
      break;
    }

    case 'shop-workbench': {
      const benchFrame = stdMat('#334155', 0.5, 0.65);
      // Heavy steel legs & lower shelf
      for (const lx of [-0.84, 0.84]) {
        for (const lz of [-0.3, 0.3]) {
          addBox(group, 0.06, 0.84, 0.06, lx, 0.42, lz, benchFrame);
        }
      }
      addBox(group, 1.72, 0.04, 0.62, 0, 0.2, 0, benchFrame);
      // Butcher-block top (y = 0.90) + rear pegboard riser
      addBox(group, 1.84, 0.06, 0.72, 0, 0.87, 0, accentMat);
      addBox(group, 1.82, 0.6, 0.03, 0, 1.22, -0.34, stdMat('#64748b', 0.75));
      addBox(group, 1.84, 0.03, 0.14, 0, 1.52, -0.29, benchFrame);
      // Bench vise
      addBox(group, 0.14, 0.12, 0.18, 0.72, 0.96, 0.26, stdMat('#1d4ed8', 0.45, 0.5));
      break;
    }

    case 'shop-tool-chest': {
      const chrome = stdMat('#cbd5e1', 0.24, 0.86);
      const bodyMat = stdMat(accent, 0.35, 0.42);
      // Caster wheels
      for (const wx of [-0.4, 0.4]) {
        for (const wz of [-0.18, 0.18]) {
          const wheel = new THREE.Mesh(
            new THREE.CylinderGeometry(0.055, 0.055, 0.04, 12),
            stdMat('#111827', 0.9),
          );
          wheel.rotation.z = Math.PI / 2;
          wheel.position.set(wx, 0.055, wz);
          group.add(wheel);
        }
      }
      addBox(group, 0.96, 0.86, 0.52, 0, 0.54, 0, bodyMat);
      addBox(group, 0.98, 0.04, 0.54, 0, 0.99, 0, oakWood);
      // 5 wide drawers + aluminum pulls
      for (let i = 0; i < 5; i++) {
        const dy = 0.24 + i * 0.155;
        addBox(group, 0.86, 0.008, 0.015, 0, dy - 0.07, 0.264, stdMat('#1f242c', 0.6));
        addBox(group, 0.72, 0.022, 0.024, 0, dy + 0.01, 0.272, chrome);
      }
      break;
    }

    case 'shop-rack': {
      const frameMat = stdMat(accent, 0.45, 0.68);
      for (const lx of [-0.73, 0.73]) {
        for (const lz of [-0.25, 0.25]) {
          addBox(group, 0.045, 1.98, 0.045, lx, 0.99, lz, frameMat);
        }
      }
      for (const sy of [0.16, 0.72, 1.28, 1.84]) {
        addBox(group, 1.52, 0.035, 0.56, 0, sy, 0, oakWood);
      }
      // Storage totes
      addBox(group, 0.46, 0.34, 0.42, -0.4, 0.35, 0, stdMat('#1e293b', 0.6));
      addBox(group, 0.46, 0.34, 0.42, 0.35, 0.35, 0, stdMat('#ca8a04', 0.6));
      addBox(group, 0.44, 0.3, 0.38, -0.1, 0.89, 0, stdMat('#475569', 0.65));
      break;
    }

    case 'shop-table-saw': {
      const castIron = stdMat('#334155', 0.36, 0.72);
      addBox(group, 0.66, 0.84, 0.66, -0.08, 0.42, 0, stdMat(accent, 0.48, 0.55));
      addBox(group, 1.12, 0.05, 0.86, 0, 0.865, 0, castIron);
      // Rip fence & blade slot
      addBox(group, 0.045, 0.09, 0.86, 0.2, 0.93, 0, stdMat('#e2e8f0', 0.3, 0.75));
      addBox(group, 0.015, 0.08, 0.22, -0.08, 0.92, 0, stdMat('#cbd5e1', 0.2, 0.9));
      break;
    }

    case 'garage-car': {
      const bodyMat = stdMat(accent, 0.32, 0.48);
      const glassMat = stdMat('#1e293b', 0.14, 0.55);
      const tireMat = stdMat('#111827', 0.92);
      const rimMat = stdMat('#cbd5e1', 0.25, 0.82);
      // Lower chassis
      addBox(group, 4.65, 0.62, 1.88, 0, 0.56, 0, bodyMat);
      // Upper cabin greenhouse
      addBox(group, 2.55, 0.56, 1.64, -0.15, 1.15, 0, bodyMat);
      addBox(group, 2.48, 0.42, 1.68, -0.15, 1.13, 0, glassMat);
      // Headlights & taillights
      addBox(group, 0.08, 0.14, 0.42, 2.31, 0.64, -0.62, stdMat('#fef08a', 0.2));
      addBox(group, 0.08, 0.14, 0.42, 2.31, 0.64, 0.62, stdMat('#fef08a', 0.2));
      addBox(group, 0.08, 0.14, 0.42, -2.31, 0.66, -0.62, stdMat('#dc2626', 0.25));
      addBox(group, 0.08, 0.14, 0.42, -2.31, 0.66, 0.62, stdMat('#dc2626', 0.25));
      // 4 wheels
      for (const wx of [-1.42, 1.42]) {
        for (const wz of [-0.9, 0.9]) {
          const tire = new THREE.Mesh(
            new THREE.CylinderGeometry(0.36, 0.36, 0.24, 16),
            tireMat,
          );
          tire.rotation.x = Math.PI / 2;
          tire.position.set(wx, 0.36, wz);
          tire.castShadow = true;
          group.add(tire);
          const rim = new THREE.Mesh(
            new THREE.CylinderGeometry(0.2, 0.2, 0.26, 12),
            rimMat,
          );
          rim.rotation.x = Math.PI / 2;
          rim.position.set(wx, 0.36, wz);
          group.add(rim);
        }
      }
      break;
    }

    case 'garden-potting-bench': {
      for (const lx of [-0.62, 0.62]) {
        for (const lz of [-0.26, 0.26]) {
          addBox(group, 0.055, 0.84, 0.055, lx, 0.42, lz, accentMat);
        }
      }
      addBox(group, 1.28, 0.035, 0.56, 0, 0.22, 0, accentMat);
      addBox(group, 1.35, 0.045, 0.62, 0, 0.858, 0, accentMat);
      addBox(group, 1.35, 0.5, 0.03, 0, 1.12, -0.295, accentMat);
      addBox(group, 1.35, 0.03, 0.16, 0, 1.37, -0.23, accentMat);
      // Terracotta pots
      for (const px of [-0.36, -0.14]) {
        const pot = new THREE.Mesh(
          new THREE.CylinderGeometry(0.08, 0.055, 0.14, 10),
          stdMat('#b45309', 0.82),
        );
        pot.position.set(px, 0.95, 0.06);
        group.add(pot);
      }
      break;
    }

    // === Outdoor Structures ===
    case 'out-garage': {
      const siding = stdMat(accent, 0.78);
      const roofMat = stdMat('#424a54', 0.85);
      const bayDoor = stdMat('#f1f0ec', 0.48);
      const trim = stdMat('#f8fafc', 0.42);
      // Concrete slab
      addBox(group, 7.6, 0.14, 7.0, 0, -0.02, 0, stdMat('#aeb4ba', 0.88));
      // Walls shell
      addBox(group, 7.3, 2.7, 6.7, 0, 1.4, 0, siding);
      // Two front garage bay doors (+Z face)
      for (const bx of [-1.85, 1.85]) {
        addBox(group, 2.74, 2.15, 0.08, bx, 1.13, 3.36, bayDoor);
        for (const gy of [0.58, 1.12, 1.66]) {
          addBox(group, 2.7, 0.03, 0.1, bx, gy, 3.37, stdMat('#cbd5e1', 0.55));
        }
        // Top lite windows
        for (const wx of [-0.95, -0.32, 0.32, 0.95]) {
          addBox(group, 0.46, 0.26, 0.11, bx + wx, 1.92, 3.37, stdMat('#93c5fd', 0.18, 0.2));
        }
      }
      // Corner trim boards
      for (const cx of [-3.65, 3.65]) {
        for (const cz of [-3.35, 3.35]) {
          addBox(group, 0.14, 2.72, 0.14, cx, 1.41, cz, trim);
        }
      }
      // Pitched gable roof
      const gable = new THREE.ConeGeometry(5.55, 1.35, 4);
      gable.rotateY(Math.PI / 4);
      const roof = new THREE.Mesh(gable, roofMat);
      roof.scale.set(1.06, 1, 0.98);
      roof.position.set(0, 3.42, 0);
      roof.castShadow = true;
      roof.receiveShadow = true;
      group.add(roof);
      break;
    }

    case 'out-shed': {
      const siding = stdMat(accent, 0.82);
      const roofMat = stdMat('#3c434a', 0.88);
      const trim = stdMat('#f1efe9', 0.55);
      addBox(group, 3.86, 0.1, 3.25, 0, 0.0, 0, oakWood);
      addBox(group, 3.66, 2.32, 3.05, 0, 1.21, 0, siding);
      // Double barn doors (+Z face)
      addBox(group, 1.42, 1.92, 0.06, 0, 1.01, 1.54, trim);
      addBox(group, 0.02, 1.88, 0.08, 0, 1.01, 1.55, stdMat('#334155', 0.6));
      // Side window
      addBox(group, 0.08, 0.68, 0.72, 1.84, 1.42, 0, stdMat('#bae6fd', 0.18, 0.15));
      // Pitched roof slopes
      for (const side of [-1, 1] as const) {
        const slope = addBox(group, 4.02, 0.1, 1.95, 0, 2.68, side * 0.82, roofMat);
        slope.rotation.x = side * 0.38;
      }
      break;
    }

    case 'out-greenhouse': {
      const frameMat = stdMat('#334155', 0.42, 0.65);
      const glassMat = new THREE.MeshStandardMaterial({
        color: accent,
        transparent: true,
        opacity: 0.28,
        roughness: 0.08,
        metalness: 0.12,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      // Gravel/brick curb base
      addBox(group, 4.2, 0.12, 3.0, 0, 0.06, 0, stdMat('#b4b0a6', 0.9));
      // Translucent glass shell + pitched roof
      addBox(group, 4.1, 2.02, 2.9, 0, 1.12, 0, glassMat);
      for (const side of [-1, 1] as const) {
        const roofPane = addBox(group, 4.16, 0.04, 1.66, 0, 2.42, side * 0.74, glassMat);
        roofPane.rotation.x = side * 0.39;
      }
      // Metal frame posts & ridge beam
      for (const fx of [-2.05, -0.68, 0.68, 2.05]) {
        for (const fz of [-1.45, 1.45]) {
          addBox(group, 0.06, 2.08, 0.06, fx, 1.12, fz, frameMat);
        }
      }
      addBox(group, 4.2, 0.07, 0.07, 0, 2.74, 0, frameMat);
      // Interior planting benches visible through glass
      for (const bz of [-1.02, 1.02]) {
        addBox(group, 3.5, 0.05, 0.68, 0, 0.82, bz, oakWood);
        addBox(group, 3.3, 0.16, 0.56, 0, 0.92, bz, stdMat('#588246', 0.88));
      }
      break;
    }

    case 'out-pergola': {
      const cedar = stdMat(accent, 0.74);
      // 4 sturdy posts
      for (const px of [-1.95, 1.95]) {
        for (const pz of [-1.65, 1.65]) {
          addBox(group, 0.18, 2.55, 0.18, px, 1.275, pz, cedar);
          addBox(group, 0.26, 0.16, 0.26, px, 0.08, pz, stdMat('#94918a', 0.9));
        }
      }
      // Main perimeter carrier beams
      addBox(group, 4.35, 0.22, 0.14, 0, 2.56, -1.65, cedar);
      addBox(group, 4.35, 0.22, 0.14, 0, 2.56, 1.65, cedar);
      // Overhead slatted shade rafters
      for (let i = -4; i <= 4; i++) {
        addBox(group, 0.1, 0.16, 3.85, i * 0.46, 2.74, 0, cedar);
      }
      // Fine cross purlins
      for (const pz of [-1.2, -0.4, 0.4, 1.2]) {
        addBox(group, 4.2, 0.05, 0.05, 0, 2.84, pz, cedar);
      }
      break;
    }

    case 'out-porch': {
      const cedar = stdMat(accent, 0.72);
      const roofMat = stdMat('#3c444d', 0.85);
      // Raised timber deck platform
      addBox(group, 4.8, 0.16, 3.6, 0, 0.04, 0, oakWood);
      // 4 columns
      for (const px of [-2.18, 2.18]) {
        for (const pz of [-1.58, 1.58]) {
          addBox(group, 0.2, 2.48, 0.2, px, 1.36, pz, stdMat('#f1efe9', 0.55));
          addBox(group, 0.28, 0.18, 0.28, px, 0.2, pz, stdMat('#7a766e', 0.85));
        }
      }
      // Header beams
      addBox(group, 4.75, 0.2, 3.55, 0, 2.6, 0, cedar);
      // Hipped/gable pavilion roof
      const cap = new THREE.ConeGeometry(3.65, 0.95, 4);
      cap.rotateY(Math.PI / 4);
      const roof = new THREE.Mesh(cap, roofMat);
      roof.scale.set(1.06, 1, 0.82);
      roof.position.set(0, 3.16, 0);
      roof.castShadow = true;
      roof.receiveShadow = true;
      group.add(roof);
      break;
    }

    // === Grills & Outdoor Patio ===
    case 'outdoor-gas-grill': {
      const stainless = stdMat(accent, 0.28, 0.8);
      const darkMat = stdMat('#1f242c', 0.55, 0.35);
      const chrome = stdMat('#e2e8f0', 0.2, 0.9);
      addBox(group, 0.92, 0.78, 0.56, 0, 0.44, 0, darkMat);
      addBox(group, 0.9, 0.74, 0.04, 0, 0.44, 0.29, stainless);
      // Side prep shelves
      addBox(group, 0.3, 0.04, 0.52, -0.61, 0.84, 0, stainless);
      addBox(group, 0.3, 0.04, 0.52, 0.61, 0.84, 0, stainless);
      // Firebox + domed stainless lid + handle + thermometer
      addBox(group, 0.92, 0.12, 0.56, 0, 0.89, 0, darkMat);
      const hood = new THREE.Mesh(
        new THREE.CylinderGeometry(0.26, 0.26, 0.9, 14, 1, false, 0, Math.PI),
        stainless,
      );
      hood.rotation.z = Math.PI / 2;
      hood.rotation.y = Math.PI / 2;
      hood.position.set(0, 0.95, 0);
      hood.castShadow = true;
      group.add(hood);
      addBox(group, 0.58, 0.025, 0.04, 0, 1.06, 0.28, chrome);
      // Knobs
      for (const kx of [-0.3, -0.1, 0.1, 0.3]) {
        addBox(group, 0.04, 0.04, 0.035, kx, 0.87, 0.3, chrome);
      }
      break;
    }

    case 'outdoor-offset-smoker': {
      const ironMat = stdMat(accent, 0.62, 0.55);
      const chrome = stdMat('#cbd5e1', 0.25, 0.85);
      // Frame legs + lower wood shelf
      for (const lx of [-0.46, 0.32]) {
        for (const lz of [-0.24, 0.24]) {
          addBox(group, 0.05, 0.72, 0.05, lx, 0.36, lz, ironMat);
        }
      }
      addBox(group, 0.86, 0.03, 0.44, -0.07, 0.22, 0, ironMat);
      // Wheels on left end
      for (const wz of [-0.27, 0.27]) {
        const w = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.04, 14), ironMat);
        w.rotation.x = Math.PI / 2;
        w.position.set(-0.46, 0.16, wz);
        group.add(w);
      }
      // Main horizontal barrel cook chamber
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.96, 16), ironMat);
      barrel.rotation.z = Math.PI / 2;
      barrel.position.set(-0.1, 0.9, 0);
      barrel.castShadow = true;
      group.add(barrel);
      // Offset side firebox (right end)
      const firebox = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.44, 14), ironMat);
      firebox.rotation.z = Math.PI / 2;
      firebox.position.set(0.56, 0.74, 0);
      firebox.castShadow = true;
      group.add(firebox);
      // Tall smokestack chimney (left end)
      const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.62, 10), ironMat);
      stack.position.set(-0.48, 1.24, 0);
      stack.castShadow = true;
      group.add(stack);
      // Front prep shelf & handle
      addBox(group, 0.76, 0.03, 0.18, -0.1, 0.76, 0.3, oakWood);
      addBox(group, 0.34, 0.022, 0.03, -0.1, 1.0, 0.26, chrome);
      break;
    }

    case 'outdoor-kamado': {
      const ceramic = stdMat(accent, 0.24, 0.08);
      const chrome = stdMat('#cbd5e1', 0.24, 0.86);
      // Cedar rolling table nest
      for (const lx of [-0.5, 0.5]) {
        for (const lz of [-0.3, 0.3]) {
          addBox(group, 0.055, 0.78, 0.055, lx, 0.39, lz, oakWood);
        }
      }
      addBox(group, 1.08, 0.04, 0.68, 0, 0.2, 0, oakWood);
      addBox(group, 0.3, 0.04, 0.68, -0.39, 0.8, 0, oakWood);
      addBox(group, 0.3, 0.04, 0.68, 0.39, 0.8, 0, oakWood);
      // Ceramic egg dome
      const egg = new THREE.Mesh(new THREE.SphereGeometry(0.28, 16, 14), ceramic);
      egg.scale.set(1, 1.26, 1);
      egg.position.set(0, 0.8, 0);
      egg.castShadow = true;
      group.add(egg);
      // Top daisy-wheel vent + handle
      const vent = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.075, 0.05, 10), stdMat('#1f242c', 0.6));
      vent.position.set(0, 1.15, 0);
      group.add(vent);
      addBox(group, 0.18, 0.026, 0.04, 0, 0.88, 0.29, chrome);
      break;
    }

    case 'outdoor-picnic-table': {
      addBox(group, 1.95, 0.055, 0.78, 0, 0.73, 0, accentMat);
      addBox(group, 1.95, 0.05, 0.28, 0, 0.44, -0.62, accentMat);
      addBox(group, 1.95, 0.05, 0.28, 0, 0.44, 0.62, accentMat);
      // A-frame crossbars
      for (const lx of [-0.72, 0.72]) {
        addBox(group, 0.08, 0.08, 1.38, lx, 0.38, 0, darkWood);
        const legL = addBox(group, 0.08, 0.78, 0.08, lx, 0.36, -0.26, darkWood);
        legL.rotation.x = 0.32;
        const legR = addBox(group, 0.08, 0.78, 0.08, lx, 0.36, 0.26, darkWood);
        legR.rotation.x = -0.32;
      }
      break;
    }

    case 'outdoor-firepit': {
      const stoneRing = stdMat(accent, 0.9);
      const pit = new THREE.Mesh(
        new THREE.CylinderGeometry(0.72, 0.75, 0.44, 16),
        stoneRing,
      );
      pit.position.set(0, 0.22, 0);
      pit.castShadow = true;
      pit.receiveShadow = true;
      group.add(pit);
      const emberCore = new THREE.Mesh(
        new THREE.CylinderGeometry(0.46, 0.46, 0.46, 14),
        new THREE.MeshStandardMaterial({
          color: '#f97316',
          emissive: new THREE.Color('#c2410c'),
          emissiveIntensity: 0.7,
          roughness: 0.75,
        }),
      );
      emberCore.position.set(0, 0.22, 0);
      group.add(emberCore);
      // Crossed firewood logs
      const l1 = addBox(group, 0.5, 0.08, 0.08, 0, 0.48, 0, darkWood);
      l1.rotation.y = 0.5;
      const l2 = addBox(group, 0.5, 0.08, 0.08, 0, 0.48, 0, darkWood);
      l2.rotation.y = -0.7;
      break;
    }

    // === Water & Gardens ===
    case 'water-pond': {
      const waterMat = new THREE.MeshStandardMaterial({
        color: accent,
        roughness: 0.14,
        metalness: 0.15,
      });
      const rockMat = stdMat('#878a8c', 0.92);
      const water = new THREE.Mesh(
        new THREE.CylinderGeometry(1.9, 1.9, 0.08, 22),
        waterMat,
      );
      water.scale.set(1.12, 1, 0.82);
      water.position.set(0, -0.04, 0);
      water.receiveShadow = true;
      group.add(water);

      // Ring of organic river boulders around perimeter
      const rockCount = 14;
      for (let i = 0; i < rockCount; i++) {
        const angle = (i / rockCount) * Math.PI * 2;
        const rx = Math.cos(angle) * 2.08;
        const rz = Math.sin(angle) * 1.5;
        const rad = 0.2 + (i % 3) * 0.08;
        const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(rad, 0), rockMat);
        rock.position.set(rx, rad * 0.45, rz);
        rock.scale.set(1.25, 0.72, 1.0);
        rock.castShadow = true;
        rock.receiveShadow = true;
        group.add(rock);
      }
      // Reed accent tufts
      for (const [tx, tz] of [[-1.55, 0.95], [1.65, -0.75]]) {
        const tuft = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.62, 6), stdMat('#55753d', 0.88));
        tuft.position.set(tx, 0.3, tz);
        group.add(tuft);
      }
      break;
    }

    case 'water-stream': {
      const waterMat = new THREE.MeshStandardMaterial({
        color: accent,
        roughness: 0.14,
        metalness: 0.15,
      });
      const rockMat = stdMat('#8d9092', 0.92);
      // Curved channel made of 3 overlapping organic discs
      for (let i = -2; i <= 2; i++) {
        const sx = i * 0.88;
        const sz = Math.sin(i * 0.9) * 0.24;
        const seg = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.68, 0.07, 14), waterMat);
        seg.scale.set(1.2, 1, 0.85);
        seg.position.set(sx, -0.04, sz);
        seg.receiveShadow = true;
        group.add(seg);

        // Bank rocks on both sides
        for (const side of [-1, 1] as const) {
          const rock = new THREE.Mesh(
            new THREE.DodecahedronGeometry(0.18 + ((i + 3) % 2) * 0.07, 0),
            rockMat,
          );
          rock.position.set(sx + side * 0.15, 0.06, sz + side * 0.62);
          rock.scale.set(1.2, 0.65, 0.95);
          rock.castShadow = true;
          group.add(rock);
        }
      }
      break;
    }

    case 'rock-boulders': {
      const rockMat = stdMat(accent, 0.9);
      const specs: [number, number, number, number, number][] = [
        [-0.35, 0.32, -0.1, 0.56, 0.82],
        [0.42, 0.26, 0.22, 0.44, 0.72],
        [0.12, 0.18, -0.42, 0.32, 0.65],
      ];
      for (const [rx, ry, rz, rad, sy] of specs) {
        const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(rad, 1), rockMat);
        rock.position.set(rx, ry, rz);
        rock.scale.set(1.22, sy, 1.0);
        rock.castShadow = true;
        rock.receiveShadow = true;
        group.add(rock);
      }
      break;
    }

    case 'garden-raised-bed': {
      const cedar = stdMat(accent, 0.84);
      const soil = stdMat('#473526', 0.96);
      const leaf = stdMat('#588246', 0.86);
      // 4 timber walls + soil fill
      addBox(group, 2.4, 0.42, 0.08, 0, 0.21, -0.56, cedar);
      addBox(group, 2.4, 0.42, 0.08, 0, 0.21, 0.56, cedar);
      addBox(group, 0.08, 0.42, 1.04, -1.16, 0.21, 0, cedar);
      addBox(group, 0.08, 0.42, 1.04, 1.16, 0.21, 0, cedar);
      addBox(group, 2.24, 0.34, 1.04, 0, 0.17, 0, soil);
      // 2 neat rows of veggie tufts
      for (const rz of [-0.24, 0.24]) {
        for (let i = -3; i <= 3; i++) {
          const plant = new THREE.Mesh(new THREE.DodecahedronGeometry(0.12, 0), leaf);
          plant.position.set(i * 0.28, 0.42, rz);
          plant.castShadow = true;
          group.add(plant);
        }
      }
      break;
    }

    case 'garden-flower-bed': {
      const mulch = stdMat('#574232', 0.95);
      addBox(group, 2.6, 0.06, 1.6, 0, 0.03, 0, mulch);
      const bloomColors = ['#e11d48', '#f59e0b', '#ec4899', '#eab308', '#a7f3d0'];
      for (let i = 0; i < 12; i++) {
        const col = i % 4;
        const row = Math.floor(i / 4);
        const fx = -0.9 + col * 0.6 + ((row % 2) * 0.14);
        const fz = -0.45 + row * 0.45;
        const tuft = new THREE.Mesh(
          new THREE.DodecahedronGeometry(0.18, 0),
          stdMat(accent, 0.88),
        );
        tuft.position.set(fx, 0.18, fz);
        group.add(tuft);
        const bloom = new THREE.Mesh(
          new THREE.SphereGeometry(0.08, 8, 8),
          stdMat(bloomColors[i % bloomColors.length], 0.72),
        );
        bloom.position.set(fx, 0.34, fz);
        group.add(bloom);
      }
      break;
    }

    case 'tree-pine': {
      const trunk = new THREE.Mesh(
        new THREE.CylinderGeometry(0.14, 0.22, 2.0, 10),
        trunkMat,
      );
      trunk.position.set(0, 1.0, 0);
      trunk.castShadow = true;
      group.add(trunk);
      // 3 stacked evergreen bough cones
      const tiers: [number, number, number][] = [
        [1.5, 2.4, 2.4],
        [1.18, 2.2, 3.8],
        [0.82, 2.0, 5.2],
      ];
      for (const [rad, h, py] of tiers) {
        const cone = new THREE.Mesh(new THREE.ConeGeometry(rad, h, 10), accentMat);
        cone.position.set(0, py, 0);
        cone.castShadow = true;
        cone.receiveShadow = true;
        group.add(cone);
      }
      break;
    }

    // === 7' Closet Shelf & Rod + Utilities ===
    case 'storage-closet-shelf': {
      // Top shelf face sits exactly at local y = 0 (so defaultElevationY = 2.1336m puts shelf at 7' 0")
      const shelfMat = stdMat(accent, 0.56);
      const bracketMat = stdMat('#475569', 0.42, 0.68);
      const chrome = stdMat('#d4dae0', 0.2, 0.9);
      const shelfW = 1.524;
      const shelfD = 0.42;
      // Shelf board (local -0.025..0.0) & rear wall cleat
      addBox(group, shelfW, 0.028, shelfD, 0, -0.014, 0, shelfMat);
      addBox(group, shelfW, 0.075, 0.022, 0, -0.065, -shelfD * 0.5 + 0.011, shelfMat);
      // 3 L-support brackets underneath
      for (const bx of [-0.56, 0, 0.56]) {
        addBox(group, 0.028, 0.19, 0.026, bx, -0.12, -shelfD * 0.5 + 0.014, bracketMat);
        addBox(group, 0.028, 0.026, shelfD * 0.78, bx, -0.04, -shelfD * 0.11, bracketMat);
        const strut = addBox(group, 0.022, 0.022, 0.34, bx, -0.13, -0.05, bracketMat);
        strut.rotation.x = -0.58;
      }
      // Twin drop-flanges + chrome clothes hanging rod (at y = -0.14)
      for (const fx of [-0.56, 0.56]) {
        addBox(group, 0.026, 0.14, 0.028, fx, -0.08, 0.04, bracketMat);
      }
      const rod = new THREE.Mesh(
        new THREE.CylinderGeometry(0.016, 0.016, shelfW - 0.08, 14),
        chrome,
      );
      rod.rotation.z = Math.PI / 2;
      rod.position.set(0, -0.14, 0.04);
      rod.castShadow = true;
      group.add(rod);
      // 4 subtle hangers dangling from rod
      const hangerMat = stdMat('#8d6748', 0.65);
      for (const hx of [-0.38, -0.14, 0.16, 0.38]) {
        addBox(group, 0.014, 0.06, 0.014, hx, -0.175, 0.04, chrome);
        addBox(group, 0.018, 0.018, 0.34, hx, -0.25, 0.04, hangerMat);
        const armL = addBox(group, 0.016, 0.016, 0.18, hx, -0.22, -0.04, hangerMat);
        armL.rotation.x = 0.42;
        const armR = addBox(group, 0.016, 0.016, 0.18, hx, -0.22, 0.12, hangerMat);
        armR.rotation.x = -0.42;
      }
      break;
    }

    case 'util-water-heater': {
      const tankMat = stdMat(accent, 0.38, 0.32);
      const copper = stdMat('#b87333', 0.3, 0.8);
      const chrome = stdMat('#cbd5e1', 0.25, 0.85);
      // Drip pan
      const pan = new THREE.Mesh(
        new THREE.CylinderGeometry(0.31, 0.3, 0.06, 20),
        stdMat('#64748b', 0.45, 0.68),
      );
      pan.position.set(0, 0.03, 0);
      group.add(pan);
      // Main cylindrical tank
      const tank = new THREE.Mesh(
        new THREE.CylinderGeometry(0.26, 0.26, 1.44, 22),
        tankMat,
      );
      tank.position.set(0, 0.78, 0);
      tank.castShadow = true;
      tank.receiveShadow = true;
      group.add(tank);
      // Top cap dome & flue draft hood
      const cap = new THREE.Mesh(
        new THREE.CylinderGeometry(0.24, 0.265, 0.04, 20),
        stdMat('#475569', 0.4, 0.6),
      );
      cap.position.set(0, 1.51, 0);
      group.add(cap);
      const flue = new THREE.Mesh(
        new THREE.CylinderGeometry(0.055, 0.09, 0.18, 12),
        chrome,
      );
      flue.position.set(0, 1.6, 0);
      group.add(flue);
      // Hot (red collar) & cold (blue collar) copper supply pipes
      for (const [px, col] of [[-0.12, '#dc2626'], [0.12, '#2563eb']] as const) {
        const pipe = new THREE.Mesh(
          new THREE.CylinderGeometry(0.014, 0.014, 0.22, 10),
          copper,
        );
        pipe.position.set(px, 1.62, -0.02);
        group.add(pipe);
        const ring = new THREE.Mesh(
          new THREE.CylinderGeometry(0.026, 0.026, 0.018, 10),
          stdMat(col, 0.45),
        );
        ring.position.set(px, 1.535, -0.02);
        group.add(ring);
      }
      // Side T&P discharge pipe & front burner control box
      const tp = new THREE.Mesh(
        new THREE.CylinderGeometry(0.012, 0.012, 1.18, 8),
        copper,
      );
      tp.position.set(0.28, 0.72, 0);
      group.add(tp);
      addBox(group, 0.14, 0.18, 0.05, 0, 0.34, 0.255, stdMat('#1f2937', 0.48));
      addBox(group, 0.04, 0.04, 0.03, 0, 0.38, 0.285, stdMat('#ef4444', 0.4));
      break;
    }

    case 'util-washer-dryer': {
      const bodyMat = stdMat(accent, 0.32, 0.16);
      const chrome = stdMat('#d4dae0', 0.18, 0.9);
      const glass = stdMat('#1e293b', 0.14, 0.42);
      // Clean flat continuous top surface (y = 0.98)
      for (const ux of [-0.365, 0.365]) {
        addBox(group, 0.69, 0.94, 0.76, ux, 0.47, 0, bodyMat);
        // Front-load circular porthole door & chrome bezel
        const bezel = new THREE.Mesh(
          new THREE.CylinderGeometry(0.22, 0.22, 0.035, 22),
          chrome,
        );
        bezel.rotation.x = Math.PI / 2;
        bezel.position.set(ux, 0.44, 0.385);
        group.add(bezel);
        const drum = new THREE.Mesh(
          new THREE.CylinderGeometry(0.17, 0.17, 0.042, 20),
          glass,
        );
        drum.rotation.x = Math.PI / 2;
        drum.position.set(ux, 0.44, 0.39);
        group.add(drum);
        // Control fascia strip, dial & detergent drawer
        addBox(group, 0.66, 0.14, 0.025, ux, 0.85, 0.38, stdMat('#cbd5e1', 0.42));
        const dial = new THREE.Mesh(
          new THREE.CylinderGeometry(0.034, 0.034, 0.03, 14),
          stdMat('#1f2937', 0.45),
        );
        dial.rotation.x = Math.PI / 2;
        dial.position.set(ux, 0.85, 0.4);
        group.add(dial);
        addBox(group, 0.14, 0.08, 0.02, ux - 0.22, 0.85, 0.395, bodyMat);
      }
      // Subtle shared folding top panel at exact y = 0.98
      addBox(group, 1.44, 0.04, 0.78, 0, 0.96, 0, stdMat('#f1f5f9', 0.35));
      break;
    }

    case 'util-washer-dryer-stack': {
      const bodyMat = stdMat(accent, 0.32, 0.16);
      const chrome = stdMat('#d4dae0', 0.18, 0.9);
      const glass = stdMat('#1e293b', 0.14, 0.42);
      addBox(group, 0.72, 1.94, 0.78, 0, 0.97, 0, bodyMat);
      addBox(group, 0.73, 0.025, 0.79, 0, 0.96, 0, stdMat('#64748b', 0.55));
      for (const cy of [0.46, 1.42]) {
        const bezel = new THREE.Mesh(
          new THREE.CylinderGeometry(0.22, 0.22, 0.035, 22),
          chrome,
        );
        bezel.rotation.x = Math.PI / 2;
        bezel.position.set(0, cy, 0.395);
        group.add(bezel);
        const drum = new THREE.Mesh(
          new THREE.CylinderGeometry(0.17, 0.17, 0.042, 20),
          glass,
        );
        drum.rotation.x = Math.PI / 2;
        drum.position.set(0, cy, 0.4);
        group.add(drum);
      }
      // Mid-level control band for both units
      addBox(group, 0.68, 0.16, 0.028, 0, 1.06, 0.39, stdMat('#334155', 0.42));
      addBox(group, 0.68, 0.12, 0.028, 0, 0.86, 0.39, stdMat('#cbd5e1', 0.42));
      break;
    }

    case 'util-furnace': {
      const cabinetMat = stdMat(accent, 0.48, 0.55);
      const ductMat = stdMat('#aeb6be', 0.38, 0.72);
      // Main forced-air steel cabinet
      addBox(group, 0.64, 1.48, 0.74, 0, 0.74, 0, cabinetMat);
      // Vertical galvanized supply plenum duct rising to 2.18m
      addBox(group, 0.52, 0.72, 0.56, 0, 1.82, 0, ductMat);
      // Side return air drop box
      addBox(group, 0.22, 1.24, 0.44, -0.42, 1.15, 0, ductMat);
      // Front louvered return grille & status LED
      addBox(group, 0.52, 0.48, 0.025, 0, 0.42, 0.375, stdMat('#334155', 0.55));
      for (let i = 0; i < 6; i++) {
        addBox(group, 0.46, 0.015, 0.032, 0, 0.24 + i * 0.072, 0.38, stdMat('#1f242c', 0.6));
      }
      addBox(group, 0.035, 0.035, 0.02, 0.22, 1.22, 0.376, stdMat('#22c55e', 0.3));
      break;
    }

    case 'util-ac-condenser': {
      const padMat = stdMat('#b4b8bc', 0.9);
      const chassisMat = stdMat(accent, 0.48, 0.52);
      const darkMat = stdMat('#1f242c', 0.65);
      // Concrete equipment pad
      addBox(group, 0.98, 0.08, 0.98, 0, 0.04, 0, padMat);
      // Louvered condenser cabinet
      addBox(group, 0.84, 0.78, 0.84, 0, 0.47, 0, chassisMat);
      // Side horizontal vent ribs
      for (let i = 0; i < 6; i++) {
        const ly = 0.22 + i * 0.1;
        addBox(group, 0.86, 0.02, 0.68, 0, ly, 0, darkMat);
        addBox(group, 0.68, 0.02, 0.86, 0, ly, 0, darkMat);
      }
      // Top circular fan shroud & blades
      const shroud = new THREE.Mesh(
        new THREE.CylinderGeometry(0.32, 0.34, 0.05, 20),
        darkMat,
      );
      shroud.position.set(0, 0.865, 0);
      group.add(shroud);
      for (const ang of [0, Math.PI / 2, Math.PI / 4, -Math.PI / 4]) {
        const bar = addBox(group, 0.6, 0.015, 0.02, 0, 0.892, 0, steelMat);
        bar.rotation.y = ang;
      }
      // Rear refrigerant line stub
      const lineStub = new THREE.Mesh(
        new THREE.CylinderGeometry(0.025, 0.025, 0.22, 8),
        stdMat('#374151', 0.8),
      );
      lineStub.rotation.x = Math.PI / 2;
      lineStub.position.set(0.28, 0.32, -0.46);
      group.add(lineStub);
      break;
    }

    case 'util-garden-hose': {
      const hoseMat = stdMat(accent, 0.56);
      const brass = stdMat('#c89d46', 0.32, 0.82);
      const plateMat = stdMat('#334155', 0.45, 0.72);
      // Wall mounting plate & brass hose bib spigot
      addBox(group, 0.38, 0.34, 0.03, 0, 0, -0.15, plateMat);
      const spigot = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.14, 10), brass);
      spigot.rotation.x = Math.PI / 2;
      spigot.position.set(-0.22, 0.14, -0.09);
      group.add(spigot);
      addBox(group, 0.06, 0.018, 0.06, -0.22, 0.19, -0.04, stdMat('#dc2626', 0.45));
      // Steel reel spool + coiled green hose torus rings
      const drum = new THREE.Mesh(
        new THREE.CylinderGeometry(0.18, 0.18, 0.26, 18),
        plateMat,
      );
      drum.rotation.z = Math.PI / 2;
      drum.position.set(0, 0, 0.01);
      group.add(drum);
      for (const tx of [-0.08, -0.02, 0.04, 0.1]) {
        const coil = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.026, 8, 18), hoseMat);
        coil.rotation.y = Math.PI / 2;
        coil.position.set(tx, 0, 0.01);
        coil.castShadow = true;
        group.add(coil);
      }
      // Side crank handle + brass spray nozzle
      addBox(group, 0.04, 0.18, 0.025, 0.19, 0.05, 0.01, steelMat);
      addBox(group, 0.08, 0.028, 0.028, 0.23, 0.13, 0.01, darkWood);
      const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.024, 0.14, 8), brass);
      nozzle.rotation.z = 0.6;
      nozzle.position.set(-0.16, -0.14, 0.14);
      group.add(nozzle);
      break;
    }

    case 'util-utility-sink': {
      const basinMat = stdMat(accent, 0.34, 0.04);
      const legMat = stdMat('#475569', 0.42, 0.72);
      const chrome = stdMat('#d4dae0', 0.2, 0.9);
      // 4 tubular steel legs
      for (const lx of [-0.28, 0.28]) {
        for (const lz of [-0.22, 0.22]) {
          addBox(group, 0.036, 0.5, 0.036, lx, 0.25, lz, legMat);
        }
      }
      // Deep molded laundry tub (4 outer walls + bottom)
      addBox(group, 0.68, 0.04, 0.58, 0, 0.5, 0, basinMat);
      addBox(group, 0.68, 0.36, 0.045, 0, 0.7, -0.268, basinMat);
      addBox(group, 0.68, 0.36, 0.045, 0, 0.7, 0.268, basinMat);
      addBox(group, 0.045, 0.36, 0.5, -0.318, 0.7, 0, basinMat);
      addBox(group, 0.045, 0.36, 0.5, 0.318, 0.7, 0, basinMat);
      // P-trap drain pipe underneath
      const drain = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.26, 10), legMat);
      drain.position.set(0, 0.36, 0);
      group.add(drain);
      // High-arc chrome faucet
      const spoutV = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.018, 0.24, 10), chrome);
      spoutV.position.set(0, 0.98, -0.24);
      group.add(spoutV);
      const spoutH = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.2, 10), chrome);
      spoutH.rotation.x = Math.PI / 2;
      spoutH.position.set(0, 1.09, -0.15);
      group.add(spoutH);
      for (const hx of [-0.09, 0.09]) {
        addBox(group, 0.05, 0.02, 0.025, hx, 0.91, -0.24, chrome);
      }
      break;
    }

    case 'util-electrical-panel': {
      const boxMat = stdMat(accent, 0.45, 0.66);
      const darkMat = stdMat('#374151', 0.55, 0.5);
      // Flush NEMA steel load center enclosure
      addBox(group, 0.44, 0.78, 0.14, 0, 0, 0, boxMat);
      addBox(group, 0.38, 0.7, 0.014, 0, 0, 0.072, stdMat('#525a66', 0.42, 0.6));
      // Door latch & caution yellow strip
      addBox(group, 0.025, 0.06, 0.025, 0.15, 0, 0.085, darkMat);
      addBox(group, 0.16, 0.04, 0.016, 0, 0.24, 0.082, stdMat('#eab308', 0.5));
      // Top conduit stub
      const cond = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.22, 10), boxMat);
      cond.position.set(0, 0.49, 0);
      group.add(cond);
      break;
    }

    default: {
      addBox(group, 1.0, 0.8, 1.0, 0, 0.4, 0, accentMat);
      break;
    }
  }

  // Selection highlight ring on ground/base plane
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
    ring.position.y = 0.015;
    group.add(ring);
  }

  group.position.set(
    item.position.x,
    item.position.y + getLevelElevation(item.level),
    item.position.z,
  );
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
