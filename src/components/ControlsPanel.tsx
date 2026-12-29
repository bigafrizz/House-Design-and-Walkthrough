import React, { useState } from 'react';
import {
  Armchair,
  ArrowLeftRight,
  Check,
  Copy,
  Hexagon,
  Home,
  Paintbrush,
  RotateCw,
  SlidersHorizontal,
  Sun,
  Trash2,
  Trees,
  X,
} from 'lucide-react';
import {
  DECOR_CATALOG,
  FINISH_OPTIONS,
  FINISH_ROUGHNESS,
  FLOOR_PRESETS,
  FOLIAGE_CATALOG,
  GROUND_PRESETS,
  HARDSCAPE_PRESETS,
  PAINT_PRESETS,
  ROOF_PRESETS,
  type DecorRoomGroup,
  type LandscapeGroup,
  findSurfaceElevationAt,
  getAssetMeta,
  resolveMaterial,
} from '../data/catalog';
import { useProjectStore } from '../state/useProjectStore';
import type {
  DoorStyle,
  MaterialDefinition,
  MaterialTarget,
  PaintFinish,
  RoofRidgeAxis,
  RoofStyle,
  SnapTarget,
  StairRailingMode,
  WallSide,
} from '../types/project';
import { normalizeLevel, polygonArea, wallLength } from '../utils/geometry';
import { DEFAULT_ROOF_CONFIG } from '../utils/projectIO';
import {
  LOT_SIZE_PRESETS,
  formatArea,
  formatLength,
  formatLotArea,
  formatShortLength,
  formatSunTime,
  fromDisplayValue,
  getLengthUnitLabel,
  toDisplayValue,
} from '../utils/units';

interface SwatchPickerProps {
  presets: MaterialDefinition[];
  currentMaterial: MaterialDefinition;
  onSelectPreset: (id: string) => void;
  onCustomChange: (patch: { color?: string; finish?: PaintFinish }) => void;
  label: string;
}

const MaterialEditor: React.FC<SwatchPickerProps> = ({
  presets,
  currentMaterial,
  onSelectPreset,
  onCustomChange,
  label,
}) => {
  return (
    <div className="space-y-2.5 rounded-lg border border-studio-border bg-studio-card p-3">
      <div className="flex items-center justify-between">
        <span className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-studio-muted">
          <Paintbrush className="h-3.5 w-3.5 text-blueprint-400" />
          {label}
        </span>
        <span className="font-mono text-[10px] text-studio-muted">
          R {FINISH_ROUGHNESS[currentMaterial.finish].toFixed(2)}
        </span>
      </div>

      {/* Preset swatches */}
      <div className="grid grid-cols-7 gap-1.5">
        {presets.map((preset) => {
          const active = currentMaterial.id === preset.id;
          return (
            <button
              key={preset.id}
              type="button"
              title={`${preset.name} (${preset.finish})`}
              onClick={() => onSelectPreset(preset.id)}
              className={`relative h-7 w-full rounded-md border transition-transform hover:scale-105 ${
                active ? 'border-blueprint-400 ring-1 ring-blueprint-400' : 'border-white/15'
              }`}
              style={{ backgroundColor: preset.color }}
            >
              {active && (
                <Check className="mx-auto h-3 w-3 text-slate-900 drop-shadow-[0_0_2px_rgba(255,255,255,0.9)]" />
              )}
            </button>
          );
        })}
      </div>

      {/* Active name & hex color picker */}
      <div className="flex items-center gap-2">
        <input
          type="color"
          value={currentMaterial.color}
          onChange={(e) => onCustomChange({ color: e.target.value })}
          aria-label="Custom Hex Color"
          className="h-7 w-9 cursor-pointer rounded border border-studio-border bg-transparent p-0"
        />
        <div className="min-w-0 flex-1">
          <div className="truncate text-xs font-medium text-studio-text">
            {currentMaterial.name}
          </div>
          <div className="font-mono text-[10px] uppercase text-studio-muted">
            {currentMaterial.color}
          </div>
        </div>
      </div>

      {/* Finish selector */}
      <div className="grid grid-cols-4 gap-1">
        {FINISH_OPTIONS.map((opt) => {
          const active = currentMaterial.finish === opt.value;
          return (
            <button
              key={opt.value}
              type="button"
              onClick={() => onCustomChange({ finish: opt.value })}
              className={`rounded-md px-1 py-1 text-[10px] font-medium transition-colors ${
                active
                  ? 'bg-blueprint-500 text-white'
                  : 'bg-studio-panel text-studio-muted hover:bg-studio-hover hover:text-studio-text'
              }`}
            >
              {opt.label}
            </button>
          );
        })}
      </div>
    </div>
  );
};

interface NumberFieldProps {
  label: string;
  value: number;
  unitLabel?: string;
  step?: number;
  min?: number;
  max?: number;
  onChange: (value: number) => void;
}

const NumberField: React.FC<NumberFieldProps> = ({
  label,
  value,
  unitLabel,
  step = 0.25,
  min,
  max,
  onChange,
}) => (
  <label className="block space-y-1">
    <span className="flex items-center justify-between text-[10px] font-medium uppercase tracking-wider text-studio-muted">
      <span>{label}</span>
      {unitLabel && <span className="font-mono text-studio-muted/80">{unitLabel}</span>}
    </span>
    <input
      type="number"
      step={step}
      min={min}
      max={max}
      value={value}
      onChange={(e) => {
        const parsed = parseFloat(e.target.value);
        if (Number.isFinite(parsed)) onChange(parsed);
      }}
      className="studio-input w-full rounded-md border border-studio-border bg-studio-panel px-2 py-1.5 font-mono text-xs text-studio-text outline-none transition-colors focus:border-blueprint-500"
    />
  </label>
);

