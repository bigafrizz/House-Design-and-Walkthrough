import { create } from 'zustand';
import { findSurfaceElevationAt, getAssetMeta, resolveMaterial } from '../data/catalog';
import { createBlankProject, createSampleProject } from '../data/samplePlan';
import type {
  DoorHinge,
  DoorStyle,
  DoorSwingSide,
  EditorTool,
  FloorLevel,
  Hardscape,
  LevelView3D,
  MaterialDefinition,
  MaterialTarget,
  Opening,
  PaintFinish,
  PlacedItem,
  Point2D,
  ProjectData,
  ProjectSettings,
  RoofConfig,
  Room,
  Selection,
  SidebarTab,
  Staircase,
  UnitSystem,
  ViewMode,
  Wall,
  WallSide,
} from '../types/project';
import {
  BASEMENT_WALL_HEIGHT,
  clampOpeningToWall,
  normalizeLevel,
  wallLength,
} from '../utils/geometry';
import { DEFAULT_ROOF_CONFIG, loadFromLocalStorage, saveToLocalStorage } from '../utils/projectIO';
import { MAX_PARCEL_AREA_SQM } from '../utils/units';

const MAX_HISTORY = 50;

function makeId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

function cloneProject(project: ProjectData): ProjectData {
  return JSON.parse(JSON.stringify(project)) as ProjectData;
}

function touchProject(project: ProjectData): ProjectData {
  return { ...project, updatedAt: new Date().toISOString() };
}

function getInitialViewMode(): ViewMode {
  if (typeof window !== 'undefined' && window.innerWidth >= 1024) {
    return 'split';
  }
  return '2d';
}

function getInitialProject(): ProjectData {
  return loadFromLocalStorage() ?? createSampleProject();
}

export interface ToastMessage {
  id: number;
  text: string;
  tone: 'info' | 'success' | 'error';
}

interface ProjectStore {
  project: ProjectData;
  past: ProjectData[];
  future: ProjectData[];

  viewMode: ViewMode;
  activeLevel: FloorLevel;
  levelView3D: LevelView3D;
  activeTool: EditorTool;
  placingAssetId: string | null;
  placingRotationY: number;
  placingDoorHinge: DoorHinge;
  placingDoorStyle: DoorStyle;
  parcelFitVersion: number;
  selection: Selection | null;
  activeWallSide: WallSide;
  sidebarTab: SidebarTab;
  toast: ToastMessage | null;

  // UI controls
  setViewMode: (mode: ViewMode) => void;
  setActiveLevel: (level: FloorLevel) => void;
  setLevelView3D: (mode: LevelView3D) => void;
  setActiveTool: (tool: EditorTool, assetId?: string | null) => void;
  rotatePlacingAsset: (deltaRadians?: number) => void;
  togglePlacingDoorHinge: () => void;
  setPlacingDoorStyle: (style: DoorStyle) => void;
  setSelection: (selection: Selection | null) => void;
  setActiveWallSide: (side: WallSide) => void;
  setSidebarTab: (tab: SidebarTab) => void;
  showToast: (text: string, tone?: ToastMessage['tone']) => void;
  clearToast: () => void;

  // History
  pushHistorySnapshot: () => void;
  undo: () => void;
  redo: () => void;

  // Project settings
  setProjectName: (name: string) => void;
  setUnits: (units: UnitSystem) => void;
  updateSettings: (partial: Partial<ProjectSettings>) => void;
  updateRoof: (patch: Partial<RoofConfig>, recordHistory?: boolean) => void;

  // Walls
  addWall: (start: Point2D, end: Point2D) => Wall;
  updateWall: (id: string, patch: Partial<Wall>, recordHistory?: boolean) => void;
  updateWallEndpoints: (
    id: string,
    start: Point2D,
    end: Point2D,
    recordHistory?: boolean,
  ) => void;
  setWallLength: (id: string, lengthMeters: number) => void;
  flipWallSides: (id: string) => void;
  deleteWall: (id: string) => void;

  // Openings
  addOpening: (
    wallId: string,
    type: 'door' | 'window',
    offset: number,
    options?: { swing?: DoorHinge; swingSide?: DoorSwingSide; doorStyle?: DoorStyle },
  ) => Opening | null;
  updateOpening: (id: string, patch: Partial<Opening>, recordHistory?: boolean) => void;
  deleteOpening: (id: string) => void;

