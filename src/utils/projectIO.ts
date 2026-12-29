import type {
  Hardscape,
  MaterialDefinition,
  Opening,
  PlacedItem,
  Point2D,
  ProjectData,
  RoofConfig,
  RoofRidgeAxis,
  RoofStyle,
  Room,
  Staircase,
  Wall,
} from '../types/project';

export const STORAGE_KEY = 'atelierplan_project_v1';

export const DEFAULT_ROOF_CONFIG: RoofConfig = {
  style: 'hip',
  pitch: 4,
  overhang: 0.4572,
  ridgeAxis: 'auto',
  materialId: 'roof-charcoal-shingle',
  fasciaColorId: 'paint-crisp-white',
};

function isRecord(val: unknown): val is Record<string, unknown> {
  return typeof val === 'object' && val !== null && !Array.isArray(val);
}

function isFiniteNumber(val: unknown): val is number {
  return typeof val === 'number' && Number.isFinite(val);
}

function isPoint2D(val: unknown): val is Point2D {
  return isRecord(val) && isFiniteNumber(val.x) && isFiniteNumber(val.z);
}

function isValidWall(val: unknown): val is Wall {
  return (
    isRecord(val) &&
    typeof val.id === 'string' &&
    isPoint2D(val.start) &&
    isPoint2D(val.end) &&
    isFiniteNumber(val.thickness) &&
    val.thickness > 0 &&
    isFiniteNumber(val.height) &&
    val.height > 0 &&
    typeof val.interiorPaintId === 'string' &&
    typeof val.exteriorPaintId === 'string' &&
    typeof val.trimId === 'string'
  );
}

function isValidOpening(val: unknown): val is Opening {
  return (
    isRecord(val) &&
    typeof val.id === 'string' &&
    typeof val.wallId === 'string' &&
    (val.type === 'door' || val.type === 'window') &&
    isFiniteNumber(val.offset) &&
    isFiniteNumber(val.width) &&
    val.width > 0 &&
    isFiniteNumber(val.height) &&
    val.height > 0 &&
    isFiniteNumber(val.sillHeight) &&
    val.sillHeight >= 0
  );
}

function isValidRoom(val: unknown): val is Room {
  return (
    isRecord(val) &&
    typeof val.id === 'string' &&
    typeof val.name === 'string' &&
    Array.isArray(val.polygon) &&
    val.polygon.length >= 3 &&
    val.polygon.every(isPoint2D) &&
    typeof val.floorMaterialId === 'string'
  );
}

function isValidHardscape(val: unknown): val is Hardscape {
  return (
    isRecord(val) &&
    typeof val.id === 'string' &&
    typeof val.name === 'string' &&
    Array.isArray(val.polygon) &&
    val.polygon.length >= 3 &&
    val.polygon.every(isPoint2D) &&
    typeof val.materialId === 'string' &&
    isFiniteNumber(val.elevation)
  );
}

function isValidPlacedItem(val: unknown): val is PlacedItem {
  return (
    isRecord(val) &&
    typeof val.id === 'string' &&
    typeof val.assetId === 'string' &&
    isRecord(val.position) &&
    isFiniteNumber(val.position.x) &&
    isFiniteNumber(val.position.y) &&
    isFiniteNumber(val.position.z) &&
    isFiniteNumber(val.rotationY) &&
    isFiniteNumber(val.scale) &&
    val.scale > 0 &&
    (val.snapTarget === 'floor' || val.snapTarget === 'wall' || val.snapTarget === 'surface')
  );
}

function isValidStaircase(val: unknown): val is Staircase {
  return (
    isRecord(val) &&
    typeof val.id === 'string' &&
    isPoint2D(val.position) &&
    isFiniteNumber(val.width) &&
    val.width > 0 &&
    isFiniteNumber(val.length) &&
    val.length > 0 &&
    isFiniteNumber(val.rotationY) &&
    (val.railings === 'both' ||
      val.railings === 'left' ||
      val.railings === 'right' ||
      val.railings === 'none') &&
    typeof val.topGuardrail === 'boolean'
  );
}