export const ControlsPanel: React.FC = () => {
  const project = useProjectStore((s) => s.project);
  const viewMode = useProjectStore((s) => s.viewMode);
  const activeLevel = useProjectStore((s) => s.activeLevel);
  const selection = useProjectStore((s) => s.selection);
  const activeTool = useProjectStore((s) => s.activeTool);
  const placingAssetId = useProjectStore((s) => s.placingAssetId);
  const activeWallSide = useProjectStore((s) => s.activeWallSide);
  const sidebarTab = useProjectStore((s) => s.sidebarTab);

  const setActiveLevel = useProjectStore((s) => s.setActiveLevel);
  const setSidebarTab = useProjectStore((s) => s.setSidebarTab);
  const setActiveWallSide = useProjectStore((s) => s.setActiveWallSide);
  const setActiveTool = useProjectStore((s) => s.setActiveTool);
  const updateSettings = useProjectStore((s) => s.updateSettings);
  const updateWall = useProjectStore((s) => s.updateWall);
  const setWallLength = useProjectStore((s) => s.setWallLength);
  const flipWallSides = useProjectStore((s) => s.flipWallSides);
  const deleteWall = useProjectStore((s) => s.deleteWall);
  const updateOpening = useProjectStore((s) => s.updateOpening);
  const deleteOpening = useProjectStore((s) => s.deleteOpening);
  const updateRoom = useProjectStore((s) => s.updateRoom);
  const deleteRoom = useProjectStore((s) => s.deleteRoom);
  const updateStaircase = useProjectStore((s) => s.updateStaircase);
  const deleteStaircase = useProjectStore((s) => s.deleteStaircase);
  const updateHardscape = useProjectStore((s) => s.updateHardscape);
  const deleteHardscape = useProjectStore((s) => s.deleteHardscape);
  const updateParcelBounds = useProjectStore((s) => s.updateParcelBounds);
  const updateTerrainMaterial = useProjectStore((s) => s.updateTerrainMaterial);
  const addPlacedItem = useProjectStore((s) => s.addPlacedItem);
  const updatePlacedItem = useProjectStore((s) => s.updatePlacedItem);
  const duplicatePlacedItem = useProjectStore((s) => s.duplicatePlacedItem);
  const deletePlacedItem = useProjectStore((s) => s.deletePlacedItem);
  const applyPresetMaterial = useProjectStore((s) => s.applyPresetMaterial);
  const applyCustomColorOrFinish = useProjectStore((s) => s.applyCustomColorOrFinish);
  const updateRoof = useProjectStore((s) => s.updateRoof);
  const showToast = useProjectStore((s) => s.showToast);

  const roof = project.roof ?? DEFAULT_ROOF_CONFIG;
  const unitLabel = getLengthUnitLabel(project.units);
  const [decorGroup, setDecorGroup] = useState<'all' | DecorRoomGroup>('all');
  const [landscapeGroup, setLandscapeGroup] = useState<'all' | LandscapeGroup>('all');
  const [decorQuery, setDecorQuery] = useState('');
  const [landscapeQuery, setLandscapeQuery] = useState('');

  const selectedWall =
    selection?.kind === 'wall' ? project.walls.find((w) => w.id === selection.id) : undefined;
  const selectedOpening =
    selection?.kind === 'opening'
      ? project.openings.find((o) => o.id === selection.id)
      : undefined;
  const selectedRoom =
    selection?.kind === 'room' ? project.rooms.find((r) => r.id === selection.id) : undefined;
  const selectedStair =
    selection?.kind === 'stair'
      ? (project.stairs ?? []).find((st) => st.id === selection.id)
      : undefined;
  const selectedHardscape =
    selection?.kind === 'hardscape'
      ? project.landscape.hardscapes.find((h) => h.id === selection.id)
      : undefined;
  const selectedItem =
    selection?.kind === 'decor'
      ? project.decor.find((d) => d.id === selection.id)
      : selection?.kind === 'foliage'
        ? project.landscape.foliage.find((f) => f.id === selection.id)
        : undefined;

  const mainAreaSqM = project.rooms
    .filter((r) => normalizeLevel(r.level) === 'main')
    .reduce((sum, r) => sum + polygonArea(r.polygon), 0);
  const basementAreaSqM = project.rooms
    .filter((r) => normalizeLevel(r.level) === 'basement')
    .reduce((sum, r) => sum + polygonArea(r.polygon), 0);
  const parcelW = project.landscape.parcelBounds.maxX - project.landscape.parcelBounds.minX;
  const parcelD = project.landscape.parcelBounds.maxZ - project.landscape.parcelBounds.minZ;

  const handleCatalogPick = (kind: 'decor' | 'foliage', assetId: string) => {
    // In 3D-only / walkthrough mode drop immediately near center or edge; in 2D/split arm placement ghost
    if (viewMode === '3d' || viewMode === 'walkthrough') {
      const x = kind === 'decor' ? 0 : 8;
      const z = kind === 'decor' ? 0 : 6;
      addPlacedItem(kind, assetId, x, z, 0);
      showToast(`Added ${getAssetMeta(assetId)?.name ?? 'item'} — switch to 2D to position precisely`, 'info');
    } else {
      setActiveTool(kind === 'decor' ? 'place-decor' : 'place-foliage', assetId);
    }
  };

  return (
    <aside className="flex h-full w-[304px] shrink-0 flex-col border-l border-studio-border bg-studio-panel">
      {/* Sidebar Tabs */}
      <div className="grid shrink-0 grid-cols-3 border-b border-studio-border bg-studio-bar/60 p-1">
        {(
          [
            { id: 'inspect', label: 'Inspect', icon: <SlidersHorizontal className="h-3.5 w-3.5" /> },
            { id: 'decor', label: 'Decor', icon: <Armchair className="h-3.5 w-3.5" /> },
            { id: 'landscape', label: 'Landscape', icon: <Trees className="h-3.5 w-3.5" /> },
          ] as const
        ).map((tab) => {
          const active = sidebarTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSidebarTab(tab.id)}
              className={`flex items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-medium transition-colors ${
                active
                  ? 'bg-studio-card text-studio-text shadow-sm'
                  : 'text-studio-muted hover:text-studio-text'
              }`}
            >
              {tab.icon}
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Scrollable Body */}
      <div className="studio-scroll flex-1 space-y-3 overflow-y-auto p-3">
        {/* === INSPECT TAB === */}
        {sidebarTab === 'inspect' && (
          <>
            {/* Selected Wall */}
            {selectedWall && (() => {
              const len = wallLength(selectedWall);
              const sideMatId =
                activeWallSide === 'interior'
                  ? selectedWall.interiorPaintId
                  : activeWallSide === 'exterior'
                    ? selectedWall.exteriorPaintId
                    : selectedWall.trimId;
              const activeMat = resolveMaterial(project, sideMatId);
              const target: MaterialTarget = {
                kind: 'wall-side',
                id: selectedWall.id,
                side: activeWallSide,
              };
              const wallOpeningsCount = project.openings.filter(
                (o) => o.wallId === selectedWall.id,
              ).length;

              return (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="flex items-center gap-1.5">
                        <h2 className="text-sm font-semibold text-studio-text">Selected Wall</h2>
                        <span className="rounded bg-studio-panel px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-studio-muted">
                          {normalizeLevel(selectedWall.level) === 'basement' ? 'Basement' : 'Main'}
                        </span>
                      </div>
                      <p className="text-[11px] text-studio-muted">
                        {formatLength(len, project.units)} · {wallOpeningsCount}{' '}
                        {wallOpeningsCount === 1 ? 'opening' : 'openings'}
                      </p>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        title="Flip Interior / Exterior Paint"
                        onClick={() => flipWallSides(selectedWall.id)}
                        className="rounded-md border border-studio-border bg-studio-card p-1.5 text-studio-muted hover:text-studio-text"
                      >
                        <ArrowLeftRight className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        title="Delete Wall"
                        onClick={() => deleteWall(selectedWall.id)}
                        className="rounded-md border border-red-500/30 bg-red-500/10 p-1.5 text-red-400 hover:bg-red-500/20"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Dimensions */}
                  <div className="grid grid-cols-3 gap-2 rounded-lg border border-studio-border bg-studio-card p-3">
                    <NumberField
                      label="Length"
                      unitLabel={unitLabel}
                      min={1}
                      value={toDisplayValue(len, project.units)}
                      onChange={(v) => setWallLength(selectedWall.id, fromDisplayValue(v, project.units))}
                    />
                    <NumberField
                      label="Height"
                      unitLabel={unitLabel}
                      min={1}
                      max={20}
                      value={toDisplayValue(selectedWall.height, project.units)}
                      onChange={(v) =>
                        updateWall(selectedWall.id, {
                          height: Math.max(1.2, Math.min(8, fromDisplayValue(v, project.units))),
                        })
                      }
                    />
                    <NumberField
                      label="Thick"
                      unitLabel={unitLabel}
                      step={0.05}
                      min={0.1}
                      value={toDisplayValue(selectedWall.thickness, project.units)}
                      onChange={(v) =>
                        updateWall(selectedWall.id, {
                          thickness: Math.max(0.06, Math.min(0.8, fromDisplayValue(v, project.units))),
                        })
                      }
                    />
                  </div>

                  {/* Side selector */}
                  <div className="grid grid-cols-3 gap-1 rounded-lg border border-studio-border bg-studio-bar/60 p-1">
                    {(['interior', 'exterior', 'trim'] as WallSide[]).map((side) => (
                      <button
                        key={side}
                        type="button"
                        onClick={() => setActiveWallSide(side)}
                        className={`rounded-md py-1 text-[11px] font-medium capitalize transition-colors ${
                          activeWallSide === side
                            ? 'bg-blueprint-500 text-white'
                            : 'text-studio-muted hover:text-studio-text'
                        }`}
                      >
                        {side}
                      </button>
                    ))}
                  </div>

                  <MaterialEditor
                    label={`${activeWallSide} Paint & Finish`}
                    presets={PAINT_PRESETS}
                    currentMaterial={activeMat}
                    onSelectPreset={(id) => applyPresetMaterial(target, id)}
                    onCustomChange={(patch) => applyCustomColorOrFinish(target, patch)}
                  />
                </div>
              );
            })()}

            {/* Selected Opening */}
            {selectedOpening && (() => {
              const parentWall = project.walls.find((w) => w.id === selectedOpening.wallId);
              const parentLen = parentWall ? wallLength(parentWall) : 6;
              return (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <h2 className="text-sm font-semibold capitalize text-studio-text">
                        {selectedOpening.type} Opening
                      </h2>
                      <p className="text-[11px] text-studio-muted">
                        {formatLength(selectedOpening.width, project.units)} ×{' '}
                        {formatLength(selectedOpening.height, project.units)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => deleteOpening(selectedOpening.id)}
                      className="rounded-md border border-red-500/30 bg-red-500/10 p-1.5 text-red-400 hover:bg-red-500/20"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  {/* Type toggle */}
                  <div className="grid grid-cols-2 gap-1 rounded-lg border border-studio-border bg-studio-bar/60 p-1">
                    {(['door', 'window'] as const).map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() =>
                          updateOpening(selectedOpening.id, {
                            type: t,
                            sillHeight: t === 'door' ? 0 : 0.9144,
                            height: t === 'door' ? 2.1336 : 1.2192,
                          })
                        }
                        className={`rounded-md py-1 text-xs font-medium capitalize ${
                          selectedOpening.type === t
                            ? 'bg-blueprint-500 text-white'
                            : 'text-studio-muted hover:text-studio-text'
                        }`}
                      >
                        {t}
                      </button>
                    ))}
                  </div>

                  <div className="grid grid-cols-2 gap-2 rounded-lg border border-studio-border bg-studio-card p-3">
                    <NumberField
                      label="Width"
                      unitLabel={unitLabel}
                      value={toDisplayValue(selectedOpening.width, project.units)}
                      onChange={(v) =>
                        updateOpening(selectedOpening.id, {
                          width: fromDisplayValue(v, project.units),
                        })
                      }
                    />
                    <NumberField
                      label="Height"
                      unitLabel={unitLabel}
                      value={toDisplayValue(selectedOpening.height, project.units)}
                      onChange={(v) =>
                        updateOpening(selectedOpening.id, {
                          height: fromDisplayValue(v, project.units),
                        })
                      }
                    />
                    <NumberField
                      label="Sill Ht"
                      unitLabel={unitLabel}
                      value={toDisplayValue(selectedOpening.sillHeight, project.units)}
                      onChange={(v) =>
                        updateOpening(selectedOpening.id, {
                          sillHeight: fromDisplayValue(v, project.units),
                        })
                      }
                    />
                    <NumberField
                      label="Offset"
                      unitLabel={unitLabel}
                      value={toDisplayValue(selectedOpening.offset, project.units)}
                      onChange={(v) =>
                        updateOpening(selectedOpening.id, {
                          offset: fromDisplayValue(v, project.units),
                        })
                      }
                    />
                  </div>

                  {/* Slide along wall */}
                  <div className="space-y-1.5 rounded-lg border border-studio-border bg-studio-card p-3">
                    <div className="flex justify-between text-[10px] font-medium uppercase tracking-wider text-studio-muted">
                      <span>Slide Along Wall</span>
                      <span className="font-mono text-studio-text">
                        {formatLength(selectedOpening.offset, project.units)}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0.25}
                      max={Math.max(0.5, parentLen - 0.25)}
                      step={0.05}
                      value={selectedOpening.offset}
                      onChange={(e) =>
                        updateOpening(selectedOpening.id, { offset: parseFloat(e.target.value) }, false)
                      }
                      className="studio-range w-full"
                    />
                  </div>

                  {selectedOpening.type === 'door' && (() => {
                    const doorStyle: DoorStyle = selectedOpening.doorStyle ?? 'standard';
                    return (
                      <div className="space-y-2 rounded-lg border border-studio-border bg-studio-card p-3">
                        <div className="space-y-1">
                          <span className="text-[10px] font-medium uppercase tracking-wider text-studio-muted">
                            Door Style
                          </span>
                          <div className="grid grid-cols-3 gap-1 rounded-md border border-studio-border bg-studio-panel p-0.5">
                            {(
                              [
                                { value: 'standard', label: 'Standard' },
                                { value: 'sliding', label: 'Sliding' },
                                { value: 'garage', label: 'Garage' },
                              ] as const
                            ).map((opt) => (
                              <button
                                key={opt.value}
                                type="button"
                                onClick={() =>
                                  updateOpening(
                                    selectedOpening.id,
                                    opt.value === 'sliding'
                                      ? { doorStyle: 'sliding', width: 1.8288 }
                                      : opt.value === 'garage'
                                        ? {
                                            doorStyle: 'garage',
                                            width: parentLen >= 6 ? 4.8768 : 2.7432,
                                            doorOpen: false,
                                          }
                                        : { doorStyle: 'standard', width: 0.9144 },
                                  )
                                }
                                className={`rounded py-1 text-[11px] font-medium transition-colors ${
                                  doorStyle === opt.value
                                    ? 'bg-blueprint-500 text-white'
                                    : 'text-studio-muted hover:text-studio-text'
                                }`}
                              >
                                {opt.label}
                              </button>
                            ))}
                          </div>
                        </div>

                        {doorStyle === 'garage' && (
                          <>
                            <div className="space-y-1">
                              <span className="text-[10px] font-medium uppercase tracking-wider text-studio-muted">
                                Garage Width Preset
                              </span>
                              <div className="grid grid-cols-2 gap-1 rounded-md border border-studio-border bg-studio-panel p-0.5">
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateOpening(selectedOpening.id, { width: 2.7432 })
                                  }
                                  className={`rounded py-1 text-xs font-medium transition-colors ${
                                    Math.abs(selectedOpening.width - 2.7432) < 0.25
                                      ? 'bg-blueprint-500 text-white'
                                      : 'text-studio-muted hover:text-studio-text'
                                  }`}
                                >
                                  Single 9&apos;
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateOpening(selectedOpening.id, { width: 4.8768 })
                                  }
                                  className={`rounded py-1 text-xs font-medium transition-colors ${
                                    Math.abs(selectedOpening.width - 4.8768) < 0.25
                                      ? 'bg-blueprint-500 text-white'
                                      : 'text-studio-muted hover:text-studio-text'
                                  }`}
                                >
                                  Double 16&apos;
                                </button>
                              </div>
                            </div>
                            <div className="space-y-1">
                              <span className="text-[10px] font-medium uppercase tracking-wider text-studio-muted">
                                Garage Door State
                              </span>
                              <div className="grid grid-cols-2 gap-1 rounded-md border border-studio-border bg-studio-panel p-0.5">
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateOpening(selectedOpening.id, { doorOpen: false })
                                  }
                                  className={`rounded py-1 text-xs font-medium transition-colors ${
                                    !selectedOpening.doorOpen
                                      ? 'bg-blueprint-500 text-white'
                                      : 'text-studio-muted hover:text-studio-text'
                                  }`}
                                >
                                  Door Closed
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateOpening(selectedOpening.id, { doorOpen: true })
                                  }
                                  className={`rounded py-1 text-xs font-medium transition-colors ${
                                    selectedOpening.doorOpen
                                      ? 'bg-blueprint-500 text-white'
                                      : 'text-studio-muted hover:text-studio-text'
                                  }`}
                                >
                                  Door Open
                                </button>
                              </div>
                            </div>
                            <div className="space-y-1">
                              <span className="text-[10px] font-medium uppercase tracking-wider text-studio-muted">
                                Overhead Rail Side
                              </span>
                              <div className="grid grid-cols-2 gap-1 rounded-md border border-studio-border bg-studio-panel p-0.5">
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateOpening(selectedOpening.id, { swingSide: 'in' })
                                  }
                                  className={`rounded py-1 text-xs font-medium transition-colors ${
                                    (selectedOpening.swingSide ?? 'in') === 'in'
                                      ? 'bg-blueprint-500 text-white'
                                      : 'text-studio-muted hover:text-studio-text'
                                  }`}
                                >
                                  Inside
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateOpening(selectedOpening.id, { swingSide: 'out' })
                                  }
                                  className={`rounded py-1 text-xs font-medium transition-colors ${
                                    selectedOpening.swingSide === 'out'
                                      ? 'bg-blueprint-500 text-white'
                                      : 'text-studio-muted hover:text-studio-text'
                                  }`}
                                >
                                  Outside
                                </button>
                              </div>
                            </div>
                          </>
                        )}

                        {doorStyle === 'standard' && (
                          <>
                            <div className="space-y-1">
                              <span className="text-[10px] font-medium uppercase tracking-wider text-studio-muted">
                                Swing Direction
                              </span>
                              <div className="grid grid-cols-2 gap-1 rounded-md border border-studio-border bg-studio-panel p-0.5">
                                {(
                                  [
                                    { value: 'in', label: 'Swing In' },
                                    { value: 'out', label: 'Swing Out' },
                                  ] as const
                                ).map((opt) => (
                                  <button
                                    key={opt.value}
                                    type="button"
                                    onClick={() =>
                                      updateOpening(selectedOpening.id, { swingSide: opt.value })
                                    }
                                    className={`rounded py-1 text-xs font-medium transition-colors ${
                                      (selectedOpening.swingSide ?? 'in') === opt.value
                                        ? 'bg-blueprint-500 text-white'
                                        : 'text-studio-muted hover:text-studio-text'
                                    }`}
                                  >
                                    {opt.label}
                                  </button>
                                ))}
                              </div>
                            </div>
                            <div className="space-y-1">
                              <span className="text-[10px] font-medium uppercase tracking-wider text-studio-muted">
                                Hinge Side (R to flip)
                              </span>
                              <div className="grid grid-cols-2 gap-1 rounded-md border border-studio-border bg-studio-panel p-0.5">
                                {(
                                  [
                                    { value: 'left', label: 'Hinge Left' },
                                    { value: 'right', label: 'Hinge Right' },
                                  ] as const
                                ).map((opt) => (
                                  <button
                                    key={opt.value}
                                    type="button"
                                    onClick={() =>
                                      updateOpening(selectedOpening.id, { swing: opt.value })
                                    }
                                    className={`rounded py-1 text-xs font-medium transition-colors ${
                                      (selectedOpening.swing ?? 'left') === opt.value
                                        ? 'bg-blueprint-500 text-white'
                                        : 'text-studio-muted hover:text-studio-text'
                                    }`}
                                  >
                                    {opt.label}
                                  </button>
                                ))}
                              </div>
                            </div>
                          </>
                        )}
                      </div>
                    );
                  })()}
                </div>
              );
            })()}

            {/* Selected Room */}
            {selectedRoom && (() => {
              const mat = resolveMaterial(project, selectedRoom.floorMaterialId);
              const target: MaterialTarget = { kind: 'room-floor', id: selectedRoom.id };
              return (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="flex items-center gap-1.5">
                        <h2 className="text-sm font-semibold text-studio-text">Selected Room</h2>
                        <span className="rounded bg-studio-panel px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-studio-muted">
                          {normalizeLevel(selectedRoom.level) === 'basement' ? 'Basement' : 'Main'}
                        </span>
                      </div>
                      <p className="font-mono text-[11px] text-studio-muted">
                        {formatArea(polygonArea(selectedRoom.polygon), project.units)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => deleteRoom(selectedRoom.id)}
                      className="rounded-md border border-red-500/30 bg-red-500/10 p-1.5 text-red-400 hover:bg-red-500/20"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <label className="block space-y-1 rounded-lg border border-studio-border bg-studio-card p-3">
                    <span className="text-[10px] font-medium uppercase tracking-wider text-studio-muted">
                      Room Label
                    </span>
                    <input
                      type="text"
                      value={selectedRoom.name}
                      onChange={(e) => updateRoom(selectedRoom.id, { name: e.target.value })}
                      className="w-full rounded-md border border-studio-border bg-studio-panel px-2.5 py-1.5 text-xs text-studio-text outline-none focus:border-blueprint-500"
                    />
                  </label>

                  <MaterialEditor
                    label="Floor Material & Finish"
                    presets={FLOOR_PRESETS}
                    currentMaterial={mat}
                    onSelectPreset={(id) => applyPresetMaterial(target, id)}
                    onCustomChange={(patch) => applyCustomColorOrFinish(target, patch)}
                  />
                </div>
              );
            })()}

            {/* Selected Staircase */}
            {selectedStair && (() => {
              const deg = Math.round(((selectedStair.rotationY * 180) / Math.PI) % 360);
              const normDeg = deg < 0 ? deg + 360 : deg;
              return (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="flex items-center gap-1.5">
                        <h2 className="text-sm font-semibold text-studio-text">Basement Stairs</h2>
                        <span className="rounded bg-studio-panel px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-studio-muted">
                          Both Levels
                        </span>
                      </div>
                      <p className="font-mono text-[11px] text-studio-muted">
                        {formatLength(selectedStair.width, project.units)} ×{' '}
                        {formatLength(selectedStair.length, project.units)}
                      </p>
                    </div>
                    <button
                      type="button"
                      title="Delete Staircase"
                      onClick={() => deleteStaircase(selectedStair.id)}
                      className="rounded-md border border-red-500/30 bg-red-500/10 p-1.5 text-red-400 hover:bg-red-500/20"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-2 rounded-lg border border-studio-border bg-studio-card p-3">
                    <NumberField
                      label="Width"
                      unitLabel={unitLabel}
                      step={0.25}
                      min={2.3}
                      max={7.8}
                      value={toDisplayValue(selectedStair.width, project.units)}
                      onChange={(v) =>
                        updateStaircase(selectedStair.id, {
                          width: fromDisplayValue(v, project.units),
                        })
                      }
                    />
                    <NumberField
                      label="Run Len"
                      unitLabel={unitLabel}
                      step={0.5}
                      min={6.5}
                      max={18}
                      value={toDisplayValue(selectedStair.length, project.units)}
                      onChange={(v) =>
                        updateStaircase(selectedStair.id, {
                          length: fromDisplayValue(v, project.units),
                        })
                      }
                    />
                    <NumberField
                      label="Pos X"
                      unitLabel={unitLabel}
                      value={toDisplayValue(selectedStair.position.x, project.units)}
                      onChange={(v) =>
                        updateStaircase(selectedStair.id, {
                          position: {
                            ...selectedStair.position,
                            x: fromDisplayValue(v, project.units),
                          },
                        })
                      }
                    />
                    <NumberField
                      label="Pos Z"
                      unitLabel={unitLabel}
                      value={toDisplayValue(selectedStair.position.z, project.units)}
                      onChange={(v) =>
                        updateStaircase(selectedStair.id, {
                          position: {
                            ...selectedStair.position,
                            z: fromDisplayValue(v, project.units),
                          },
                        })
                      }
                    />
                  </div>

                  <div className="space-y-2 rounded-lg border border-studio-border bg-studio-card p-3">
                    <div className="flex items-center justify-between text-[10px] font-medium uppercase tracking-wider text-studio-muted">
                      <span>Rotation</span>
                      <span className="font-mono text-studio-text">{normDeg}°</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={360}
                      step={15}
                      value={normDeg}
                      onChange={(e) =>
                        updateStaircase(
                          selectedStair.id,
                          { rotationY: (parseFloat(e.target.value) * Math.PI) / 180 },
                          false,
                        )
                      }
                      className="studio-range w-full"
                    />
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          updateStaircase(selectedStair.id, {
                            rotationY: selectedStair.rotationY + Math.PI / 2,
                          })
                        }
                        className="flex items-center justify-center gap-1 rounded bg-studio-panel py-1 text-[11px] text-studio-text hover:bg-studio-hover"
                      >
                        <RotateCw className="h-3 w-3" /> +90°
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          updateStaircase(selectedStair.id, {
                            rotationY: selectedStair.rotationY + Math.PI,
                          })
                        }
                        className="flex items-center justify-center gap-1 rounded bg-studio-panel py-1 text-[11px] text-studio-text hover:bg-studio-hover"
                      >
                        <RotateCw className="h-3 w-3" /> Flip 180°
                      </button>
                    </div>
                  </div>

                  <div className="space-y-2.5 rounded-lg border border-studio-border bg-studio-card p-3">
                    <div className="space-y-1">
                      <span className="text-[10px] font-medium uppercase tracking-wider text-studio-muted">
                        Side Railings
                      </span>
                      <div className="grid grid-cols-4 gap-1">
                        {(['both', 'left', 'right', 'none'] as StairRailingMode[]).map((mode) => (
                          <button
                            key={mode}
                            type="button"
                            onClick={() => updateStaircase(selectedStair.id, { railings: mode })}
                            className={`rounded py-1 text-[10px] font-medium capitalize ${
                              selectedStair.railings === mode
                                ? 'bg-blueprint-500 text-white'
                                : 'bg-studio-panel text-studio-muted hover:text-studio-text'
                            }`}
                          >
                            {mode}
                          </button>
                        ))}
                      </div>
                    </div>

                    <label className="flex cursor-pointer items-center justify-between py-0.5 text-xs text-studio-text">
                      <span>Main-Floor Guardrail</span>
                      <input
                        type="checkbox"
                        checked={selectedStair.topGuardrail}
                        onChange={(e) =>
                          updateStaircase(selectedStair.id, { topGuardrail: e.target.checked })
                        }
                        className="h-4 w-4 accent-[#0ea5e9]"
                      />
                    </label>

                    <div className="flex items-center gap-2 pt-0.5">
                      <input
                        type="color"
                        value={selectedStair.colorOverride ?? '#a47e58'}
                        onChange={(e) =>
                          updateStaircase(
                            selectedStair.id,
                            { colorOverride: e.target.value },
                            false,
                          )
                        }
                        className="h-6 w-8 cursor-pointer rounded border border-studio-border bg-transparent p-0"
                      />
                      <span className="text-[11px] text-studio-muted">Tread Wood Accent</span>
                    </div>
                  </div>
                </div>
              );
            })()}

            {/* Selected Hardscape */}
            {selectedHardscape && (() => {
              const mat = resolveMaterial(project, selectedHardscape.materialId);
              const target: MaterialTarget = { kind: 'hardscape', id: selectedHardscape.id };
              return (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <h2 className="text-sm font-semibold text-studio-text">Patio / Hardscape</h2>
                      <p className="font-mono text-[11px] text-studio-muted">
                        {formatArea(polygonArea(selectedHardscape.polygon), project.units)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => deleteHardscape(selectedHardscape.id)}
                      className="rounded-md border border-red-500/30 bg-red-500/10 p-1.5 text-red-400 hover:bg-red-500/20"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <label className="block space-y-1 rounded-lg border border-studio-border bg-studio-card p-3">
                    <span className="text-[10px] font-medium uppercase tracking-wider text-studio-muted">
                      Name
                    </span>
                    <input
                      type="text"
                      value={selectedHardscape.name}
                      onChange={(e) =>
                        updateHardscape(selectedHardscape.id, { name: e.target.value })
                      }
                      className="w-full rounded-md border border-studio-border bg-studio-panel px-2.5 py-1.5 text-xs text-studio-text outline-none focus:border-blueprint-500"
                    />
                  </label>

                  <MaterialEditor
                    label="Surface Material"
                    presets={HARDSCAPE_PRESETS}
                    currentMaterial={mat}
                    onSelectPreset={(id) => applyPresetMaterial(target, id)}
                    onCustomChange={(patch) => applyCustomColorOrFinish(target, patch)}
                  />
                </div>
              );
            })()}

            {/* Selected Decor / Foliage */}
            {selectedItem && (selection?.kind === 'decor' || selection?.kind === 'foliage') && (() => {
              const meta = getAssetMeta(selectedItem.assetId);
              const kind = selection.kind;
              const deg = Math.round(((selectedItem.rotationY * 180) / Math.PI) % 360);
              const normDeg = deg < 0 ? deg + 360 : deg;
              return (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="flex items-center gap-1.5">
                        <h2 className="text-sm font-semibold text-studio-text">
                          {selectedItem.label ?? meta?.name ?? 'Placed Item'}
                        </h2>
                        {kind === 'decor' && (
                          <span className="rounded bg-studio-panel px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-studio-muted">
                            {normalizeLevel(selectedItem.level) === 'basement' ? 'Basement' : 'Main'}
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-studio-muted">
                        {meta?.description ?? 'Catalog primitive'}
                      </p>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        title="Duplicate"
                        onClick={() => duplicatePlacedItem(kind, selectedItem.id)}
                        className="rounded-md border border-studio-border bg-studio-card p-1.5 text-studio-muted hover:text-studio-text"
                      >
                        <Copy className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        title="Delete"
                        onClick={() => deletePlacedItem(kind, selectedItem.id)}
                        className="rounded-md border border-red-500/30 bg-red-500/10 p-1.5 text-red-400 hover:bg-red-500/20"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Position */}
                  <div className="grid grid-cols-3 gap-2 rounded-lg border border-studio-border bg-studio-card p-3">
                    <NumberField
                      label="Pos X"
                      unitLabel={unitLabel}
                      value={toDisplayValue(selectedItem.position.x, project.units)}
                      onChange={(v) =>
                        updatePlacedItem(kind, selectedItem.id, {
                          position: {
                            ...selectedItem.position,
                            x: fromDisplayValue(v, project.units),
                          },
                        })
                      }
                    />
                    <NumberField
                      label="Pos Z"
                      unitLabel={unitLabel}
                      value={toDisplayValue(selectedItem.position.z, project.units)}
                      onChange={(v) =>
                        updatePlacedItem(kind, selectedItem.id, {
                          position: {
                            ...selectedItem.position,
                            z: fromDisplayValue(v, project.units),
                          },
                        })
                      }
                    />
                    <NumberField
                      label="Elev Y"
                      unitLabel={unitLabel}
                      step={0.1}
                      min={0}
                      max={10}
                      value={toDisplayValue(selectedItem.position.y, project.units)}
                      onChange={(v) =>
                        updatePlacedItem(kind, selectedItem.id, {
                          position: {
                            ...selectedItem.position,
                            y: Math.max(0, Math.min(3.5, fromDisplayValue(v, project.units))),
                          },
                        })
                      }
                    />
                  </div>

                  {/* Rotation */}
                  <div className="space-y-2 rounded-lg border border-studio-border bg-studio-card p-3">
                    <div className="flex items-center justify-between text-[10px] font-medium uppercase tracking-wider text-studio-muted">
                      <span>Rotation Y</span>
                      <span className="font-mono text-studio-text">{normDeg}°</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={360}
                      step={5}
                      value={normDeg}
                      onChange={(e) =>
                        updatePlacedItem(
                          kind,
                          selectedItem.id,
                          { rotationY: (parseFloat(e.target.value) * Math.PI) / 180 },
                          false,
                        )
                      }
                      className="studio-range w-full"
                    />
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          updatePlacedItem(kind, selectedItem.id, {
                            rotationY: selectedItem.rotationY + Math.PI / 4,
                          })
                        }
                        className="flex items-center justify-center gap-1 rounded bg-studio-panel py-1 text-[11px] text-studio-text hover:bg-studio-hover"
                      >
                        <RotateCw className="h-3 w-3" /> +45°
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          updatePlacedItem(kind, selectedItem.id, {
                            rotationY: selectedItem.rotationY + Math.PI / 2,
                          })
                        }
                        className="flex items-center justify-center gap-1 rounded bg-studio-panel py-1 text-[11px] text-studio-text hover:bg-studio-hover"
                      >
                        <RotateCw className="h-3 w-3" /> +90°
                      </button>
                    </div>
                  </div>

                  {/* Scale & Snap Target */}
                  <div className="space-y-2.5 rounded-lg border border-studio-border bg-studio-card p-3">
                    <div className="space-y-1.5">
                      <div className="flex justify-between text-[10px] font-medium uppercase tracking-wider text-studio-muted">
                        <span>Scale</span>
                        <span className="font-mono text-studio-text">
                          {selectedItem.scale.toFixed(2)}×
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0.5}
                        max={2.0}
                        step={0.05}
                        value={selectedItem.scale}
                        onChange={(e) =>
                          updatePlacedItem(
                            kind,
                            selectedItem.id,
                            { scale: parseFloat(e.target.value) },
                            false,
                          )
                        }
                        className="studio-range w-full"
                      />
                    </div>

                    <div className="space-y-1">
                      <span className="text-[10px] font-medium uppercase tracking-wider text-studio-muted">
                        Snap Target
                      </span>
                      <div className="grid grid-cols-3 gap-1">
                        {(['floor', 'wall', 'surface'] as SnapTarget[]).map((st) => (
                          <button
                            key={st}
                            type="button"
                            onClick={() => {
                              const nextY =
                                st === 'floor'
                                  ? 0
                                  : st === 'wall'
                                    ? (meta?.defaultElevationY ?? 1.38)
                                    : (findSurfaceElevationAt(
                                        selectedItem.position.x,
                                        selectedItem.position.z,
                                        project.decor,
                                        selectedItem.id,
                                        selectedItem.level,
                                      ) ?? 0.91);
                              updatePlacedItem(kind, selectedItem.id, {
                                snapTarget: st,
                                position: { ...selectedItem.position, y: nextY },
                              });
                            }}
                            className={`rounded py-1 text-[10px] font-medium capitalize ${
                              selectedItem.snapTarget === st
                                ? 'bg-blueprint-500 text-white'
                                : 'bg-studio-panel text-studio-muted hover:text-studio-text'
                            }`}
                          >
                            {st}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Accent color override */}
                    <div className="flex items-center gap-2 pt-0.5">
                      <input
                        type="color"
                        value={selectedItem.colorOverride ?? meta?.defaultColor ?? '#7c8b99'}
                        onChange={(e) =>
                          updatePlacedItem(
                            kind,
                            selectedItem.id,
                            { colorOverride: e.target.value },
                            false,
                          )
                        }
                        className="h-6 w-8 cursor-pointer rounded border border-studio-border bg-transparent p-0"
                      />
                      <span className="text-[11px] text-studio-muted">Accent Tint</span>
                    </div>
                  </div>
                </div>
              );
            })()}

            {/* Default Project Overview (nothing selected) */}
            {!selection && (
              <div className="space-y-3">
                <div className="rounded-lg border border-studio-border bg-studio-card p-3">
                  <div className="flex items-center justify-between">
                    <h2 className="text-xs font-semibold uppercase tracking-wider text-studio-muted">
                      Plan Summary
                    </h2>
                    <span className="rounded bg-blueprint-500/15 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-blueprint-400">
                      {activeLevel === 'basement' ? 'Basement' : 'Main Floor'}
                    </span>
                  </div>

                  {/* Active Level Switcher & Quick Stair Button */}
                  <div className="mt-2.5 grid grid-cols-2 gap-1 rounded-md border border-studio-border bg-studio-panel p-0.5">
                    {(
                      [
                        { id: 'main', label: 'Main Floor' },
                        { id: 'basement', label: 'Basement' },
                      ] as const
                    ).map((lvl) => (
                      <button
                        key={lvl.id}
                        type="button"
                        onClick={() => setActiveLevel(lvl.id)}
                        className={`rounded py-1 text-[11px] font-semibold transition-colors ${
                          activeLevel === lvl.id
                            ? 'bg-blueprint-500 text-white'
                            : 'text-studio-muted hover:text-studio-text'
                        }`}
                      >
                        {lvl.label}
                      </button>
                    ))}
                  </div>

                  <div className="mt-2.5 grid grid-cols-2 gap-2 text-xs">
                    <div className="rounded-md bg-studio-panel p-2">
                      <div className="text-[10px] text-studio-muted">Main Area</div>
                      <div className="mt-0.5 font-mono text-sm font-semibold text-studio-text">
                        {formatArea(mainAreaSqM, project.units)}
                      </div>
                    </div>
                    <div className="rounded-md bg-studio-panel p-2">
                      <div className="text-[10px] text-studio-muted">Basement Area</div>
                      <div className="mt-0.5 font-mono text-sm font-semibold text-studio-text">
                        {formatArea(basementAreaSqM, project.units)}
                      </div>
                    </div>
                    <div className="rounded-md bg-studio-panel p-2">
                      <div className="text-[10px] text-studio-muted">Walls / Openings</div>
                      <div className="mt-0.5 font-mono text-sm font-semibold text-studio-text">
                        {project.walls.length} / {project.openings.length}
                      </div>
                    </div>
                    <div className="rounded-md bg-studio-panel p-2">
                      <div className="text-[10px] text-studio-muted">Stairs / Decor</div>
                      <div className="mt-0.5 font-mono text-sm font-semibold text-studio-text">
                        {(project.stairs ?? []).length} / {project.decor.length}
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      if (viewMode === '3d' || viewMode === 'walkthrough') {
                        showToast('Switch to 2D or Split View to place stairs', 'info');
                      } else {
                        setActiveTool('stair');
                      }
                    }}
                    className={`mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-md border py-1.5 text-xs font-semibold transition-colors ${
                      activeTool === 'stair'
                        ? 'border-blueprint-500 bg-blueprint-500 text-white'
                        : 'border-blueprint-500/40 bg-blueprint-500/10 text-blueprint-400 hover:bg-blueprint-500/20'
                    }`}
                  >
                    Place Basement Stairs
                  </button>
                </div>

                {/* Roof Controls */}
                <div className="space-y-3 rounded-lg border border-studio-border bg-studio-card p-3">
                  <div className="flex items-center justify-between">
                    <h2 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-studio-muted">
                      <Home className="h-3.5 w-3.5 text-blueprint-400" />
                      Roof
                    </h2>
                    <span className="rounded bg-blueprint-500/15 px-1.5 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-wider text-blueprint-400">
                      {roof.style === 'none'
                        ? 'None'
                        : roof.style === 'flat'
                          ? 'Flat'
                          : `${roof.style[0].toUpperCase()}${roof.style.slice(1)} · ${roof.pitch}:12`}
                    </span>
                  </div>

                  {/* Style buttons */}
                  <div className="grid grid-cols-5 gap-1 rounded-md border border-studio-border bg-studio-panel p-0.5">
                    {(
                      [
                        { id: 'hip', label: 'Hip' },
                        { id: 'gable', label: 'Gable' },
                        { id: 'shed', label: 'Shed' },
                        { id: 'flat', label: 'Flat' },
                        { id: 'none', label: 'None' },
                      ] as { id: RoofStyle; label: string }[]
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => updateRoof({ style: opt.id })}
                        className={`rounded py-1 text-[10px] font-semibold transition-colors ${
                          roof.style === opt.id
                            ? 'bg-blueprint-500 text-white'
                            : 'text-studio-muted hover:text-studio-text'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>

                  {roof.style !== 'none' && (
                    <>
                      {/* Pitch slider (except flat) */}
                      {roof.style !== 'flat' && (
                        <div className="space-y-1">
                          <div className="flex items-center justify-between text-[11px] text-studio-muted">
                            <span>Roof Pitch</span>
                            <span className="font-mono text-studio-text">{roof.pitch}:12</span>
                          </div>
                          <input
                            type="range"
                            min={2}
                            max={10}
                            step={0.5}
                            value={roof.pitch}
                            onChange={(e) => updateRoof({ pitch: parseFloat(e.target.value) }, false)}
                            onPointerUp={() => updateRoof({ pitch: roof.pitch }, true)}
                            className="w-full accent-[#0ea5e9]"
                          />
                        </div>
                      )}

                      {/* Ridge orientation (gable / shed) */}
                      {(roof.style === 'gable' || roof.style === 'shed') && (
                        <div className="space-y-1">
                          <span className="text-[10px] font-medium uppercase tracking-wider text-studio-muted">
                            {roof.style === 'shed' ? 'High-Side Axis' : 'Ridge Direction'}
                          </span>
                          <div className="grid grid-cols-3 gap-1 rounded-md border border-studio-border bg-studio-panel p-0.5">
                            {(
                              [
                                { id: 'auto', label: 'Auto' },
                                { id: 'east-west', label: 'E–W' },
                                { id: 'north-south', label: 'N–S' },
                              ] as { id: RoofRidgeAxis; label: string }[]
                            ).map((opt) => (
                              <button
                                key={opt.id}
                                type="button"
                                onClick={() => updateRoof({ ridgeAxis: opt.id })}
                                className={`rounded py-1 text-[10px] font-semibold transition-colors ${
                                  roof.ridgeAxis === opt.id
                                    ? 'bg-blueprint-500 text-white'
                                    : 'text-studio-muted hover:text-studio-text'
                                }`}
                              >
                                {opt.label}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Eave overhang slider */}
                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-[11px] text-studio-muted">
                          <span>Overhang</span>
                          <span className="font-mono text-studio-text">
                            {formatShortLength(roof.overhang, project.units)}
                          </span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={0.9144}
                          step={0.0762}
                          value={roof.overhang}
                          onChange={(e) =>
                            updateRoof({ overhang: parseFloat(e.target.value) }, false)
                          }
                          onPointerUp={() => updateRoof({ overhang: roof.overhang }, true)}
                          className="w-full accent-[#0ea5e9]"
                        />
                      </div>

                      {/* Roof Material swatches */}
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-[10px] text-studio-muted">
                          <span className="font-medium uppercase tracking-wider">Material</span>
                          <span className="truncate text-studio-text">
                            {ROOF_PRESETS.find((m) => m.id === roof.materialId)?.name ?? 'Custom'}
                          </span>
                        </div>
                        <div className="grid grid-cols-7 gap-1.5">
                          {ROOF_PRESETS.map((preset) => {
                            const active = roof.materialId === preset.id;
                            return (
                              <button
                                key={preset.id}
                                type="button"
                                title={preset.name}
                                onClick={() => updateRoof({ materialId: preset.id })}
                                className={`relative h-7 w-full rounded-md border transition-transform hover:scale-105 ${
                                  active
                                    ? 'border-blueprint-400 ring-1 ring-blueprint-400'
                                    : 'border-white/15'
                                }`}
                                style={{ backgroundColor: preset.color }}
                              >
                                {active && (
                                  <Check className="mx-auto h-3 w-3 text-white drop-shadow-[0_0_2px_rgba(0,0,0,0.8)]" />
                                )}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* Eave / Fascia Trim swatches */}
                      <div className="space-y-1.5">
                        <span className="text-[10px] font-medium uppercase tracking-wider text-studio-muted">
                          Fascia / Soffit Trim
                        </span>
                        <div className="grid grid-cols-6 gap-1.5">
                          {[
                            'paint-crisp-white',
                            'paint-alabaster',
                            'paint-warm-greige',
                            'paint-driftwood',
                            'paint-charcoal',
                            'paint-espresso',
                          ].map((matId) => {
                            const mat = PAINT_PRESETS.find((m) => m.id === matId);
                            if (!mat) return null;
                            const active = roof.fasciaColorId === matId;
                            return (
                              <button
                                key={matId}
                                type="button"
                                title={mat.name}
                                onClick={() => updateRoof({ fasciaColorId: matId })}
                                className={`relative h-6 w-full rounded-md border transition-transform hover:scale-105 ${
                                  active
                                    ? 'border-blueprint-400 ring-1 ring-blueprint-400'
                                    : 'border-white/15'
                                }`}
                                style={{ backgroundColor: mat.color }}
                              >
                                {active && (
                                  <Check
                                    className={`mx-auto h-3 w-3 ${
                                      matId === 'paint-charcoal' || matId === 'paint-espresso'
                                        ? 'text-white'
                                        : 'text-slate-900'
                                    }`}
                                  />
                                )}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </>
                  )}
                </div>

                {/* Display & Drafting toggles */}
                <div className="space-y-2 rounded-lg border border-studio-border bg-studio-card p-3">
                  <h2 className="text-xs font-semibold uppercase tracking-wider text-studio-muted">
                    Display &amp; Sun
                  </h2>
                  <div className="space-y-1.5 pt-1">
                    <div className="flex items-center justify-between text-[11px] text-studio-muted">
                      <span className="flex items-center gap-1.5">
                        <Sun className="h-3.5 w-3.5 text-amber-400" />
                        Sun Time
                      </span>
                      <span className="font-mono text-studio-text">
                        {formatSunTime(project.settings.sunTime)}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={5}
                      max={20}
                      step={0.25}
                      value={project.settings.sunTime}
                      onChange={(e) => updateSettings({ sunTime: parseFloat(e.target.value) })}
                      className="sun-range w-full"
                    />
                  </div>
                  <label className="flex cursor-pointer items-center justify-between py-1 text-xs text-studio-text">
                    <span>Snap to Grid</span>
                    <input
                      type="checkbox"
                      checked={project.settings.snapToGrid}
                      onChange={(e) => updateSettings({ snapToGrid: e.target.checked })}
                      className="h-4 w-4 accent-[#0ea5e9]"
                    />
                  </label>
                  <label className="flex cursor-pointer items-center justify-between py-1 text-xs text-studio-text">
                    <span>Show Dimensions</span>
                    <input
                      type="checkbox"
                      checked={project.settings.showDimensions}
                      onChange={(e) => updateSettings({ showDimensions: e.target.checked })}
                      className="h-4 w-4 accent-[#0ea5e9]"
                    />
                  </label>
                  <label className="flex cursor-pointer items-center justify-between py-1 text-xs text-studio-text">
                    <span>Show Ceilings in Orbit</span>
                    <input
                      type="checkbox"
                      checked={project.settings.showCeilings}
                      onChange={(e) => updateSettings({ showCeilings: e.target.checked })}
                      className="h-4 w-4 accent-[#0ea5e9]"
                    />
                  </label>
                  <label className="flex cursor-pointer items-center justify-between py-1 text-xs text-studio-text">
                    <span>Show Roof in Orbit</span>
                    <input
                      type="checkbox"
                      checked={Boolean(project.settings.showRoof)}
                      onChange={(e) => updateSettings({ showRoof: e.target.checked })}
                      className="h-4 w-4 accent-[#0ea5e9]"
                    />
                  </label>
                </div>

                <p className="rounded-lg border border-dashed border-studio-border px-3 py-2.5 text-[11px] leading-relaxed text-studio-muted">
                  Click any wall, door, window, room, stair, patio, or furniture piece in 2D or 3D
                  to inspect dimensions and swap paint colors or surface finishes.
                </p>
              </div>
            )}
          </>
        )}

        {/* === DECOR TAB === */}
        {sidebarTab === 'decor' && (() => {
          const q = decorQuery.trim().toLowerCase();
          const filteredDecor = DECOR_CATALOG.filter((item) => {
            if (decorGroup !== 'all' && item.roomGroup !== decorGroup) return false;
            if (!q) return true;
            return (
              item.name.toLowerCase().includes(q) ||
              item.description.toLowerCase().includes(q)
            );
          });
          return (
            <div className="space-y-3">
              <div className="relative">
                <input
                  type="text"
                  value={decorQuery}
                  onChange={(e) => setDecorQuery(e.target.value)}
                  placeholder="Filter decor..."
                  aria-label="Filter decor"
                  className="w-full rounded-md border border-studio-border bg-studio-panel py-1.5 pl-2.5 pr-7 text-xs text-studio-text placeholder:text-studio-muted outline-none focus:border-blueprint-500"
                />
                {decorQuery && (
                  <button
                    type="button"
                    title="Clear filter"
                    onClick={() => setDecorQuery('')}
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-studio-muted hover:text-studio-text"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
              <div className="flex flex-wrap gap-1">
                {(
                  [
                    { id: 'all', label: 'All' },
                    { id: 'living', label: 'Living' },
                    { id: 'kitchen', label: 'Kitchen' },
                    { id: 'bedroom', label: 'Bedroom' },
                    { id: 'bath', label: 'Bath' },
                    { id: 'storage', label: 'Storage' },
                    { id: 'workshop', label: 'Shop & Garage' },
                    { id: 'utility', label: 'Utilities' },
                  ] as const
                ).map((cat) => {
                  const active = decorGroup === cat.id;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setDecorGroup(cat.id)}
                      className={`rounded-md px-2 py-1 text-[10px] font-semibold transition-colors ${
                        active
                          ? 'bg-blueprint-500 text-white'
                          : 'border border-studio-border bg-studio-card text-studio-muted hover:text-studio-text'
                      }`}
                    >
                      {cat.label}
                    </button>
                  );
                })}
              </div>
              <p className="text-[11px] leading-relaxed text-studio-muted">
                Select a starter fixture or furniture primitive to place. Press{' '}
                <kbd className="rounded border border-studio-border bg-studio-card px-1 font-mono text-[10px] text-studio-text">
                  R
                </kbd>{' '}
                while placing to rotate 45°.
              </p>
              {filteredDecor.length === 0 ? (
                <p className="rounded-lg border border-dashed border-studio-border px-3 py-4 text-center text-[11px] text-studio-muted">
                  No decor items match &ldquo;{decorQuery}&rdquo;.
                </p>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  {filteredDecor.map((item) => {
                    const armed = activeTool === 'place-decor' && placingAssetId === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleCatalogPick('decor', item.id)}
                        className={`flex flex-col items-start rounded-lg border p-2.5 text-left transition-colors ${
                          armed
                            ? 'border-blueprint-500 bg-blueprint-500/15'
                            : 'border-studio-border bg-studio-card hover:border-studio-muted/50 hover:bg-studio-hover'
                        }`}
                      >
                        <div
                          className="mb-2 h-2.5 w-8 rounded-full"
                          style={{ backgroundColor: item.defaultColor }}
                        />
                        <span className="text-xs font-semibold text-studio-text">{item.name}</span>
                        <span className="mt-0.5 font-mono text-[10px] text-studio-muted">
                          {formatLength(item.width, project.units)} ×{' '}
                          {formatLength(item.depth, project.units)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })()}

        {/* === LANDSCAPE TAB === */}
        {sidebarTab === 'landscape' && (() => {
          const lq = landscapeQuery.trim().toLowerCase();
          const filteredLandscape = FOLIAGE_CATALOG.filter((item) => {
            if (landscapeGroup !== 'all' && item.landscapeGroup !== landscapeGroup) return false;
            if (!lq) return true;
            return (
              item.name.toLowerCase().includes(lq) ||
              item.description.toLowerCase().includes(lq)
            );
          });
          const roundIds = new Set([
            'tree-maple',
            'tree-pine',
            'tree-cypress',
            'shrub-boxwood',
            'planter-olive',
            'outdoor-firepit',
          ]);
          return (
            <div className="space-y-3">
              <button
                type="button"
                onClick={() => setActiveTool('hardscape')}
                className={`flex w-full items-center justify-center gap-2 rounded-lg border py-2 text-xs font-semibold transition-colors ${
                  activeTool === 'hardscape'
                    ? 'border-blueprint-500 bg-blueprint-500 text-white'
                    : 'border-blueprint-500/40 bg-blueprint-500/10 text-blueprint-400 hover:bg-blueprint-500/20'
                }`}
              >
                <Hexagon className="h-4 w-4" />
                Draw Patio / Path / Pond Polygon
              </button>

              <div className="space-y-2.5 rounded-lg border border-studio-border bg-studio-card p-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-[11px] font-semibold uppercase tracking-wider text-studio-muted">
                    Parcel Dimensions
                  </h3>
                  <span className="rounded bg-blueprint-500/15 px-1.5 py-0.5 font-mono text-[9px] font-semibold text-blueprint-400">
                    Max 5 ac
                  </span>
                </div>
                <div className="font-mono text-[11px] font-semibold text-studio-text">
                  {formatLotArea(parcelW * parcelD, project.units)}
                </div>
                <div className="grid grid-cols-3 gap-1">
                  {LOT_SIZE_PRESETS.map((preset) => {
                    const active =
                      Math.abs(parcelW - preset.widthMeters) < 0.8 &&
                      Math.abs(parcelD - preset.depthMeters) < 0.8;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() =>
                          updateParcelBounds(preset.widthMeters, preset.depthMeters, true)
                        }
                        className={`rounded-md px-1 py-1 text-[10px] font-semibold transition-colors ${
                          active
                            ? 'bg-blueprint-500 text-white'
                            : 'bg-studio-panel text-studio-muted hover:bg-studio-hover hover:text-studio-text'
                        }`}
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <NumberField
                    label="Width"
                    unitLabel={unitLabel}
                    min={20}
                    max={project.units === 'imperial' ? 1050 : 320}
                    value={toDisplayValue(parcelW, project.units)}
                    onChange={(v) => updateParcelBounds(fromDisplayValue(v, project.units), parcelD)}
                  />
                  <NumberField
                    label="Depth"
                    unitLabel={unitLabel}
                    min={20}
                    max={project.units === 'imperial' ? 1050 : 320}
                    value={toDisplayValue(parcelD, project.units)}
                    onChange={(v) => updateParcelBounds(parcelW, fromDisplayValue(v, project.units))}
                  />
                </div>
              </div>

              <div className="space-y-2 rounded-lg border border-studio-border bg-studio-card p-3">
                <h3 className="text-[11px] font-semibold uppercase tracking-wider text-studio-muted">
                  Ground Base
                </h3>
                <div className="grid grid-cols-3 gap-1.5">
                  {GROUND_PRESETS.map((g) => {
                    const active = project.landscape.terrain.groundMaterialId === g.id;
                    return (
                      <button
                        key={g.id}
                        type="button"
                        onClick={() => updateTerrainMaterial(g.id)}
                        className={`flex flex-col items-center gap-1 rounded-md border p-2 text-[10px] font-medium transition-colors ${
                          active
                            ? 'border-blueprint-400 bg-blueprint-500/15 text-studio-text'
                            : 'border-studio-border bg-studio-panel text-studio-muted hover:text-studio-text'
                        }`}
                      >
                        <span
                          className="h-4 w-full rounded-sm border border-white/15"
                          style={{ backgroundColor: g.color }}
                        />
                        <span className="truncate">{g.name.split(' ')[0]}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2">
                <h3 className="text-[11px] font-semibold uppercase tracking-wider text-studio-muted">
                  Outbuildings, Outdoor &amp; Plants
                </h3>
                <div className="relative">
                  <input
                    type="text"
                    value={landscapeQuery}
                    onChange={(e) => setLandscapeQuery(e.target.value)}
                    placeholder="Filter outdoor items..."
                    aria-label="Filter outdoor items"
                    className="w-full rounded-md border border-studio-border bg-studio-panel py-1.5 pl-2.5 pr-7 text-xs text-studio-text placeholder:text-studio-muted outline-none focus:border-blueprint-500"
                  />
                  {landscapeQuery && (
                    <button
                      type="button"
                      title="Clear filter"
                      onClick={() => setLandscapeQuery('')}
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-studio-muted hover:text-studio-text"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
                <div className="flex flex-wrap gap-1">
                  {(
                    [
                      { id: 'all', label: 'All' },
                      { id: 'structures', label: 'Structures' },
                      { id: 'grills', label: 'Grills & Patio' },
                      { id: 'water-garden', label: 'Water & Gardens' },
                      { id: 'plants', label: 'Trees & Plants' },
                    ] as const
                  ).map((cat) => {
                    const active = landscapeGroup === cat.id;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setLandscapeGroup(cat.id)}
                        className={`rounded-md px-2 py-1 text-[10px] font-semibold transition-colors ${
                          active
                            ? 'bg-blueprint-500 text-white'
                            : 'border border-studio-border bg-studio-card text-studio-muted hover:text-studio-text'
                        }`}
                      >
                        {cat.label}
                      </button>
                    );
                  })}
                </div>
                {filteredLandscape.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-studio-border px-3 py-4 text-center text-[11px] text-studio-muted">
                    No outdoor items match &ldquo;{landscapeQuery}&rdquo;.
                  </p>
                ) : (
                  <div className="grid grid-cols-2 gap-2">
                    {filteredLandscape.map((item) => {
                      const armed = activeTool === 'place-foliage' && placingAssetId === item.id;
                      const isRound = roundIds.has(item.id);
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => handleCatalogPick('foliage', item.id)}
                          className={`flex flex-col items-start rounded-lg border p-2.5 text-left transition-colors ${
                            armed
                              ? 'border-blueprint-500 bg-blueprint-500/15'
                              : 'border-studio-border bg-studio-card hover:border-studio-muted/50 hover:bg-studio-hover'
                          }`}
                        >
                          <div
                            className="mb-2 h-2.5 w-8 rounded-full"
                            style={{ backgroundColor: item.defaultColor }}
                          />
                          <span className="text-xs font-semibold text-studio-text">{item.name}</span>
                          <span className="mt-0.5 font-mono text-[10px] text-studio-muted">
                            {isRound
                              ? `${formatLength(item.width, project.units)} Ø`
                              : `${formatLength(item.width, project.units)} × ${formatLength(item.depth, project.units)}`}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          );
        })()}
      </div>
    </aside>
  );
};