  // Rooms
  addRoom: (polygon: Point2D[], name?: string, floorMaterialId?: string) => Room;
  updateRoom: (id: string, patch: Partial<Room>) => void;
  deleteRoom: (id: string) => void;

  // Staircases
  addStaircase: (x: number, z: number, rotationY?: number) => Staircase;
  updateStaircase: (id: string, patch: Partial<Staircase>, recordHistory?: boolean) => void;
  deleteStaircase: (id: string) => void;

  // Landscape
  addHardscape: (polygon: Point2D[], name?: string, materialId?: string) => Hardscape;
  updateHardscape: (id: string, patch: Partial<Hardscape>) => void;
  deleteHardscape: (id: string) => void;
  updateParcelBounds: (widthMeters: number, depthMeters: number, triggerFit?: boolean) => void;
  updateTerrainMaterial: (materialId: string) => void;

  // Decor & Foliage
  addPlacedItem: (
    kind: 'decor' | 'foliage',
    assetId: string,
    x: number,
    z: number,
    rotationY?: number,
    y?: number,
  ) => PlacedItem;
  updatePlacedItem: (
    kind: 'decor' | 'foliage',
    id: string,
    patch: Partial<PlacedItem>,
    recordHistory?: boolean,
  ) => void;
  duplicatePlacedItem: (kind: 'decor' | 'foliage', id: string) => void;
  deletePlacedItem: (kind: 'decor' | 'foliage', id: string) => void;

  // Materials
  applyPresetMaterial: (target: MaterialTarget, materialId: string) => void;
  applyCustomColorOrFinish: (
    target: MaterialTarget,
    patch: { color?: string; finish?: PaintFinish },
  ) => void;

  // Lifecycle
  loadSamplePlan: () => void;
  newBlankProject: () => void;
  importProjectData: (data: ProjectData) => void;
  deleteSelected: () => void;
}

function assignMaterialId(
  project: ProjectData,
  target: MaterialTarget,
  materialId: string,
): ProjectData {
  if (target.kind === 'wall-side' && target.id && target.side) {
    return touchProject({
      ...project,
      walls: project.walls.map((w) => {
        if (w.id !== target.id) return w;
        if (target.side === 'interior') return { ...w, interiorPaintId: materialId };
        if (target.side === 'exterior') return { ...w, exteriorPaintId: materialId };
        return { ...w, trimId: materialId };
      }),
    });
  }
  if (target.kind === 'room-floor' && target.id) {
    return touchProject({
      ...project,
      rooms: project.rooms.map((r) =>
        r.id === target.id ? { ...r, floorMaterialId: materialId } : r,
      ),
    });
  }
  if (target.kind === 'hardscape' && target.id) {
    return touchProject({
      ...project,
      landscape: {
        ...project.landscape,
        hardscapes: project.landscape.hardscapes.map((h) =>
          h.id === target.id ? { ...h, materialId } : h,
        ),
      },
    });
  }
  if (target.kind === 'terrain') {
    return touchProject({
      ...project,
      landscape: {
        ...project.landscape,
        terrain: { ...project.landscape.terrain, groundMaterialId: materialId },
      },
    });
  }
  return project;
}

function getCurrentMaterialId(project: ProjectData, target: MaterialTarget): string {
  if (target.kind === 'wall-side' && target.id && target.side) {
    const wall = project.walls.find((w) => w.id === target.id);
    if (!wall) return 'paint-alabaster';
    if (target.side === 'interior') return wall.interiorPaintId;
    if (target.side === 'exterior') return wall.exteriorPaintId;
    return wall.trimId;
  }
  if (target.kind === 'room-floor' && target.id) {
    return (
      project.rooms.find((r) => r.id === target.id)?.floorMaterialId ?? 'floor-white-oak'
    );
  }
  if (target.kind === 'hardscape' && target.id) {
    return (
      project.landscape.hardscapes.find((h) => h.id === target.id)?.materialId ??
      'hardscape-limestone'
    );
  }
  return project.landscape.terrain.groundMaterialId;
}

function pushPast(past: ProjectData[], snapshot: ProjectData): ProjectData[] {
  const next = [...past, cloneProject(snapshot)];
  return next.length > MAX_HISTORY ? next.slice(next.length - MAX_HISTORY) : next;
}