function normalizeRoofConfig(val: unknown): RoofConfig {
  if (!isRecord(val)) return { ...DEFAULT_ROOF_CONFIG };
  const validStyles: RoofStyle[] = ['hip', 'gable', 'shed', 'flat', 'none'];
  const validAxes: RoofRidgeAxis[] = ['auto', 'east-west', 'north-south'];
  const style =
    typeof val.style === 'string' && validStyles.includes(val.style as RoofStyle)
      ? (val.style as RoofStyle)
      : DEFAULT_ROOF_CONFIG.style;
  const ridgeAxis =
    typeof val.ridgeAxis === 'string' && validAxes.includes(val.ridgeAxis as RoofRidgeAxis)
      ? (val.ridgeAxis as RoofRidgeAxis)
      : DEFAULT_ROOF_CONFIG.ridgeAxis;
  const pitch = isFiniteNumber(val.pitch)
    ? Math.max(1, Math.min(12, val.pitch))
    : DEFAULT_ROOF_CONFIG.pitch;
  const overhang = isFiniteNumber(val.overhang)
    ? Math.max(0, Math.min(1.2, val.overhang))
    : DEFAULT_ROOF_CONFIG.overhang;
  const materialId =
    typeof val.materialId === 'string' && val.materialId.trim()
      ? val.materialId
      : DEFAULT_ROOF_CONFIG.materialId;
  const fasciaColorId =
    typeof val.fasciaColorId === 'string' && val.fasciaColorId.trim()
      ? val.fasciaColorId
      : DEFAULT_ROOF_CONFIG.fasciaColorId;
  return { style, pitch, overhang, ridgeAxis, materialId, fasciaColorId };
}

