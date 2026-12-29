import React, { useEffect, useState } from 'react';
import { ControlsPanel } from './components/ControlsPanel';
import { Editor2D } from './components/Editor2D';
import { Scene3D } from './components/Scene3D';
import { TopToolbar } from './components/TopToolbar';
import { useProjectStore } from './state/useProjectStore';

export const App: React.FC = () => {
  const viewMode = useProjectStore((s) => s.viewMode);
  const toast = useProjectStore((s) => s.toast);
  const clearToast = useProjectStore((s) => s.clearToast);
  const undo = useProjectStore((s) => s.undo);
  const redo = useProjectStore((s) => s.redo);
  const deleteSelected = useProjectStore((s) => s.deleteSelected);
  const setActiveTool = useProjectStore((s) => s.setActiveTool);
  const setSelection = useProjectStore((s) => s.setSelection);
  const rotatePlacingAsset = useProjectStore((s) => s.rotatePlacingAsset);
  const togglePlacingDoorHinge = useProjectStore((s) => s.togglePlacingDoorHinge);
  const updateOpening = useProjectStore((s) => s.updateOpening);
  const updatePlacedItem = useProjectStore((s) => s.updatePlacedItem);
  const updateStaircase = useProjectStore((s) => s.updateStaircase);

  const [sidebarOpen, setSidebarOpen] = useState(
    () => typeof window === 'undefined' || window.innerWidth >= 768,
  );

  // Auto-dismiss transient toast notifications
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => clearToast(), 3200);
    return () => clearTimeout(timer);
  }, [clearToast, toast]);

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inInput =
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target instanceof HTMLSelectElement ||
        Boolean(target?.isContentEditable);

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z' && !inInput) {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'y' && !inInput) {
        e.preventDefault();
        redo();
        return;
      }
      if (inInput) return;

      if (e.key === 'Escape') {
        setActiveTool('select', null);
        setSelection(null);
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        const state = useProjectStore.getState();
        if (state.selection) {
          e.preventDefault();
          deleteSelected();
        }
      } else if (e.key.toLowerCase() === 'r') {
        const state = useProjectStore.getState();
        if (state.activeTool === 'door') {
          togglePlacingDoorHinge();
        } else if (state.activeTool === 'stair') {
          rotatePlacingAsset(Math.PI / 2);
        } else if (state.activeTool === 'place-decor' || state.activeTool === 'place-foliage') {
          rotatePlacingAsset(Math.PI / 4);
        } else if (state.selection?.kind === 'opening') {
          const op = state.project.openings.find((o) => o.id === state.selection?.id);
          if (op && op.type === 'door') {
            updateOpening(op.id, { swing: op.swing === 'right' ? 'left' : 'right' });
          }
        } else if (state.selection?.kind === 'stair') {
          const st = (state.project.stairs ?? []).find((s) => s.id === state.selection?.id);
          if (st) {
            updateStaircase(st.id, { rotationY: (st.rotationY + Math.PI / 2) % (Math.PI * 2) });
          }
        } else if (state.selection?.kind === 'decor' || state.selection?.kind === 'foliage') {
          const list =
            state.selection.kind === 'decor'
              ? state.project.decor
              : state.project.landscape.foliage;
          const item = list.find((i) => i.id === state.selection?.id);
          if (item) {
            updatePlacedItem(state.selection.kind, item.id, {
              rotationY: item.rotationY + Math.PI / 4,
            });
          }
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    deleteSelected,
    redo,
    rotatePlacingAsset,
    setActiveTool,
    setSelection,
    togglePlacingDoorHinge,
    undo,
    updateOpening,
    updatePlacedItem,
    updateStaircase,
  ]);

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-studio-bar text-studio-text">
      <TopToolbar
        sidebarOpen={sidebarOpen}
        onToggleSidebar={() => setSidebarOpen((open) => !open)}
      />

      <main className="relative flex min-h-0 flex-1 overflow-hidden">
        {/* Viewport Area */}
        <section className="relative flex min-w-0 flex-1 overflow-hidden">
          {viewMode === '2d' && (
            <div className="h-full w-full">
              <Editor2D />
            </div>
          )}

          {(viewMode === '3d' || viewMode === 'walkthrough') && (
            <div className="h-full w-full">
              <Scene3D />
            </div>
          )}

          {viewMode === 'split' && (
            <div className="grid h-full w-full grid-cols-1 grid-rows-2 lg:grid-cols-2 lg:grid-rows-1">
              <div className="relative min-h-0 min-w-0 border-b border-studio-border lg:border-b-0 lg:border-r">
                <Editor2D />
              </div>
              <div className="relative min-h-0 min-w-0">
                <Scene3D />
              </div>
            </div>
          )}

          {/* Toast Notification */}
          {toast && (
            <div
              role="status"
              className={`pointer-events-none fixed bottom-4 left-1/2 z-50 -translate-x-1/2 rounded-lg border px-3.5 py-2 text-xs font-medium shadow-2xl backdrop-blur-md ${
                toast.tone === 'error'
                  ? 'border-red-500/40 bg-red-950/90 text-red-200'
                  : toast.tone === 'success'
                    ? 'border-emerald-500/40 bg-emerald-950/90 text-emerald-200'
                    : 'border-studio-border bg-studio-bar/95 text-studio-text'
              }`}
            >
              {toast.text}
            </div>
          )}
        </section>

        {/* Right Studio Sidebar */}
        {sidebarOpen && <ControlsPanel />}
      </main>
    </div>
  );
};

export default App;
