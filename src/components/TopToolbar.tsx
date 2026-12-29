import React, { useRef } from 'react';
import {
  Box,
  Download,
  FilePlus2,
  Footprints,
  Home,
  Layers,
  LayoutGrid,
  PanelLeft,
  PanelRightClose,
  PanelRightOpen,
  Redo2,
  Sparkles,
  Sun,
  Undo2,
  Upload,
} from 'lucide-react';
import { useProjectStore } from '../state/useProjectStore';
import type { ViewMode } from '../types/project';
import { downloadProjectJson, validateAndNormalizeProject } from '../utils/projectIO';
import { formatSunTime } from '../utils/units';

interface TopToolbarProps {
  sidebarOpen: boolean;
  onToggleSidebar: () => void;
}

export const TopToolbar: React.FC<TopToolbarProps> = ({ sidebarOpen, onToggleSidebar }) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const project = useProjectStore((s) => s.project);
  const viewMode = useProjectStore((s) => s.viewMode);
  const activeLevel = useProjectStore((s) => s.activeLevel);
  const canUndo = useProjectStore((s) => s.past.length > 0);
  const canRedo = useProjectStore((s) => s.future.length > 0);

  const setViewMode = useProjectStore((s) => s.setViewMode);
  const setActiveLevel = useProjectStore((s) => s.setActiveLevel);
  const setProjectName = useProjectStore((s) => s.setProjectName);
  const setUnits = useProjectStore((s) => s.setUnits);
  const updateSettings = useProjectStore((s) => s.updateSettings);
  const undo = useProjectStore((s) => s.undo);
  const redo = useProjectStore((s) => s.redo);
  const loadSamplePlan = useProjectStore((s) => s.loadSamplePlan);
  const newBlankProject = useProjectStore((s) => s.newBlankProject);
  const importProjectData = useProjectStore((s) => s.importProjectData);
  const showToast = useProjectStore((s) => s.showToast);

  const modes: { mode: ViewMode; label: string; icon: React.ReactNode }[] = [
    { mode: '2d', label: '2D Plan', icon: <LayoutGrid className="h-3.5 w-3.5" /> },
    { mode: 'split', label: 'Split View', icon: <PanelLeft className="h-3.5 w-3.5" /> },
    { mode: '3d', label: '3D Orbit', icon: <Box className="h-3.5 w-3.5" /> },
    { mode: 'walkthrough', label: 'Walkthrough', icon: <Footprints className="h-3.5 w-3.5" /> },
  ];

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const parsed: unknown = JSON.parse(text);
      const result = validateAndNormalizeProject(parsed);
      if (!result.ok) {
        showToast(`Import failed: ${result.error}`, 'error');
        return;
      }
      importProjectData(result.data);
      showToast(`Imported "${result.data.name}"`, 'success');
    } catch {
      showToast('Import failed: Invalid JSON file.', 'error');
    }
  };

  const handleExport = () => {
    downloadProjectJson(project);
    showToast(`Exported "${project.name}.json"`, 'success');
  };

  return (
    <header className="flex h-[52px] shrink-0 items-center justify-between gap-2 overflow-x-auto border-b border-studio-border bg-studio-bar px-3">
      {/* Left: Brand & Project Title */}
      <div className="flex shrink-0 items-center gap-2.5">
        <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-blueprint-500/15 text-blueprint-400">
          <Home className="h-4 w-4" />
        </div>
        <div className="flex items-center gap-1.5">
          <span className="hidden text-xs font-semibold tracking-wide text-studio-muted sm:inline">
            AtelierPlan
          </span>
          <span className="hidden text-studio-border sm:inline">/</span>
          <input
            id="project-name-input"
            type="text"
            value={project.name}
            onChange={(e) => setProjectName(e.target.value)}
            aria-label="Project Name"
            className="w-36 rounded-md border border-transparent bg-transparent px-1.5 py-0.5 text-sm font-semibold text-studio-text outline-none transition-colors hover:border-studio-border focus:border-blueprint-500 focus:bg-studio-card sm:w-44"
          />
        </div>
      </div>

      {/* Center: View Mode & Floor Level Switchers */}
      <div className="flex shrink-0 items-center gap-1.5">
        <nav
          aria-label="Viewport Mode"
          className="flex shrink-0 items-center gap-0.5 rounded-lg border border-studio-border bg-studio-panel p-0.5"
        >
          {modes.map(({ mode, label, icon }) => {
            const active = viewMode === mode;
            return (
              <button
                key={mode}
                id={`mode-${mode}`}
                type="button"
                onClick={() => setViewMode(mode)}
                className={`flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                  active
                    ? 'bg-blueprint-500 text-white shadow-sm'
                    : 'text-studio-muted hover:bg-studio-hover hover:text-studio-text'
                }`}
              >
                {icon}
                <span className="hidden md:inline">{label}</span>
              </button>
            );
          })}
        </nav>

        <div
          aria-label="Floor Level"
          className="flex shrink-0 items-center gap-0.5 rounded-lg border border-studio-border bg-studio-panel p-0.5"
          title="Switch Active Floor Level (Main / Basement)"
        >
          <Layers className="ml-1.5 mr-0.5 hidden h-3.5 w-3.5 text-studio-muted sm:inline" />
          {(
            [
              { id: 'main', label: 'Main' },
              { id: 'basement', label: 'Basement' },
            ] as const
          ).map((lvl) => (
            <button
              key={lvl.id}
              id={`level-${lvl.id}`}
              type="button"
              onClick={() => setActiveLevel(lvl.id)}
              className={`rounded-md px-2 py-1 text-[11px] font-semibold transition-colors ${
                activeLevel === lvl.id
                  ? 'bg-blueprint-500 text-white shadow-sm'
                  : 'text-studio-muted hover:bg-studio-hover hover:text-studio-text'
              }`}
            >
              {lvl.label}
            </button>
          ))}
        </div>
      </div>

      {/* Right: Sun, History, Units, Plan Presets, Import/Export */}
      <div className="flex shrink-0 items-center gap-1.5">
        {/* Sun Time-of-Day */}
        <div
          className="hidden items-center gap-2 rounded-lg border border-studio-border bg-studio-panel px-2.5 py-1 xl:flex"
          title="Sun Time of Day"
        >
          <Sun className="h-3.5 w-3.5 text-amber-400" />
          <input
            id="sun-time-slider"
            type="range"
            min={5}
            max={20}
            step={0.25}
            value={project.settings.sunTime}
            onChange={(e) => updateSettings({ sunTime: parseFloat(e.target.value) })}
            className="sun-range w-24"
            aria-label="Sun Time of Day"
          />
          <span className="w-[58px] text-right font-mono text-[10px] text-studio-text">
            {formatSunTime(project.settings.sunTime)}
          </span>
        </div>

        {/* Undo / Redo */}
        <div className="flex items-center rounded-lg border border-studio-border bg-studio-panel p-0.5">
          <button
            id="btn-undo"
            type="button"
            disabled={!canUndo}
            onClick={undo}
            title="Undo (Ctrl+Z)"
            className="rounded p-1.5 text-studio-muted transition-colors hover:bg-studio-hover hover:text-studio-text disabled:cursor-not-allowed disabled:opacity-35"
          >
            <Undo2 className="h-3.5 w-3.5" />
          </button>
          <button
            id="btn-redo"
            type="button"
            disabled={!canRedo}
            onClick={redo}
            title="Redo (Ctrl+Y)"
            className="rounded p-1.5 text-studio-muted transition-colors hover:bg-studio-hover hover:text-studio-text disabled:cursor-not-allowed disabled:opacity-35"
          >
            <Redo2 className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Unit Toggle */}
        <button
          id="btn-toggle-units"
          type="button"
          onClick={() => setUnits(project.units === 'imperial' ? 'metric' : 'imperial')}
          title="Toggle Imperial / Metric Units"
          className="rounded-lg border border-studio-border bg-studio-panel px-2 py-1.5 font-mono text-[10px] font-semibold text-studio-text transition-colors hover:bg-studio-hover"
        >
          {project.units === 'imperial' ? 'FT/IN' : 'METRIC'}
        </button>

        {/* New & Sample Plan */}
        <button
          id="btn-new-plan"
          type="button"
          onClick={() => {
            newBlankProject();
            showToast('Started a blank parcel plan', 'info');
          }}
          title="New Blank Plan"
          className="flex items-center gap-1 rounded-lg border border-studio-border bg-studio-panel px-2 py-1.5 text-xs text-studio-muted transition-colors hover:bg-studio-hover hover:text-studio-text"
        >
          <FilePlus2 className="h-3.5 w-3.5" />
          <span className="hidden lg:inline">New</span>
        </button>
        <button
          id="btn-sample-plan"
          type="button"
          onClick={() => {
            loadSamplePlan();
            showToast('Loaded Oakridge Modern sample plan', 'info');
          }}
          title="Load Sample Floor Plan"
          className="flex items-center gap-1 rounded-lg border border-studio-border bg-studio-panel px-2 py-1.5 text-xs text-studio-muted transition-colors hover:bg-studio-hover hover:text-studio-text"
        >
          <Sparkles className="h-3.5 w-3.5" />
          <span className="hidden lg:inline">Sample</span>
        </button>

        {/* Import / Export JSON */}
        <input
          ref={fileInputRef}
          type="file"
          accept=".json,application/json"
          className="hidden"
          onChange={handleImportFile}
        />
        <button
          id="btn-import-json"
          type="button"
          onClick={() => fileInputRef.current?.click()}
          title="Import Project JSON"
          className="flex items-center gap-1 rounded-lg border border-studio-border bg-studio-panel px-2 py-1.5 text-xs text-studio-muted transition-colors hover:bg-studio-hover hover:text-studio-text"
        >
          <Upload className="h-3.5 w-3.5" />
          <span className="hidden lg:inline">Import</span>
        </button>
        <button
          id="btn-export-json"
          type="button"
          onClick={handleExport}
          title="Export Project JSON"
          className="flex items-center gap-1 rounded-lg bg-blueprint-500/15 px-2.5 py-1.5 text-xs font-medium text-blueprint-400 transition-colors hover:bg-blueprint-500/25"
        >
          <Download className="h-3.5 w-3.5" />
          <span className="hidden lg:inline">Export</span>
        </button>

        {/* Sidebar toggle */}
        <button
          id="btn-toggle-sidebar"
          type="button"
          onClick={onToggleSidebar}
          title={sidebarOpen ? 'Hide Inspector Sidebar' : 'Show Inspector Sidebar'}
          className="rounded-lg border border-studio-border bg-studio-panel p-1.5 text-studio-muted transition-colors hover:bg-studio-hover hover:text-studio-text"
        >
          {sidebarOpen ? (
            <PanelRightClose className="h-4 w-4" />
          ) : (
            <PanelRightOpen className="h-4 w-4" />
          )}
        </button>
      </div>
    </header>
  );
};