export function validateAndNormalizeProject(
  raw: unknown,
): { ok: true; data: ProjectData } | { ok: false; error: string } {
  if (!isRecord(raw)) {
    return { ok: false, error: 'Project file must contain a JSON object.' };
  }
  if (raw.schemaVersion !== 1) {
    return { ok: false, error: 'Unsupported or missing schemaVersion (expected 1).' };
  }
  if (!Array.isArray(raw.walls) || !raw.walls.every(isValidWall)) {
    return { ok: false, error: 'Invalid or corrupted walls array.' };
  }
  if (!Array.isArray(raw.openings) || !raw.openings.every(isValidOpening)) {
    return { ok: false, error: 'Invalid or corrupted openings array.' };
  }
  if (!Array.isArray(raw.rooms) || !raw.rooms.every(isValidRoom)) {
    return { ok: false, error: 'Invalid or corrupted rooms array.' };
  }
  if (raw.stairs !== undefined && (!Array.isArray(raw.stairs) || !raw.stairs.every(isValidStaircase))) {
    return { ok: false, error: 'Invalid or corrupted stairs array.' };
  }
  if (raw.roof !== undefined && !isRecord(raw.roof)) {
    return { ok: false, error: 'Invalid roof configuration.' };
  }
  if (!Array.isArray(raw.decor) || !raw.decor.every(isValidPlacedItem)) {
    return { ok: false, error: 'Invalid or corrupted decor array.' };
  }
  if (!isRecord(raw.landscape)) {
    return { ok: false, error: 'Missing landscape section.' };
  }
  const landscape = raw.landscape;
  if (
    !isRecord(landscape.parcelBounds) ||
    !isFiniteNumber(landscape.parcelBounds.minX) ||
    !isFiniteNumber(landscape.parcelBounds.maxX) ||
    !isFiniteNumber(landscape.parcelBounds.minZ) ||
    !isFiniteNumber(landscape.parcelBounds.maxZ) ||
    landscape.parcelBounds.maxX <= landscape.parcelBounds.minX ||
    landscape.parcelBounds.maxZ <= landscape.parcelBounds.minZ
  ) {
    return { ok: false, error: 'Invalid parcelBounds coordinates.' };
  }
  if (
    !isRecord(landscape.terrain) ||
    !isFiniteNumber(landscape.terrain.baseElevation) ||
    typeof landscape.terrain.groundMaterialId !== 'string'
  ) {
    return { ok: false, error: 'Invalid terrain definition.' };
  }
  if (!Array.isArray(landscape.hardscapes) || !landscape.hardscapes.every(isValidHardscape)) {
    return { ok: false, error: 'Invalid hardscapes array.' };
  }
  if (!Array.isArray(landscape.foliage) || !landscape.foliage.every(isValidPlacedItem)) {
    return { ok: false, error: 'Invalid foliage array.' };
  }

  const wallIds = new Set(raw.walls.map((w) => w.id));
  const filteredOpenings = raw.openings.filter((o) => wallIds.has(o.wallId));

  const settingsRaw = isRecord(raw.settings) ? raw.settings : {};
  const customMaterials: Record<string, MaterialDefinition> = {};
  if (isRecord(raw.customMaterials)) {
    for (const [k, v] of Object.entries(raw.customMaterials)) {
      if (isRecord(v) && typeof v.id === 'string' && typeof v.color === 'string') {
        customMaterials[k] = v as unknown as MaterialDefinition;
      }
    }
  }

  const now = new Date().toISOString();
  const data: ProjectData = {
    schemaVersion: 1,
    id: typeof raw.id === 'string' ? raw.id : `imported-${Date.now()}`,
    name: typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim() : 'Imported Project',
    createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : now,
    updatedAt: now,
    units: raw.units === 'metric' ? 'metric' : 'imperial',
    settings: {
      gridSize:
        isFiniteNumber(settingsRaw.gridSize) && settingsRaw.gridSize > 0
          ? settingsRaw.gridSize
          : 0.1524,
      snapToGrid: typeof settingsRaw.snapToGrid === 'boolean' ? settingsRaw.snapToGrid : true,
      sunTime:
        isFiniteNumber(settingsRaw.sunTime) &&
        settingsRaw.sunTime >= 5 &&
        settingsRaw.sunTime <= 20
          ? settingsRaw.sunTime
          : 10.5,
      showCeilings:
        typeof settingsRaw.showCeilings === 'boolean' ? settingsRaw.showCeilings : false,
      showRoof: typeof settingsRaw.showRoof === 'boolean' ? settingsRaw.showRoof : false,
      showDimensions:
        typeof settingsRaw.showDimensions === 'boolean' ? settingsRaw.showDimensions : true,
    },
    customMaterials,
    walls: raw.walls,
    openings: filteredOpenings,
    rooms: raw.rooms,
    stairs: Array.isArray(raw.stairs) ? raw.stairs : [],
    roof: normalizeRoofConfig(raw.roof),
    landscape: {
      parcelBounds: {
        minX: landscape.parcelBounds.minX,
        maxX: landscape.parcelBounds.maxX,
        minZ: landscape.parcelBounds.minZ,
        maxZ: landscape.parcelBounds.maxZ,
      },
      terrain: {
        baseElevation: landscape.terrain.baseElevation,
        groundMaterialId: landscape.terrain.groundMaterialId,
        resolution: isFiniteNumber(landscape.terrain.resolution)
          ? landscape.terrain.resolution
          : undefined,
        heightmap: Array.isArray(landscape.terrain.heightmap)
          ? landscape.terrain.heightmap.filter(isFiniteNumber)
          : undefined,
      },
      hardscapes: landscape.hardscapes,
      foliage: landscape.foliage,
    },
    decor: raw.decor,
  };

  return { ok: true, data };
}

export function loadFromLocalStorage(): ProjectData | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    const result = validateAndNormalizeProject(parsed);
    return result.ok ? result.data : null;
  } catch {
    return null;
  }
}

export function saveToLocalStorage(project: ProjectData): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(project));
  } catch {
    // Ignore quota or privacy-mode storage errors silently
  }
}

export function downloadProjectJson(project: ProjectData): void {
  const safeSlug = project.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'atelierplan-project';
  const blob = new Blob([JSON.stringify(project, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `${safeSlug}.json`;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}
