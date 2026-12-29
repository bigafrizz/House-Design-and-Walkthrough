import type {
  MaterialDefinition,
  PaintFinish,
  PlacedItem,
  ProjectData,
  SnapTarget,
} from '../types/project';

export const FINISH_ROUGHNESS: Record<PaintFinish, number> = {
  matte: 0.92,
  eggshell: 0.72,
  satin: 0.48,
  'semi-gloss': 0.28,
};

export const FINISH_OPTIONS: { value: PaintFinish; label: string; roughness: number }[] = [
  { value: 'matte', label: 'Matte', roughness: FINISH_ROUGHNESS.matte },
  { value: 'eggshell', label: 'Eggshell', roughness: FINISH_ROUGHNESS.eggshell },
  { value: 'satin', label: 'Satin', roughness: FINISH_ROUGHNESS.satin },
  { value: 'semi-gloss', label: 'Semi-Gloss', roughness: FINISH_ROUGHNESS['semi-gloss'] },
];

export const PAINT_PRESETS: MaterialDefinition[] = [
  { id: 'paint-alabaster', name: 'Alabaster', category: 'paint', color: '#f4f1ea', finish: 'eggshell', textureKind: 'plaster' },
  { id: 'paint-swiss-coffee', name: 'Swiss Coffee', category: 'paint', color: '#ede7da', finish: 'eggshell', textureKind: 'plaster' },
  { id: 'paint-crisp-white', name: 'Crisp White', category: 'paint', color: '#f8fafc', finish: 'semi-gloss', textureKind: 'solid' },
  { id: 'paint-warm-greige', name: 'Warm Greige', category: 'paint', color: '#cfc6b8', finish: 'eggshell', textureKind: 'plaster' },
  { id: 'paint-driftwood', name: 'Driftwood', category: 'paint', color: '#a89f91', finish: 'matte', textureKind: 'plaster' },
  { id: 'paint-sage-mist', name: 'Sage Mist', category: 'paint', color: '#b7c4b4', finish: 'eggshell', textureKind: 'plaster' },
  { id: 'paint-eucalyptus', name: 'Eucalyptus', category: 'paint', color: '#7b937e', finish: 'eggshell', textureKind: 'plaster' },
  { id: 'paint-slate-blue', name: 'Slate Blue', category: 'paint', color: '#6b8299', finish: 'satin', textureKind: 'plaster' },
  { id: 'paint-coastal-navy', name: 'Coastal Navy', category: 'paint', color: '#384e66', finish: 'satin', textureKind: 'plaster' },
  { id: 'paint-charcoal', name: 'Charcoal', category: 'paint', color: '#333942', finish: 'matte', textureKind: 'plaster' },
  { id: 'paint-terracotta', name: 'Terracotta', category: 'paint', color: '#b96b52', finish: 'matte', textureKind: 'plaster' },
  { id: 'paint-warm-clay', name: 'Warm Clay', category: 'paint', color: '#cfa186', finish: 'eggshell', textureKind: 'plaster' },
  { id: 'paint-cedar-wood', name: 'Cedar Wood', category: 'paint', color: '#9c6644', finish: 'satin', textureKind: 'wood', accentColor: '#7a4d30' },
  { id: 'paint-espresso', name: 'Espresso', category: 'trim', color: '#42332a', finish: 'semi-gloss', textureKind: 'solid' },
];

export const FLOOR_PRESETS: MaterialDefinition[] = [
  { id: 'floor-white-oak', name: 'White Oak Plank', category: 'floor', color: '#c4a47c', accentColor: '#a6855c', finish: 'satin', textureKind: 'wood', textureScale: 1.6 },
  { id: 'floor-smoked-walnut', name: 'Smoked Walnut', category: 'floor', color: '#6e503b', accentColor: '#503828', finish: 'satin', textureKind: 'wood', textureScale: 1.6 },
  { id: 'floor-travertine', name: 'Travertine Tile', category: 'floor', color: '#dfd6c5', accentColor: '#c3b8a5', finish: 'eggshell', textureKind: 'tile', textureScale: 1.2 },
  { id: 'floor-honed-slate', name: 'Honed Slate Tile', category: 'floor', color: '#5c6670', accentColor: '#434b54', finish: 'matte', textureKind: 'tile', textureScale: 1.0 },
  { id: 'floor-concrete', name: 'Polished Concrete', category: 'floor', color: '#aeb3b7', accentColor: '#989ea3', finish: 'satin', textureKind: 'stone', textureScale: 2.0 },
  { id: 'floor-berber-carpet', name: 'Warm Berber Carpet', category: 'floor', color: '#d7cfc2', accentColor: '#c4baa9', finish: 'matte', textureKind: 'carpet', textureScale: 1.0 },
];

