import * as THREE from 'three';
import { FINISH_ROUGHNESS } from '../data/catalog';
import type { MaterialDefinition, TextureKind } from '../types/project';

const textureCache = new Map<string, THREE.CanvasTexture>();
const bumpCache = new Map<string, THREE.CanvasTexture>();
const materialCache = new Map<string, THREE.MeshStandardMaterial>();

function seededRandom(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function shiftHex(hex: string, amount: number): string {
  const clean = hex.replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  const num = parseInt(full, 16);
  const r = Math.max(0, Math.min(255, ((num >> 16) & 255) + amount));
  const g = Math.max(0, Math.min(255, ((num >> 8) & 255) + amount));
  const b = Math.max(0, Math.min(255, (num & 255) + amount));
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
}

function createCanvasPair(size = 256): {
  colorCanvas: HTMLCanvasElement;
  cCtx: CanvasRenderingContext2D;
  bumpCanvas: HTMLCanvasElement;
  bCtx: CanvasRenderingContext2D;
} {
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const cCtx = colorCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  return { colorCanvas, cCtx, bumpCanvas, bCtx };
}

function buildTexturesFor(
  kind: TextureKind,
  color: string,
  accentColor?: string,
): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  const key = `${kind}|${color}|${accentColor ?? ''}`;
  const cachedMap = textureCache.get(key);
  const cachedBump = bumpCache.get(key);
  if (cachedMap && cachedBump) {
    return { map: cachedMap, bumpMap: cachedBump };
  }

  const size = 256;
  const { colorCanvas, cCtx, bumpCanvas, bCtx } = createCanvasPair(size);
  const rand = seededRandom(
    Array.from(key).reduce((acc, ch) => acc + ch.charCodeAt(0) * 31, 17),
  );
  const secondary = accentColor ?? shiftHex(color, -22);

  cCtx.fillStyle = color;
  cCtx.fillRect(0, 0, size, size);

  if (kind === 'plaster') {
    for (let i = 0; i < 650; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const r = 1 + rand() * 3.5;
      const alpha = 0.025 + rand() * 0.04;
      cCtx.fillStyle = rand() > 0.5 ? `rgba(255,255,255,${alpha})` : `rgba(0,0,0,${alpha})`;
      cCtx.beginPath();
      cCtx.arc(x, y, r, 0, Math.PI * 2);
      cCtx.fill();

      bCtx.fillStyle = rand() > 0.5 ? 'rgba(200,200,200,0.08)' : 'rgba(60,60,60,0.08)';
      bCtx.beginPath();
      bCtx.arc(x, y, r, 0, Math.PI * 2);
      bCtx.fill();
    }
  } else if (kind === 'wood' || kind === 'decking') {
    const planks = kind === 'decking' ? 8 : 6;
    const plankH = size / planks;
    for (let i = 0; i < planks; i++) {
      const y = i * plankH;
      const shade = Math.round((rand() - 0.5) * 18);
      cCtx.fillStyle = shiftHex(color, shade);
      cCtx.fillRect(0, y, size, plankH);

      // Subtle grain streaks
      for (let g = 0; g < 18; g++) {
        cCtx.strokeStyle =
          rand() > 0.45 ? 'rgba(40,24,12,0.08)' : 'rgba(255,245,230,0.06)';
        cCtx.lineWidth = 0.7 + rand() * 1.4;
        const gy = y + rand() * plankH;
        cCtx.beginPath();
        cCtx.moveTo(0, gy);
        cCtx.bezierCurveTo(
          size * 0.33,
          gy + (rand() - 0.5) * 4,
          size * 0.66,
          gy + (rand() - 0.5) * 4,
          size,
          gy,
        );
        cCtx.stroke();
      }

      // Plank seams
      cCtx.fillStyle = kind === 'decking' ? '#2c1f15' : secondary;
      cCtx.globalAlpha = kind === 'decking' ? 0.65 : 0.45;
      cCtx.fillRect(0, y, size, kind === 'decking' ? 3 : 1.5);
      cCtx.globalAlpha = 1;

      bCtx.fillStyle = '#303030';
      bCtx.fillRect(0, y, size, kind === 'decking' ? 3.5 : 2);

      // Staggered cross joint for hardwood
      if (kind === 'wood') {
        const jx = Math.floor(((i * 97 + 41) % size));
        cCtx.fillStyle = secondary;
        cCtx.globalAlpha = 0.4;
        cCtx.fillRect(jx, y, 1.5, plankH);
        cCtx.globalAlpha = 1;
        bCtx.fillStyle = '#363636';
        bCtx.fillRect(jx, y, 2, plankH);
      }
    }
  } else if (kind === 'tile') {
    const cols = 4;
    const rows = 4;
    const tw = size / cols;
    const th = size / rows;
    cCtx.fillStyle = secondary;
    cCtx.fillRect(0, 0, size, size);
    bCtx.fillStyle = '#2c2c2c';
    bCtx.fillRect(0, 0, size, size);

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const shade = Math.round((rand() - 0.5) * 14);
        cCtx.fillStyle = shiftHex(color, shade);
        cCtx.fillRect(c * tw + 2, r * th + 2, tw - 4, th - 4);
        bCtx.fillStyle = '#b4b4b4';
        bCtx.fillRect(c * tw + 2, r * th + 2, tw - 4, th - 4);
      }
    }
  } else if (kind === 'stone') {
    const rows = 3;
    const th = size / rows;
    for (let r = 0; r < rows; r++) {
      const cols = 2;
      const tw = size / cols;
      const offset = r % 2 === 1 ? tw * 0.5 : 0;
      for (let c = -1; c <= cols; c++) {
        const x = c * tw + offset;
        const y = r * th;
        cCtx.fillStyle = shiftHex(color, Math.round((rand() - 0.5) * 16));
        cCtx.fillRect(x + 2, y + 2, tw - 4, th - 4);
        bCtx.fillStyle = '#9e9e9e';
        bCtx.fillRect(x + 2, y + 2, tw - 4, th - 4);
      }
    }
    for (let i = 0; i < 420; i++) {
      cCtx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.06)';
      cCtx.fillRect(rand() * size, rand() * size, 2, 2);
    }
  } else if (kind === 'carpet') {
    for (let i = 0; i < 1800; i++) {
      const x = rand() * size;
      const y = rand() * size;
      cCtx.fillStyle = rand() > 0.5 ? secondary : shiftHex(color, 10);
      cCtx.globalAlpha = 0.25;
      cCtx.fillRect(x, y, 2, 2);
      bCtx.fillStyle = rand() > 0.5 ? '#9f9f9f' : '#636363';
      bCtx.fillRect(x, y, 2, 2);
    }
    cCtx.globalAlpha = 1;
  } else if (kind === 'grass') {
    for (let i = 0; i < 1400; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const h = 3 + rand() * 5;
      cCtx.strokeStyle = rand() > 0.45 ? secondary : shiftHex(color, 16);
      cCtx.lineWidth = 1;
      cCtx.globalAlpha = 0.35;
      cCtx.beginPath();
      cCtx.moveTo(x, y);
      cCtx.lineTo(x + (rand() - 0.5) * 3, y - h);
      cCtx.stroke();
    }
    cCtx.globalAlpha = 1;
  } else if (kind === 'water') {
    for (let i = 0; i < 24; i++) {
      const wy = (i / 24) * size;
      cCtx.strokeStyle = i % 2 === 0 ? 'rgba(220,245,255,0.28)' : secondary;
      cCtx.lineWidth = 2 + rand() * 3;
      cCtx.globalAlpha = 0.4;
      cCtx.beginPath();
      cCtx.moveTo(0, wy);
      cCtx.bezierCurveTo(
        size * 0.33,
        wy + (rand() - 0.5) * 14,
        size * 0.66,
        wy + (rand() - 0.5) * 14,
        size,
        wy,
      );
      cCtx.stroke();
      bCtx.strokeStyle = i % 2 === 0 ? '#a8a8a8' : '#5e5e5e';
      bCtx.lineWidth = 3;
      bCtx.beginPath();
      bCtx.moveTo(0, wy);
      bCtx.lineTo(size, wy);
      bCtx.stroke();
    }
    cCtx.globalAlpha = 1;
  } else if (kind === 'mulch') {
    for (let i = 0; i < 1100; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const rw = 2 + rand() * 7;
      const rh = 1.5 + rand() * 3.5;
      cCtx.fillStyle = rand() > 0.5 ? secondary : shiftHex(color, 18);
      cCtx.globalAlpha = 0.55;
      cCtx.save();
      cCtx.translate(x, y);
      cCtx.rotate(rand() * Math.PI);
      cCtx.fillRect(-rw * 0.5, -rh * 0.5, rw, rh);
      cCtx.restore();
      bCtx.fillStyle = rand() > 0.5 ? '#a8a8a8' : '#545454';
      bCtx.fillRect(x, y, rw * 0.6, rh * 0.6);
    }
    cCtx.globalAlpha = 1;
  } else if (kind === 'shingle') {
    const courses = 8;
    const ch = size / courses;
    const tabs = 4;
    const tw = size / tabs;
    for (let r = 0; r < courses; r++) {
      const y = r * ch;
      const offset = r % 2 === 1 ? tw * 0.5 : 0;
      for (let c = -1; c <= tabs; c++) {
        const tx = c * tw + offset;
        const shade = Math.round((rand() - 0.5) * 18);
        cCtx.fillStyle = shiftHex(color, shade);
        cCtx.fillRect(tx, y, tw, ch);
        bCtx.fillStyle = shade > 0 ? '#a8a8a8' : '#8a8a8a';
        bCtx.fillRect(tx + 1, y + 1, tw - 2, ch - 4);

        // Staggered vertical tab slit
        cCtx.fillStyle = secondary;
        cCtx.globalAlpha = 0.72;
        cCtx.fillRect(tx, y, 2, ch);
        cCtx.globalAlpha = 1;
        bCtx.fillStyle = '#383838';
        bCtx.fillRect(tx, y, 2, ch);
      }
      // Architectural shadow band along course bottom
      cCtx.fillStyle = secondary;
      cCtx.globalAlpha = 0.78;
      cCtx.fillRect(0, y + ch - 4.5, size, 4.5);
      cCtx.globalAlpha = 1;
      bCtx.fillStyle = '#2d2d2d';
      bCtx.fillRect(0, y + ch - 4.5, size, 4.5);
    }
    // Fine asphalt/clay granule speckles
    for (let i = 0; i < 650; i++) {
      cCtx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.08)';
      cCtx.fillRect(rand() * size, rand() * size, 2, 2);
    }
  } else if (kind === 'metal-roof') {
    const panels = 8;
    const pw = size / panels;
    for (let p = 0; p < panels; p++) {
      const px = p * pw;
      const shade = Math.round((rand() - 0.5) * 10);
      cCtx.fillStyle = shiftHex(color, shade);
      cCtx.fillRect(px, 0, pw, size);
      // Subtle vertical brushed streaks
      for (let g = 0; g < 8; g++) {
        cCtx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.05)';
        cCtx.fillRect(px + rand() * (pw - 5), 0, 1.5, size);
      }
      // Raised standing-seam rib (highlight + shadow pair)
      cCtx.fillStyle = shiftHex(color, 28);
      cCtx.fillRect(px, 0, 2.5, size);
      cCtx.fillStyle = secondary;
      cCtx.fillRect(px + 2.5, 0, 3, size);
      bCtx.fillStyle = '#e0e0e0';
      bCtx.fillRect(px, 0, 3, size);
      bCtx.fillStyle = '#383838';
      bCtx.fillRect(px + 3, 0, 2.5, size);
    }
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;

  textureCache.set(key, map);
  bumpCache.set(key, bumpMap);
  return { map, bumpMap };
}

