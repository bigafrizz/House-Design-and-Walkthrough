export interface Point2D {
  x: number;
  z: number;
}

export interface Point3D {
  x: number;
  y: number;
  z: number;
}

export type UnitSystem = 'imperial' | 'metric';

export type PaintFinish = 'matte' | 'eggshell' | 'satin' | 'semi-gloss';

export type TextureKind =
  | 'solid'
  | 'plaster'
  | 'wood'
  | 'tile'
  | 'stone'
  | 'carpet'
  | 'grass'
  | 'decking'
  | 'water'
  | 'mulch'
  | 'shingle'
  | 'metal-roof';

export interface MaterialDefinition {
  id: string;
  name: string;
  category: 'paint' | 'trim' | 'floor' | 'hardscape' | 'ground' | 'roof';
  color: string;
  finish: PaintFinish;
  textureKind: TextureKind;
  textureScale?: number;
  accentColor?: string;
}

export type FloorLevel = 'main' | 'basement';
export type LevelView3D = 'all' | 'main' | 'basement';
export type StairRailingMode = 'both' | 'left' | 'right' | 'none';
export type RoofStyle = 'hip' | 'gable' | 'shed' | 'flat' | 'none';
export type RoofRidgeAxis = 'auto' | 'east-west' | 'north-south';

export interface RoofConfig {
  style: RoofStyle;
  /** Rise over 12 run (2..12, e.g. 4 = 4:12 pitch) */
  pitch: number;
  /** Eave overhang beyond exterior wall faces, in meters (default 0.4572 = 18") */
  overhang: number;
  /** Ridge orientation for gable/shed roofs */
  ridgeAxis: RoofRidgeAxis;
  /** Roof surface material ID from ROOF_PRESETS or customMaterials */
  materialId: string;
  /** Fascia/soffit trim material ID */
  fasciaColorId: string;
}

export interface Wall {
  id: string;
  start: Point2D;
  end: Point2D;
  thickness: number;
  height: number;
  interiorPaintId: string;
  exteriorPaintId: string;
  trimId: string;
  level?: FloorLevel;
}

export type OpeningType = 'door' | 'window';
export type DoorHinge = 'left' | 'right';
export type DoorSwingSide = 'in' | 'out';
export type DoorStyle = 'standard' | 'sliding' | 'garage';

export interface Opening {
  id: string;
  wallId: string;
  type: OpeningType;
  /** Distance from wall start to opening center, in meters */
  offset: number;
  width: number;
  height: number;
  sillHeight: number;
  /** Door style: standard hinged, sliding glass patio door, or overhead garage bay door */
  doorStyle?: DoorStyle;
  /** Whether a garage door is retracted open (also controls walkthrough collision) */
  doorOpen?: boolean;
  /** Which jamb the door is hinged on when viewed from wall local +Z ('in') side */
  swing?: DoorHinge;
  /** Which side of the wall the door opens toward ('in' = local +Z, 'out' = local -Z) */
  swingSide?: DoorSwingSide;
  trimId?: string;
}

export interface Room {
  id: string;
  name: string;
  polygon: Point2D[];
  floorMaterialId: string;
  ceilingMaterialId?: string;
  elevation?: number;
  level?: FloorLevel;
}

export interface Staircase {
  id: string;
  position: Point2D;
  width: number;
  length: number;
  rotationY: number;
  railings: StairRailingMode;
  topGuardrail: boolean;
  colorOverride?: string;
}

export interface Hardscape {
  id: string;
  name: string;
  polygon: Point2D[];
  materialId: string;
  elevation: number;
}

export type SnapTarget = 'floor' | 'wall' | 'surface';

export interface PlacedItem {
  id: string;
  assetId: string;
  label?: string;
  position: Point3D;
  rotationY: number;
  scale: number;
  snapTarget: SnapTarget;
  colorOverride?: string;
  level?: FloorLevel;
}

export interface ParcelBounds {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface TerrainData {
  baseElevation: number;
  groundMaterialId: string;
  /** Optional future elevation grid resolution (samples per axis) */
  resolution?: number;
  /** Optional future row-major height offsets in meters */
  heightmap?: number[];
}

export interface Landscape {
  parcelBounds: ParcelBounds;
  terrain: TerrainData;
  hardscapes: Hardscape[];
  foliage: PlacedItem[];
}

export interface ProjectSettings {
  gridSize: number;
  snapToGrid: boolean;
  /** 24-hour clock value between 5.0 and 20.0 */
  sunTime: number;
  showCeilings: boolean;
  showRoof?: boolean;
  showDimensions: boolean;
}

export interface ProjectData {
  schemaVersion: 1;
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
  units: UnitSystem;
  settings: ProjectSettings;
  customMaterials: Record<string, MaterialDefinition>;
  walls: Wall[];
  openings: Opening[];
  rooms: Room[];
  stairs?: Staircase[];
  roof?: RoofConfig;
  landscape: Landscape;
  decor: PlacedItem[];
}

export type ViewMode = '2d' | '3d' | 'walkthrough' | 'split';

export type EditorTool =
  | 'select'
  | 'wall'
  | 'door'
  | 'window'
  | 'room'
  | 'stair'
  | 'hardscape'
  | 'place-decor'
  | 'place-foliage';

export type WallSide = 'interior' | 'exterior' | 'trim';

export type SidebarTab = 'inspect' | 'decor' | 'landscape';

export type SelectionKind =
  | 'wall'
  | 'opening'
  | 'room'
  | 'stair'
  | 'hardscape'
  | 'decor'
  | 'foliage';

export interface Selection {
  kind: SelectionKind;
  id: string;
}

export interface MaterialTarget {
  kind: 'wall-side' | 'room-floor' | 'hardscape' | 'terrain';
  id?: string;
  side?: WallSide;
}