export const HARDSCAPE_PRESETS: MaterialDefinition[] = [
  { id: 'hardscape-limestone', name: 'Limestone Pavers', category: 'hardscape', color: '#cfc8ba', accentColor: '#a8a091', finish: 'matte', textureKind: 'stone', textureScale: 1.4 },
  { id: 'hardscape-concrete', name: 'Brushed Concrete', category: 'hardscape', color: '#b8bec2', accentColor: '#9aa0a6', finish: 'matte', textureKind: 'stone', textureScale: 2.0 },
  { id: 'hardscape-cedar-deck', name: 'Cedar Decking', category: 'hardscape', color: '#9c6e4b', accentColor: '#754e32', finish: 'satin', textureKind: 'decking', textureScale: 1.4 },
  { id: 'hardscape-warm-brick', name: 'Warm Brick', category: 'hardscape', color: '#a85f4b', accentColor: '#c7c1b8', finish: 'matte', textureKind: 'tile', textureScale: 0.9 },
];

export const GROUND_PRESETS: MaterialDefinition[] = [
  { id: 'ground-meadow', name: 'Meadow Grass', category: 'ground', color: '#708c54', accentColor: '#5c7742', finish: 'matte', textureKind: 'grass', textureScale: 3.0 },
  { id: 'ground-lush-lawn', name: 'Lush Lawn', category: 'ground', color: '#588246', accentColor: '#456a35', finish: 'matte', textureKind: 'grass', textureScale: 3.0 },
  { id: 'ground-dry-gravel', name: 'Decomposed Granite', category: 'ground', color: '#c4b89f', accentColor: '#a89c84', finish: 'matte', textureKind: 'stone', textureScale: 1.8 },
];

export const BUILTIN_MATERIALS: Record<string, MaterialDefinition> = Object.fromEntries(
  [...PAINT_PRESETS, ...FLOOR_PRESETS, ...HARDSCAPE_PRESETS, ...GROUND_PRESETS].map((m) => [m.id, m]),
);

export const DEFAULT_CEILING_MATERIAL: MaterialDefinition = {
  id: 'ceiling-matte-white',
  name: 'Ceiling Flat White',
  category: 'paint',
  color: '#f5f4f0',
  finish: 'matte',
  textureKind: 'plaster',
};

export type DecorRoomGroup = 'living' | 'kitchen' | 'bedroom' | 'bath' | 'storage';

export interface AssetCatalogItem {
  id: string;
  name: string;
  category: 'decor' | 'foliage';
  roomGroup?: DecorRoomGroup;
  width: number;
  depth: number;
  height: number;
  defaultSnapTarget: SnapTarget;
  defaultElevationY?: number;
  /** Top resting plane relative to item base y when other items snap onto this surface */
  surfaceTopY?: number;
  defaultColor: string;
  description: string;
}