export const useProjectStore = create<ProjectStore>((set, get) => ({
  project: getInitialProject(),
  past: [],
  future: [],

  viewMode: getInitialViewMode(),
  activeLevel: 'main',
  levelView3D: 'all',
  activeTool: 'select',
  placingAssetId: null,
  placingRotationY: 0,
  placingDoorHinge: 'left',
  placingDoorStyle: 'standard',
  parcelFitVersion: 0,
  selection: null,
  activeWallSide: 'interior',
  sidebarTab: 'inspect',
  toast: null,

  setViewMode: (mode) => set({ viewMode: mode }),

  setActiveLevel: (level) =>
    set((state) => {
      const sel = state.selection;
      let nextSel = sel;
      if (sel && sel.kind !== 'stair') {
        if (sel.kind === 'wall') {
          const w = state.project.walls.find((x) => x.id === sel.id);
          if (!w || normalizeLevel(w.level) !== level) nextSel = null;
        } else if (sel.kind === 'opening') {
          const op = state.project.openings.find((x) => x.id === sel.id);
          const w = op ? state.project.walls.find((x) => x.id === op.wallId) : undefined;
          if (!w || normalizeLevel(w.level) !== level) nextSel = null;
        } else if (sel.kind === 'room') {
          const r = state.project.rooms.find((x) => x.id === sel.id);
          if (!r || normalizeLevel(r.level) !== level) nextSel = null;
        } else if (sel.kind === 'decor') {
          const d = state.project.decor.find((x) => x.id === sel.id);
          if (!d || normalizeLevel(d.level) !== level) nextSel = null;
        } else {
          nextSel = null;
        }
      }
      return {
        activeLevel: level,
        levelView3D: level === 'basement' ? 'basement' : 'all',
        selection: nextSel,
      };
    }),

  setLevelView3D: (mode) => set({ levelView3D: mode }),

  setActiveTool: (tool, assetId = null) =>
    set((state) => ({
      activeTool: tool,
      placingAssetId: assetId,
      placingRotationY: 0,
      ...(tool === 'hardscape' || tool === 'place-foliage'
        ? { activeLevel: 'main' as const, levelView3D: 'all' as const }
        : { activeLevel: state.activeLevel }),
    })),

  rotatePlacingAsset: (deltaRadians = Math.PI / 4) =>
    set((state) => ({
      placingRotationY: (state.placingRotationY + deltaRadians) % (Math.PI * 2),
    })),

  togglePlacingDoorHinge: () =>
    set((state) => ({
      placingDoorHinge: state.placingDoorHinge === 'left' ? 'right' : 'left',
    })),

  setPlacingDoorStyle: (style) => set({ placingDoorStyle: style }),

  setSelection: (selection) =>
    set((state) => ({
      selection,
      sidebarTab: selection ? 'inspect' : state.sidebarTab,
    })),

  setActiveWallSide: (side) => set({ activeWallSide: side }),
  setSidebarTab: (tab) => set({ sidebarTab: tab }),

  showToast: (text, tone = 'info') => {
    const id = Date.now();
    set({ toast: { id, text, tone } });
  },
  clearToast: () => set({ toast: null }),

  pushHistorySnapshot: () =>
    set((state) => ({
      past: pushPast(state.past, state.project),
      future: [],
    })),

  undo: () =>
    set((state) => {
      if (state.past.length === 0) return state;
      const previous = state.past[state.past.length - 1];
      return {
        project: previous,
        past: state.past.slice(0, -1),
        future: [cloneProject(state.project), ...state.future].slice(0, MAX_HISTORY),
        selection: null,
      };
    }),

  redo: () =>
    set((state) => {
      if (state.future.length === 0) return state;
      const next = state.future[0];
      return {
        project: next,
        past: pushPast(state.past, state.project),
        future: state.future.slice(1),
        selection: null,
      };
    }),

  setProjectName: (name) =>
    set((state) => ({
      project: touchProject({ ...state.project, name }),
    })),

  setUnits: (units) =>
    set((state) => {
      const nextGrid = units === 'imperial' ? 0.1524 : 0.25;
      return {
        project: touchProject({
          ...state.project,
          units,
          settings: {
            ...state.project.settings,
            gridSize: nextGrid,
          },
        }),
      };
    }),

  updateSettings: (partial) =>
    set((state) => ({
      project: touchProject({
        ...state.project,
        settings: { ...state.project.settings, ...partial },
      }),
    })),

  updateRoof: (patch, recordHistory = true) =>
    set((state) => {
      const current = state.project.roof ?? DEFAULT_ROOF_CONFIG;
      const merged: RoofConfig = { ...current, ...patch };
      const clamped: RoofConfig = {
        ...merged,
        pitch: Math.max(1, Math.min(12, merged.pitch)),
        overhang: Math.max(0, Math.min(1.2, merged.overhang)),
      };
      return {
        past: recordHistory ? pushPast(state.past, state.project) : state.past,
        future: recordHistory ? [] : state.future,
        project: touchProject({
          ...state.project,
          roof: clamped,
        }),
      };
    }),

  addWall: (start, end) => {
    const level = get().activeLevel;
    const isBasement = level === 'basement';
    const wall: Wall = {
      id: makeId('wall'),
      start: { x: Number(start.x.toFixed(4)), z: Number(start.z.toFixed(4)) },
      end: { x: Number(end.x.toFixed(4)), z: Number(end.z.toFixed(4)) },
      thickness: isBasement ? 0.2032 : 0.1524,
      height: isBasement ? BASEMENT_WALL_HEIGHT : 2.7432,
      interiorPaintId: isBasement ? 'paint-warm-greige' : 'paint-alabaster',
      exteriorPaintId: isBasement ? 'paint-driftwood' : 'paint-swiss-coffee',
      trimId: 'paint-crisp-white',
      level,
    };
    set((state) => ({
      past: pushPast(state.past, state.project),
      future: [],
      project: touchProject({
        ...state.project,
        walls: [...state.project.walls, wall],
      }),
      selection: { kind: 'wall', id: wall.id },
    }));
    return wall;
  },

  updateWall: (id, patch, recordHistory = true) =>
    set((state) => ({
      past: recordHistory ? pushPast(state.past, state.project) : state.past,
      future: recordHistory ? [] : state.future,
      project: touchProject({
        ...state.project,
        walls: state.project.walls.map((w) => (w.id === id ? { ...w, ...patch } : w)),
      }),
    })),

  updateWallEndpoints: (id, start, end, recordHistory = false) =>
    set((state) => {
      const nextLen = Math.hypot(end.x - start.x, end.z - start.z);
      const nextWalls = state.project.walls.map((w) =>
        w.id === id ? { ...w, start: { ...start }, end: { ...end } } : w,
      );
      const nextOpenings = state.project.openings.map((o) =>
        o.wallId === id
          ? { ...o, offset: clampOpeningToWall(o.offset, o.width, nextLen) }
          : o,
      );
      return {
        past: recordHistory ? pushPast(state.past, state.project) : state.past,
        future: recordHistory ? [] : state.future,
        project: touchProject({
          ...state.project,
          walls: nextWalls,
          openings: nextOpenings,
        }),
      };
    }),

  setWallLength: (id, lengthMeters) =>
    set((state) => {
      const wall = state.project.walls.find((w) => w.id === id);
      if (!wall) return state;
      const curLen = wallLength(wall);
      if (curLen < 1e-4) return state;
      const targetLen = Math.max(0.4, Math.min(40, lengthMeters));
      const ux = (wall.end.x - wall.start.x) / curLen;
      const uz = (wall.end.z - wall.start.z) / curLen;
      const newEnd = {
        x: Number((wall.start.x + ux * targetLen).toFixed(4)),
        z: Number((wall.start.z + uz * targetLen).toFixed(4)),
      };
      return {
        past: pushPast(state.past, state.project),
        future: [],
        project: touchProject({
          ...state.project,
          walls: state.project.walls.map((w) => (w.id === id ? { ...w, end: newEnd } : w)),
          openings: state.project.openings.map((o) =>
            o.wallId === id
              ? { ...o, offset: clampOpeningToWall(o.offset, o.width, targetLen) }
              : o,
          ),
        }),
      };
    }),

  flipWallSides: (id) =>
    set((state) => ({
      past: pushPast(state.past, state.project),
      future: [],
      project: touchProject({
        ...state.project,
        walls: state.project.walls.map((w) =>
          w.id === id
            ? {
                ...w,
                interiorPaintId: w.exteriorPaintId,
                exteriorPaintId: w.interiorPaintId,
              }
            : w,
        ),
      }),
    })),

  deleteWall: (id) =>
    set((state) => ({
      past: pushPast(state.past, state.project),
      future: [],
      project: touchProject({
        ...state.project,
        walls: state.project.walls.filter((w) => w.id !== id),
        openings: state.project.openings.filter((o) => o.wallId !== id),
      }),
      selection: state.selection?.id === id ? null : state.selection,
    })),

  addOpening: (wallId, type, offset, options) => {
    const state = get();
    const wall = state.project.walls.find((w) => w.id === wallId);
    if (!wall) return null;
    const len = wallLength(wall);
    if (len < 0.6) return null;

    const doorStyle: DoorStyle | undefined =
      type === 'door' ? (options?.doorStyle ?? state.placingDoorStyle) : undefined;

    const defaultWidth =
      type === 'window'
        ? Math.min(1.524, len * 0.6)
        : doorStyle === 'garage'
          ? len >= 6.0
            ? 4.8768
            : Math.min(2.7432, len * 0.78)
          : doorStyle === 'sliding'
            ? Math.min(1.8288, len * 0.7)
            : Math.min(0.9144, len * 0.6);

    const defaultHeight =
      type === 'window'
        ? Math.min(1.2192, wall.height * 0.52)
        : doorStyle === 'garage'
          ? Math.min(2.1336, wall.height - 0.14)
          : Math.min(2.1336, wall.height - 0.12);

    const defaultSill =
      type === 'door' ? 0 : Math.min(0.9144, Math.max(0.4, wall.height - defaultHeight - 0.25));

    const opening: Opening = {
      id: makeId(type),
      wallId,
      type,
      offset: clampOpeningToWall(offset, defaultWidth, len),
      width: Number(defaultWidth.toFixed(4)),
      height: Number(defaultHeight.toFixed(4)),
      sillHeight: Number(defaultSill.toFixed(4)),
      doorStyle,
      doorOpen: doorStyle === 'garage' ? false : undefined,
      swing: type === 'door' ? (options?.swing ?? state.placingDoorHinge) : undefined,
      swingSide: type === 'door' ? (options?.swingSide ?? 'in') : undefined,
      trimId: wall.trimId,
    };

    set((prev) => ({
      past: pushPast(prev.past, prev.project),
      future: [],
      project: touchProject({
        ...prev.project,
        openings: [...prev.project.openings, opening],
      }),
      selection: { kind: 'opening', id: opening.id },
      sidebarTab: 'inspect',
    }));

    return opening;
  },

  updateOpening: (id, patch, recordHistory = true) =>
    set((state) => {
      const opening = state.project.openings.find((o) => o.id === id);
      if (!opening) return state;
      const wall = state.project.walls.find((w) => w.id === opening.wallId);
      const len = wall ? wallLength(wall) : 10;
      const maxH = wall ? wall.height - 0.08 : 2.7;

      const merged = { ...opening, ...patch };
      const width = Math.max(0.35, Math.min(merged.width, Math.max(0.35, len - 0.16)));
      const sillHeight = Math.max(0, Math.min(merged.sillHeight, maxH - 0.3));
      const height = Math.max(0.3, Math.min(merged.height, maxH - sillHeight));
      const offset = clampOpeningToWall(merged.offset, width, len);

      return {
        past: recordHistory ? pushPast(state.past, state.project) : state.past,
        future: recordHistory ? [] : state.future,
        project: touchProject({
          ...state.project,
          openings: state.project.openings.map((o) =>
            o.id === id ? { ...merged, width, height, sillHeight, offset } : o,
          ),
        }),
      };
    }),

  deleteOpening: (id) =>
    set((state) => ({
      past: pushPast(state.past, state.project),
      future: [],
      project: touchProject({
        ...state.project,
        openings: state.project.openings.filter((o) => o.id !== id),
      }),
      selection: state.selection?.id === id ? null : state.selection,
    })),

  addRoom: (polygon, name, floorMaterialId) => {
    const level = get().activeLevel;
    const isBasement = level === 'basement';
    const levelRooms = get().project.rooms.filter((r) => normalizeLevel(r.level) === level).length;
    const room: Room = {
      id: makeId('room'),
      name: name ?? (isBasement ? `Basement Room ${levelRooms + 1}` : `Room ${levelRooms + 1}`),
      polygon: polygon.map((p) => ({ x: Number(p.x.toFixed(4)), z: Number(p.z.toFixed(4)) })),
      floorMaterialId: floorMaterialId ?? (isBasement ? 'floor-concrete' : 'floor-white-oak'),
      ceilingMaterialId: 'ceiling-matte-white',
      elevation: 0,
      level,
    };
    set((state) => ({
      past: pushPast(state.past, state.project),
      future: [],
      project: touchProject({
        ...state.project,
        rooms: [...state.project.rooms, room],
      }),
      selection: { kind: 'room', id: room.id },
      activeTool: 'select',
      sidebarTab: 'inspect',
    }));
    return room;
  },

  updateRoom: (id, patch) =>
    set((state) => ({
      past: pushPast(state.past, state.project),
      future: [],
      project: touchProject({
        ...state.project,
        rooms: state.project.rooms.map((r) => (r.id === id ? { ...r, ...patch } : r)),
      }),
    })),

  deleteRoom: (id) =>
    set((state) => ({
      past: pushPast(state.past, state.project),
      future: [],
      project: touchProject({
        ...state.project,
        rooms: state.project.rooms.filter((r) => r.id !== id),
      }),
      selection: state.selection?.id === id ? null : state.selection,
    })),

  addStaircase: (x, z, rotationY = 0) => {
    const stair: Staircase = {
      id: makeId('stair'),
      position: { x: Number(x.toFixed(4)), z: Number(z.toFixed(4)) },
      width: 1.0668,
      length: 3.3528,
      rotationY,
      railings: 'both',
      topGuardrail: true,
    };
    set((state) => ({
      past: pushPast(state.past, state.project),
      future: [],
      project: touchProject({
        ...state.project,
        stairs: [...(state.project.stairs ?? []), stair],
      }),
      selection: { kind: 'stair', id: stair.id },
      sidebarTab: 'inspect',
    }));
    return stair;
  },

  updateStaircase: (id, patch, recordHistory = true) =>
    set((state) => ({
      past: recordHistory ? pushPast(state.past, state.project) : state.past,
      future: recordHistory ? [] : state.future,
      project: touchProject({
        ...state.project,
        stairs: (state.project.stairs ?? []).map((st) => {
          if (st.id !== id) return st;
          const merged = { ...st, ...patch };
          return {
            ...merged,
            width: Math.max(0.7, Math.min(2.4, merged.width)),
            length: Math.max(2.0, Math.min(5.5, merged.length)),
          };
        }),
      }),
    })),

  deleteStaircase: (id) =>
    set((state) => ({
      past: pushPast(state.past, state.project),
      future: [],
      project: touchProject({
        ...state.project,
        stairs: (state.project.stairs ?? []).filter((st) => st.id !== id),
      }),
      selection: state.selection?.id === id ? null : state.selection,
    })),

  addHardscape: (polygon, name, materialId = 'hardscape-limestone') => {
    const count = get().project.landscape.hardscapes.length + 1;
    const hs: Hardscape = {
      id: makeId('hardscape'),
      name: name ?? `Patio ${count}`,
      polygon: polygon.map((p) => ({ x: Number(p.x.toFixed(4)), z: Number(p.z.toFixed(4)) })),
      materialId,
      elevation: -0.04,
    };
    set((state) => ({
      past: pushPast(state.past, state.project),
      future: [],
      project: touchProject({
        ...state.project,
        landscape: {
          ...state.project.landscape,
          hardscapes: [...state.project.landscape.hardscapes, hs],
        },
      }),
      selection: { kind: 'hardscape', id: hs.id },
      activeTool: 'select',
      sidebarTab: 'inspect',
    }));
    return hs;
  },

  updateHardscape: (id, patch) =>
    set((state) => ({
      past: pushPast(state.past, state.project),
      future: [],
      project: touchProject({
        ...state.project,
        landscape: {
          ...state.project.landscape,
          hardscapes: state.project.landscape.hardscapes.map((h) =>
            h.id === id ? { ...h, ...patch } : h,
          ),
        },
      }),
    })),

  deleteHardscape: (id) =>
    set((state) => ({
      past: pushPast(state.past, state.project),
      future: [],
      project: touchProject({
        ...state.project,
        landscape: {
          ...state.project.landscape,
          hardscapes: state.project.landscape.hardscapes.filter((h) => h.id !== id),
        },
      }),
      selection: state.selection?.id === id ? null : state.selection,
    })),

  updateParcelBounds: (widthMeters, depthMeters, triggerFit = false) =>
    set((state) => {
      let w = Math.max(6, Math.min(320, widthMeters));
      let d = Math.max(6, Math.min(320, depthMeters));
      let toast = state.toast;
      if (w * d > MAX_PARCEL_AREA_SQM) {
        const scale = Math.sqrt(MAX_PARCEL_AREA_SQM / (w * d));
        w = Number((w * scale).toFixed(2));
        d = Number((d * scale).toFixed(2));
        toast = { id: Date.now(), text: 'Parcel capped at 5.00 acres maximum', tone: 'info' };
      }
      const halfW = w * 0.5;
      const halfD = d * 0.5;
      return {
        past: pushPast(state.past, state.project),
        future: [],
        parcelFitVersion: triggerFit ? state.parcelFitVersion + 1 : state.parcelFitVersion,
        toast,
        project: touchProject({
          ...state.project,
          landscape: {
            ...state.project.landscape,
            parcelBounds: {
              minX: Number((-halfW).toFixed(3)),
              maxX: Number(halfW.toFixed(3)),
              minZ: Number((-halfD).toFixed(3)),
              maxZ: Number(halfD.toFixed(3)),
            },
          },
        }),
      };
    }),

  updateTerrainMaterial: (materialId) =>
    set((state) => ({
      past: pushPast(state.past, state.project),
      future: [],
      project: touchProject({
        ...state.project,
        landscape: {
          ...state.project.landscape,
          terrain: { ...state.project.landscape.terrain, groundMaterialId: materialId },
        },
      }),
    })),

  addPlacedItem: (kind, assetId, x, z, rotationY = 0, y) => {
    const meta = getAssetMeta(assetId);
    const level: FloorLevel = kind === 'decor' ? get().activeLevel : 'main';
    const resolvedY =
      y !== undefined
        ? y
        : meta?.defaultSnapTarget === 'surface'
          ? (findSurfaceElevationAt(x, z, get().project.decor, undefined, level) ??
            meta.defaultElevationY ??
            0.91)
          : (meta?.defaultElevationY ?? 0);
    const item: PlacedItem = {
      id: makeId(kind === 'decor' ? 'dec' : 'fol'),
      assetId,
      label: meta?.name,
      position: {
        x: Number(x.toFixed(4)),
        y: Number(resolvedY.toFixed(4)),
        z: Number(z.toFixed(4)),
      },
      rotationY,
      scale: 1,
      snapTarget: meta?.defaultSnapTarget ?? 'floor',
      level,
    };
    set((state) => ({
      past: pushPast(state.past, state.project),
      future: [],
      project:
        kind === 'decor'
          ? touchProject({ ...state.project, decor: [...state.project.decor, item] })
          : touchProject({
              ...state.project,
              landscape: {
                ...state.project.landscape,
                foliage: [...state.project.landscape.foliage, item],
              },
            }),
      selection: { kind, id: item.id },
      sidebarTab: 'inspect',
    }));
    return item;
  },

  updatePlacedItem: (kind, id, patch, recordHistory = true) =>
    set((state) => {
      const updateList = (list: PlacedItem[]) =>
        list.map((item) => (item.id === id ? { ...item, ...patch } : item));
      return {
        past: recordHistory ? pushPast(state.past, state.project) : state.past,
        future: recordHistory ? [] : state.future,
        project:
          kind === 'decor'
            ? touchProject({ ...state.project, decor: updateList(state.project.decor) })
            : touchProject({
                ...state.project,
                landscape: {
                  ...state.project.landscape,
                  foliage: updateList(state.project.landscape.foliage),
                },
              }),
      };
    }),

  duplicatePlacedItem: (kind, id) =>
    set((state) => {
      const sourceList = kind === 'decor' ? state.project.decor : state.project.landscape.foliage;
      const source = sourceList.find((item) => item.id === id);
      if (!source) return state;
      const clone: PlacedItem = {
        ...source,
        id: makeId(kind === 'decor' ? 'dec' : 'fol'),
        position: {
          x: Number((source.position.x + 0.9).toFixed(4)),
          y: source.position.y,
          z: Number((source.position.z + 0.9).toFixed(4)),
        },
      };
      return {
        past: pushPast(state.past, state.project),
        future: [],
        project:
          kind === 'decor'
            ? touchProject({ ...state.project, decor: [...state.project.decor, clone] })
            : touchProject({
                ...state.project,
                landscape: {
                  ...state.project.landscape,
                  foliage: [...state.project.landscape.foliage, clone],
                },
              }),
        selection: { kind, id: clone.id },
      };
    }),

  deletePlacedItem: (kind, id) =>
    set((state) => ({
      past: pushPast(state.past, state.project),
      future: [],
      project:
        kind === 'decor'
          ? touchProject({
              ...state.project,
              decor: state.project.decor.filter((item) => item.id !== id),
            })
          : touchProject({
              ...state.project,
              landscape: {
                ...state.project.landscape,
                foliage: state.project.landscape.foliage.filter((item) => item.id !== id),
              },
            }),
      selection: state.selection?.id === id ? null : state.selection,
    })),

  applyPresetMaterial: (target, materialId) =>
    set((state) => ({
      past: pushPast(state.past, state.project),
      future: [],
      project: assignMaterialId(state.project, target, materialId),
    })),

  applyCustomColorOrFinish: (target, patch) =>
    set((state) => {
      const currentId = getCurrentMaterialId(state.project, target);
      const base = resolveMaterial(state.project, currentId);
      const isExistingCustom = Boolean(state.project.customMaterials[currentId]);
      const nextColor = patch.color ?? base.color;
      const nextFinish = patch.finish ?? base.finish;

      const customId = isExistingCustom ? currentId : makeId('custom-mat');
      const customDef: MaterialDefinition = {
        ...base,
        id: customId,
        name: `${nextColor.toUpperCase()} (${nextFinish})`,
        color: nextColor,
        finish: nextFinish,
      };

      const withCustom: ProjectData = {
        ...state.project,
        customMaterials: {
          ...state.project.customMaterials,
          [customId]: customDef,
        },
      };

      return {
        past: isExistingCustom ? state.past : pushPast(state.past, state.project),
        future: [],
        project: assignMaterialId(withCustom, target, customId),
      };
    }),

  loadSamplePlan: () =>
    set((state) => ({
      past: pushPast(state.past, state.project),
      future: [],
      project: createSampleProject(),
      activeLevel: 'main',
      levelView3D: 'all',
      selection: null,
      activeTool: 'select',
      placingAssetId: null,
    })),

  newBlankProject: () =>
    set((state) => ({
      past: pushPast(state.past, state.project),
      future: [],
      project: createBlankProject(),
      activeLevel: 'main',
      levelView3D: 'all',
      selection: null,
      activeTool: 'wall',
      placingAssetId: null,
    })),

  importProjectData: (data) =>
    set((state) => ({
      past: pushPast(state.past, state.project),
      future: [],
      project: data,
      activeLevel: 'main',
      levelView3D: 'all',
      selection: null,
      activeTool: 'select',
      placingAssetId: null,
    })),

  deleteSelected: () => {
    const state = get();
    const sel = state.selection;
    if (!sel) return;
    if (sel.kind === 'wall') state.deleteWall(sel.id);
    else if (sel.kind === 'opening') state.deleteOpening(sel.id);
    else if (sel.kind === 'room') state.deleteRoom(sel.id);
    else if (sel.kind === 'stair') state.deleteStaircase(sel.id);
    else if (sel.kind === 'hardscape') state.deleteHardscape(sel.id);
    else state.deletePlacedItem(sel.kind, sel.id);
  },
}));

// Debounced auto-save to localStorage
let saveTimer: ReturnType<typeof setTimeout> | null = null;
useProjectStore.subscribe((state, prevState) => {
  if (state.project !== prevState.project) {
    if (saveTimer !== null) clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      saveToLocalStorage(state.project);
      saveTimer = null;
    }, 300);
  }
});
