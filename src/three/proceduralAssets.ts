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