export const DECOR_CATALOG: AssetCatalogItem[] = [
  {
    id: 'sofa-modern',
    name: 'Modern Sofa',
    category: 'decor',
    roomGroup: 'living',
    width: 2.24,
    depth: 0.94,
    height: 0.82,
    defaultSnapTarget: 'floor',
    defaultColor: '#5b6770',
    description: '3-seat low-profile linen sofa',
  },
  {
    id: 'dining-table',
    name: 'Dining Table',
    category: 'decor',
    roomGroup: 'living',
    width: 1.88,
    depth: 0.96,
    height: 0.76,
    defaultSnapTarget: 'floor',
    surfaceTopY: 0.76,
    defaultColor: '#8d6748',
    description: '6-seat oak dining table + chairs',
  },
  {
    id: 'coffee-table',
    name: 'Coffee Table',
    category: 'decor',
    roomGroup: 'living',
    width: 1.24,
    depth: 0.66,
    height: 0.42,
    defaultSnapTarget: 'floor',
    surfaceTopY: 0.415,
    defaultColor: '#9b7653',
    description: 'Slatted timber coffee table',
  },
  {
    id: 'bed-queen',
    name: 'Queen Bed',
    category: 'decor',
    roomGroup: 'bedroom',
    width: 1.72,
    depth: 2.16,
    height: 1.05,
    defaultSnapTarget: 'floor',
    defaultColor: '#e6dfd3',
    description: 'Platform frame with pillows & throw',
  },
  {
    id: 'kitchen-island',
    name: 'Kitchen Island',
    category: 'decor',
    roomGroup: 'kitchen',
    width: 2.45,
    depth: 1.04,
    height: 0.92,
    defaultSnapTarget: 'floor',
    surfaceTopY: 0.923,
    defaultColor: '#485665',
    description: 'Stone-top island with 3 stools',
  },
  {
    id: 'kitchen-cab-stack',
    name: 'Upper + Lower Cabinets',
    category: 'decor',
    roomGroup: 'kitchen',
    width: 1.22,
    depth: 0.62,
    height: 2.28,
    defaultSnapTarget: 'floor',
    defaultElevationY: 0,
    surfaceTopY: 0.91,
    defaultColor: '#e8e4dc',
    description: 'Stacked base counter, backsplash & upper cabinet',
  },
  {
    id: 'kitchen-cab-lower',
    name: 'Lower Cabinet',
    category: 'decor',
    roomGroup: 'kitchen',
    width: 1.22,
    depth: 0.62,
    height: 0.91,
    defaultSnapTarget: 'floor',
    defaultElevationY: 0,
    surfaceTopY: 0.91,
    defaultColor: '#e8e4dc',
    description: 'Base drawer & double-door cabinet with counter',
  },
  {
    id: 'kitchen-cab-upper',
    name: 'Upper Wall Cabinet',
    category: 'decor',
    roomGroup: 'kitchen',
    width: 1.22,
    depth: 0.36,
    height: 0.84,
    defaultSnapTarget: 'wall',
    defaultElevationY: 1.38,
    defaultColor: '#e8e4dc',
    description: 'Wall-hung double-door cabinet',
  },
  {
    id: 'kitchen-cab-sink',
    name: 'Sink Base Cabinet',
    category: 'decor',
    roomGroup: 'kitchen',
    width: 1.22,
    depth: 0.62,
    height: 0.91,
    defaultSnapTarget: 'floor',
    defaultElevationY: 0,
    surfaceTopY: 0.91,
    defaultColor: '#e8e4dc',
    description: 'Base cabinet with double sink & faucet',
  },
  {
    id: 'kitchen-fridge',
    name: 'Refrigerator',
    category: 'decor',
    roomGroup: 'kitchen',
    width: 0.92,
    depth: 0.78,
    height: 1.8,
    defaultSnapTarget: 'floor',
    defaultElevationY: 0,
    defaultColor: '#b9c0c8',
    description: 'French-door stainless refrigerator',
  },
  {
    id: 'kitchen-range',
    name: 'Stove / Oven Range',
    category: 'decor',
    roomGroup: 'kitchen',
    width: 0.78,
    depth: 0.7,
    height: 0.96,
    defaultSnapTarget: 'floor',
    defaultElevationY: 0,
    surfaceTopY: 0.91,
    defaultColor: '#c4cbd2',
    description: '4-burner range with oven window',
  },
  {
    id: 'kitchen-dishwasher',
    name: 'Dishwasher',
    category: 'decor',
    roomGroup: 'kitchen',
    width: 0.62,
    depth: 0.62,
    height: 0.91,
    defaultSnapTarget: 'floor',
    defaultElevationY: 0,
    surfaceTopY: 0.91,
    defaultColor: '#bcc3cb',
    description: 'Under-counter stainless dishwasher',
  },
  {
    id: 'kitchen-microwave',
    name: 'Microwave',
    category: 'decor',
    roomGroup: 'kitchen',
    width: 0.54,
    depth: 0.38,
    height: 0.32,
    defaultSnapTarget: 'surface',
    defaultElevationY: 0.91,
    defaultColor: '#2d343d',
    description: 'Countertop microwave oven',
  },
  {
    id: 'kitchen-knife-block',
    name: 'Knife Block',
    category: 'decor',
    roomGroup: 'kitchen',
    width: 0.3,
    depth: 0.24,
    height: 0.28,
    defaultSnapTarget: 'surface',
    defaultElevationY: 0.91,
    defaultColor: '#9b7148',
    description: 'Hardwood knife block & board',
  },
  {
    id: 'kitchen-coffee-maker',
    name: 'Coffee Maker',
    category: 'decor',
    roomGroup: 'kitchen',
    width: 0.32,
    depth: 0.3,
    height: 0.36,
    defaultSnapTarget: 'surface',
    defaultElevationY: 0.91,
    defaultColor: '#374151',
    description: 'Countertop drip coffee brewer',
  },
  {
    id: 'accent-chair',
    name: 'Accent Chair',
    category: 'decor',
    roomGroup: 'living',
    width: 0.78,
    depth: 0.82,
    height: 0.8,
    defaultSnapTarget: 'floor',
    defaultColor: '#b96b52',
    description: 'Upholstered lounge armchair',
  },
  {
    id: 'desk-work',
    name: 'Work Desk',
    category: 'decor',
    roomGroup: 'bedroom',
    width: 1.42,
    depth: 0.68,
    height: 0.75,
    defaultSnapTarget: 'floor',
    surfaceTopY: 0.75,
    defaultColor: '#7a593f',
    description: 'Writing desk with chair',
  },
  {
    id: 'rug-area',
    name: 'Area Rug',
    category: 'decor',
    roomGroup: 'living',
    width: 2.74,
    depth: 1.98,
    height: 0.018,
    defaultSnapTarget: 'floor',
    defaultColor: '#c9bfb0',
    description: 'Low-pile woven living room rug',
  },
  {
    id: 'bath-toilet',
    name: 'Toilet',
    category: 'decor',
    roomGroup: 'bath',
    width: 0.42,
    depth: 0.7,
    height: 0.78,
    defaultSnapTarget: 'floor',
    defaultColor: '#f4f4f2',
    description: 'Compact porcelain water closet',
  },
  {
    id: 'bath-vanity',
    name: 'Bathroom Vanity',
    category: 'decor',
    roomGroup: 'bath',
    width: 1.12,
    depth: 0.54,
    height: 0.86,
    defaultSnapTarget: 'floor',
    surfaceTopY: 0.86,
    defaultColor: '#5c6b73',
    description: 'Single-sink vanity with mirror',
  },
  {
    id: 'bath-double-vanity',
    name: 'Double Vanity',
    category: 'decor',
    roomGroup: 'bath',
    width: 1.68,
    depth: 0.56,
    height: 0.86,
    defaultSnapTarget: 'floor',
    surfaceTopY: 0.86,
    defaultColor: '#8d6e53',
    description: 'Dual-basin vanity with mirror',
  },
  {
    id: 'bath-tub',
    name: 'Soaking Bathtub',
    category: 'decor',
    roomGroup: 'bath',
    width: 1.72,
    depth: 0.8,
    height: 0.58,
    defaultSnapTarget: 'floor',
    defaultColor: '#f6f6f4',
    description: 'Freestanding acrylic soaking tub',
  },
  {
    id: 'bath-shower',
    name: 'Walk-In Shower',
    category: 'decor',
    roomGroup: 'bath',
    width: 1.12,
    depth: 1.12,
    height: 2.15,
    defaultSnapTarget: 'floor',
    defaultColor: '#e2e6ea',
    description: 'Glass corner shower enclosure',
  },
  {
    id: 'storage-bookshelf',
    name: 'Tall Bookshelf',
    category: 'decor',
    roomGroup: 'storage',
    width: 1.06,
    depth: 0.36,
    height: 1.98,
    defaultSnapTarget: 'floor',
    defaultColor: '#7a593f',
    description: '5-tier open shelving unit',
  },
  {
    id: 'storage-wardrobe',
    name: 'Wardrobe Cabinet',
    category: 'decor',
    roomGroup: 'storage',
    width: 1.38,
    depth: 0.6,
    height: 2.1,
    defaultSnapTarget: 'floor',
    defaultColor: '#e5dfd5',
    description: 'Double-door closet wardrobe',
  },
  {
    id: 'storage-console',
    name: 'Sideboard / Credenza',
    category: 'decor',
    roomGroup: 'storage',
    width: 1.56,
    depth: 0.44,
    height: 0.8,
    defaultSnapTarget: 'floor',
    surfaceTopY: 0.8,
    defaultColor: '#8d6748',
    description: 'Low 3-door storage sideboard',
  },
];