export function getProceduralMaterial(
  matDef: MaterialDefinition,
  isSelected = false,
): THREE.MeshStandardMaterial {
  const key = `${matDef.id}|${matDef.color}|${matDef.finish}|${matDef.textureKind}|${matDef.accentColor ?? ''}|${isSelected ? '1' : '0'}`;
  const cached = materialCache.get(key);
  if (cached) return cached;

  const roughness = FINISH_ROUGHNESS[matDef.finish] ?? 0.72;
  const baseParams: THREE.MeshStandardMaterialParameters = {
    color: matDef.textureKind === 'solid' ? new THREE.Color(matDef.color) : 0xffffff,
    roughness,
    metalness:
      matDef.textureKind === 'metal-roof' ? 0.36 : matDef.finish === 'semi-gloss' ? 0.04 : 0.0,
    emissive: isSelected ? new THREE.Color('#0ea5e9') : new THREE.Color('#000000'),
    emissiveIntensity: isSelected ? 0.16 : 0,
  };

  if (matDef.textureKind !== 'solid') {
    const { map, bumpMap } = buildTexturesFor(
      matDef.textureKind,
      matDef.color,
      matDef.accentColor,
    );
    const scale = matDef.textureScale ?? 1.5;
    map.repeat.set(scale, scale);
    bumpMap.repeat.set(scale, scale);
    baseParams.map = map;
    baseParams.bumpMap = bumpMap;
    baseParams.bumpScale =
      matDef.textureKind === 'plaster'
        ? 0.004
        : matDef.textureKind === 'shingle' || matDef.textureKind === 'metal-roof'
          ? 0.016
          : matDef.textureKind === 'grass'
            ? 0.015
            : 0.012;
  }

  const mat = new THREE.MeshStandardMaterial(baseParams);
  mat.userData.isCachedMaterial = true;
  materialCache.set(key, mat);
  return mat;
}

/**
 * Generates planar world-scaled UVs for a BufferGeometry created from
 * extruded floor/hardscape polygons so tiles and planks keep real physical size.
 */
export function applyFloorPlanarUVs(geometry: THREE.BufferGeometry, tileSizeMeters = 1.6): void {
  const pos = geometry.getAttribute('position');
  const uv = geometry.getAttribute('uv');
  if (!pos || !uv) return;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    uv.setXY(i, x / tileSizeMeters, z / tileSizeMeters);
  }
  uv.needsUpdate = true;
}

export function disposeTextureCache(): void {
  for (const tex of textureCache.values()) tex.dispose();
  for (const bump of bumpCache.values()) bump.dispose();
  for (const mat of materialCache.values()) mat.dispose();
  textureCache.clear();
  bumpCache.clear();
  materialCache.clear();
}