export const FOLIAGE_CATALOG: AssetCatalogItem[] = [
  {
    id: 'tree-maple',
    name: 'Maple Shade Tree',
    category: 'foliage',
    width: 3.4,
    depth: 3.4,
    height: 5.2,
    defaultSnapTarget: 'floor',
    defaultColor: '#567a42',
    description: 'Broad-canopy deciduous tree',
  },
  {
    id: 'tree-cypress',
    name: 'Italian Cypress',
    category: 'foliage',
    width: 1.15,
    depth: 1.15,
    height: 4.8,
    defaultSnapTarget: 'floor',
    defaultColor: '#3f5f3c',
    description: 'Tall columnar accent evergreen',
  },
  {
    id: 'shrub-boxwood',
    name: 'Boxwood Shrub',
    category: 'foliage',
    width: 1.05,
    depth: 1.05,
    height: 0.9,
    defaultSnapTarget: 'floor',
    defaultColor: '#4e753e',
    description: 'Sculpted low evergreen hedge',
  },
  {
    id: 'planter-olive',
    name: 'Olive Planter',
    category: 'foliage',
    width: 0.85,
    depth: 0.85,
    height: 1.95,
    defaultSnapTarget: 'floor',
    defaultColor: '#7c8f73',
    description: 'Concrete pot with ornamental olive',
  },
  {
    id: 'patio-slab',
    name: 'Patio Stepping Slab',
    category: 'foliage',
    width: 1.8,
    depth: 1.2,
    height: 0.08,
    defaultSnapTarget: 'floor',
    defaultColor: '#c9c2b5',
    description: 'Precast architectural paver slab',
  },
];

export const ASSET_CATALOG_MAP: Record<string, AssetCatalogItem> = Object.fromEntries(
  [...DECOR_CATALOG, ...FOLIAGE_CATALOG].map((a) => [a.id, a]),
);

export function getAssetMeta(assetId: string): AssetCatalogItem | undefined {
  return ASSET_CATALOG_MAP[assetId];
}

export function resolveMaterial(project: ProjectData, id: string): MaterialDefinition {
  return (
    project.customMaterials[id] ??
    BUILTIN_MATERIALS[id] ??
    (id === DEFAULT_CEILING_MATERIAL.id ? DEFAULT_CEILING_MATERIAL : PAINT_PRESETS[0])
  );
}

/**
 * Returns the highest resting countertop/table top Y elevation under world (x, z),
 * or null if no surface-supporting item lies underneath.
 */
export function findSurfaceElevationAt(
  x: number,
  z: number,
  items: PlacedItem[],
  excludeId?: string,
): number | null {
  let maxTopY: number | null = null;
  for (const item of items) {
    if (item.id === excludeId) continue;
    const meta = getAssetMeta(item.assetId);
    if (meta?.surfaceTopY === undefined) continue;
    const dx = x - item.position.x;
    const dz = z - item.position.z;
    const cos = Math.cos(item.rotationY);
    const sin = Math.sin(item.rotationY);
    const lx = dx * cos - dz * sin;
    const lz = dx * sin + dz * cos;
    const halfW = meta.width * item.scale * 0.5;
    const halfD = meta.depth * item.scale * 0.5;
    if (Math.abs(lx) <= halfW && Math.abs(lz) <= halfD) {
      const topY = item.position.y + meta.surfaceTopY * item.scale;
      if (maxTopY === null || topY > maxTopY) {
        maxTopY = Number(topY.toFixed(4));
      }
    }
  }
  return maxTopY;
}
