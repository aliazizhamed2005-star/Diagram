import React, { useState } from 'react';
import { AlertTriangle, ChevronDown, Copy, Plus, Trash2, X } from 'lucide-react';
import { useStudioStore } from '../../state/useStudioStore';
import { SunPathWidget } from '../viewport/SunPathWidget';
import {
  computeRoomMetrics,
  formatCompassLabel,
  getWallLengthMm,
  getWallOutwardAzimuthDeg,
} from '../../geometry/roomGeometry';
import type { SimulationModule, WallSide } from '../../types/archlab';

const PropertyGroup: React.FC<{
  title: string;
  defaultOpen?: boolean;
  children: React.ReactNode;
}> = ({ title, defaultOpen = true, children }) => {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="border border-[var(--arch-border)] bg-[var(--arch-bg)]">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="flex w-full items-center justify-between px-2.5 py-1.5 text-left text-[11px] font-semibold text-[var(--arch-text)] hover:bg-[var(--arch-surface-subtle)] cursor-pointer"
      >
        <span>{title}</span>
        <ChevronDown
          className={`h-3 w-3 text-[var(--arch-text-secondary)] transition-transform ${
            open ? '' : '-rotate-90'
          }`}
        />
      </button>
      {open && (
        <div className="space-y-2.5 border-t border-[var(--arch-border)] bg-[var(--arch-surface)] p-2.5">
          {children}
        </div>
      )}
    </div>
  );
};

const PRESET_CITIES = [
  { name: 'Zurich, Switzerland', lat: 47.37, lon: 8.54, tz: 1 },
  { name: 'London, United Kingdom', lat: 51.51, lon: -0.13, tz: 0 },
  { name: 'Cairo, Egypt', lat: 30.04, lon: 31.24, tz: 2 },
  { name: 'Phoenix, Arizona', lat: 33.45, lon: -112.07, tz: -7 },
  { name: 'Singapore', lat: 1.35, lon: 103.82, tz: 8 },
  { name: 'Tokyo, Japan', lat: 35.68, lon: 139.65, tz: 9 },
];

const PHYSICS_TABS: Array<{ id: SimulationModule; label: string }> = [
  { id: 'solar', label: 'Solar' },
  { id: 'wind', label: 'Wind' },
  { id: 'thermal', label: 'Thermal' },
  { id: 'daylight', label: 'Daylight' },
  { id: 'acoustics', label: 'Acoustics' },
];

interface RightInspectorPanelProps {
  onClose?: () => void;
}

export const RightInspectorPanel: React.FC<RightInspectorPanelProps> = ({ onClose }) => {
  const {
    activeProject,
    activeModule,
    setActiveModule,
    activeInspectorTab,
    setActiveInspectorTab,
    selectedElement,
    setSelectedElement,
    updateRoom,
    snapshotHistory,
    syncWallLayers,
    updateSolar,
    updateWind,
    updateThermal,
    updateDaylight,
    updateAcoustics,
    updateLayers,
    updateActiveProject,
    addWindow,
    addDoor,
    duplicateSelectedElement,
    deleteSelectedElement,
    saveCurrentAsAlternative,
    resetActiveProjectToDefault,
    allMaterials,
    solarResult,
    windResult,
    thermalResult,
    daylightResult,
    acousticResult,
    isPhysicsUpdating,
    setMaterialModalOpen,
  } = useStudioStore();

  const { room, solar, wind, thermal, daylight, acoustics, layers } = activeProject;
  const roomMetrics = computeRoomMetrics(room);

  const selectedWindow =
    selectedElement?.kind === 'window'
      ? room.windows.find((w) => w.id === selectedElement.id)
      : undefined;
  const selectedOverhangWindow =
    selectedElement?.kind === 'overhang'
      ? room.windows.find((w) => w.id === selectedElement.id)
      : undefined;
  const selectedDoor =
    selectedElement?.kind === 'door'
      ? room.doors.find((d) => d.id === selectedElement.id)
      : undefined;
  const selectedPartition =
    selectedElement?.kind === 'partition'
      ? room.partitions.find((p) => p.id === selectedElement.id)
      : undefined;
  const selectedWallSide =
    selectedElement?.kind === 'wall' ? selectedElement.side : undefined;

  const glazingMaterials = allMaterials.filter((m) => m.category === 'Glass');
  const wallMaterials = allMaterials.filter((m) =>
    ['Brick', 'Concrete', 'Stone', 'Timber', 'Metal', 'Plaster', 'Acoustic materials'].includes(
      m.category
    )
  );
  const ceilingMaterials = allMaterials.filter((m) =>
    ['Plaster', 'Acoustic materials', 'Timber', 'Concrete'].includes(m.category)
  );
  const shadingMaterials = allMaterials.filter((m) =>
    ['Timber', 'Metal', 'Concrete', 'Stone'].includes(m.category)
  );
  const opaqueEnvelopeMaterials = allMaterials.filter((m) => m.category !== 'Glass');

  const handleDismiss = () => {
    setActiveInspectorTab(null);
    setSelectedElement(null);
    onClose?.();
  };

  const renderWarningsBanner = (warnings: string[]) => {
    if (!warnings || warnings.length === 0) return null;
    return (
      <div className="space-y-1 border border-amber-500/40 bg-amber-500/10 p-2 text-[10px] text-amber-800 dark:text-amber-200">
        <div className="flex items-center gap-1 font-semibold uppercase tracking-wider">
          <AlertTriangle className="h-3 w-3 shrink-0" />
          <span>Model Notices</span>
        </div>
        {warnings.map((w, idx) => (
          <div key={idx} className="leading-snug">
            • {w}
          </div>
        ))}
      </div>
    );
  };

  // ==================== SELECTED ELEMENT INSPECTOR ====================
  const renderElementInspector = () => {
    if (selectedWindow) {
      const hostLen = getWallLengthMm(room, selectedWindow.wall);
      const frameThick = selectedWindow.frameThicknessMm ?? 55;
      return (
        <div className="space-y-2.5">
          <div className="flex items-center justify-between border-b border-[var(--arch-border)] pb-2">
            <div>
              <div className="text-xs font-semibold text-[var(--arch-text)]">
                {selectedWindow.name}
              </div>
              <div className="font-mono text-[10px] uppercase text-[var(--arch-text-secondary)]">
                Window · {selectedWindow.wall} Wall
              </div>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={duplicateSelectedElement}
                aria-label="Duplicate selected window"
                className="p-1 text-[var(--arch-text-secondary)] hover:text-[var(--arch-text)] cursor-pointer"
              >
                <Copy className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={deleteSelectedElement}
                aria-label="Delete selected window"
                className="p-1 text-[var(--arch-text-secondary)] hover:text-red-600 cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <PropertyGroup title="Dimensions & Position" defaultOpen={true}>
            <label className="block">
              <div className="mb-0.5 flex justify-between text-[11px] text-[var(--arch-text-secondary)]">
                <span>Width</span>
                <span className="font-mono text-[var(--arch-text)] tabular-nums">
                  {selectedWindow.widthMm} mm
                </span>
              </div>
              <input
                type="range"
                aria-label="Window width"
                min={500}
                max={Math.max(1000, hostLen - 200)}
                step={50}
                value={selectedWindow.widthMm}
                onPointerDown={() => snapshotHistory()}
                onChange={(e) =>
                  updateRoom(
                    (r) => ({
                      ...r,
                      windows: r.windows.map((w) =>
                        w.id === selectedWindow.id ? { ...w, widthMm: Number(e.target.value) } : w
                      ),
                    }),
                    false
                  )
                }
                className="arch-slider w-full"
              />
            </label>

            <label className="block">
              <div className="mb-0.5 flex justify-between text-[11px] text-[var(--arch-text-secondary)]">
                <span>Height</span>
                <span className="font-mono text-[var(--arch-text)] tabular-nums">
                  {selectedWindow.heightMm} mm
                </span>
              </div>
              <input
                type="range"
                aria-label="Window height"
                min={400}
                max={Math.max(800, room.ceilingHeightMm - 200)}
                step={50}
                value={selectedWindow.heightMm}
                onPointerDown={() => snapshotHistory()}
                onChange={(e) =>
                  updateRoom(
                    (r) => ({
                      ...r,
                      windows: r.windows.map((w) =>
                        w.id === selectedWindow.id ? { ...w, heightMm: Number(e.target.value) } : w
                      ),
                    }),
                    false
                  )
                }
                className="arch-slider w-full"
              />
            </label>

            <label className="block">
              <div className="mb-0.5 flex justify-between text-[11px] text-[var(--arch-text-secondary)]">
                <span>Sill Height</span>
                <span className="font-mono text-[var(--arch-text)] tabular-nums">
                  {selectedWindow.sillHeightMm} mm
                </span>
              </div>
              <input
                type="range"
                aria-label="Window sill height"
                min={100}
                max={Math.max(300, room.ceilingHeightMm - selectedWindow.heightMm - 100)}
                step={50}
                value={selectedWindow.sillHeightMm}
                onPointerDown={() => snapshotHistory()}
                onChange={(e) =>
                  updateRoom(
                    (r) => ({
                      ...r,
                      windows: r.windows.map((w) =>
                        w.id === selectedWindow.id
                          ? { ...w, sillHeightMm: Number(e.target.value) }
                          : w
                      ),
                    }),
                    false
                  )
                }
                className="arch-slider w-full"
              />
            </label>

            <label className="block">
              <div className="mb-0.5 flex justify-between text-[11px] text-[var(--arch-text-secondary)]">
                <span>Position</span>
                <span className="font-mono text-[var(--arch-text)] tabular-nums">
                  {selectedWindow.offsetMm} mm
                </span>
              </div>
              <input
                type="range"
                aria-label="Window position"
                min={100}
                max={Math.max(150, hostLen - selectedWindow.widthMm - 100)}
                step={50}
                value={selectedWindow.offsetMm}
                onPointerDown={() => snapshotHistory()}
                onChange={(e) =>
                  updateRoom(
                    (r) => ({
                      ...r,
                      windows: r.windows.map((w) =>
                        w.id === selectedWindow.id ? { ...w, offsetMm: Number(e.target.value) } : w
                      ),
                    }),
                    false
                  )
                }
                className="arch-slider w-full"
              />
            </label>

            <label className="block">
              <span className="text-[11px] text-[var(--arch-text-secondary)]">Host Wall</span>
              <select
                value={selectedWindow.wall}
                onChange={(e) => {
                  const wall = e.target.value as WallSide;
                  updateRoom(
                    (r) => ({
                      ...r,
                      windows: r.windows.map((w) =>
                        w.id === selectedWindow.id ? { ...w, wall, offsetMm: 600 } : w
                      ),
                    }),
                    true
                  );
                }}
                className="mt-1 w-full border border-[var(--arch-border)] bg-[var(--arch-surface)] px-2 py-1 text-xs text-[var(--arch-text)]"
              >
                <option value="south">South Wall</option>
                <option value="north">North Wall</option>
                <option value="east">East Wall</option>
                <option value="west">West Wall</option>
              </select>
            </label>
          </PropertyGroup>

          <PropertyGroup title="Opening, Frame & Glazing" defaultOpen={true}>
            <label className="block">
              <div className="mb-0.5 flex justify-between text-[11px] text-[var(--arch-text-secondary)]">
                <span>Opening Percentage</span>
                <span className="font-mono text-[var(--arch-text)] tabular-nums">
                  {selectedWindow.openPercentage}%
                </span>
              </div>
              <input
                type="range"
                aria-label="Window opening percentage"
                min={0}
                max={100}
                step={5}
                value={selectedWindow.openPercentage}
                onPointerDown={() => snapshotHistory()}
                onChange={(e) =>
                  updateRoom(
                    (r) => ({
                      ...r,
                      windows: r.windows.map((w) =>
                        w.id === selectedWindow.id
                          ? { ...w, openPercentage: Number(e.target.value) }
                          : w
                      ),
                    }),
                    false
                  )
                }
                className="arch-slider w-full"
              />
            </label>

            <label className="block">
              <div className="mb-0.5 flex justify-between text-[11px] text-[var(--arch-text-secondary)]">
                <span>Frame Thickness</span>
                <span className="font-mono text-[var(--arch-text)] tabular-nums">
                  {frameThick} mm
                </span>
              </div>
              <input
                type="range"
                aria-label="Window frame thickness"
                min={20}
                max={120}
                step={5}
                value={frameThick}
                onPointerDown={() => snapshotHistory()}
                onChange={(e) =>
                  updateRoom(
                    (r) => ({
                      ...r,
                      windows: r.windows.map((w) =>
                        w.id === selectedWindow.id
                          ? { ...w, frameThicknessMm: Number(e.target.value) }
                          : w
                      ),
                    }),
                    false
                  )
                }
                className="arch-slider w-full"
              />
            </label>

            <label className="block">
              <span className="text-[11px] text-[var(--arch-text-secondary)]">Glazing Type</span>
              <select
                value={selectedWindow.materialId}
                onChange={(e) =>
                  updateRoom(
                    (r) => ({
                      ...r,
                      windows: r.windows.map((w) =>
                        w.id === selectedWindow.id ? { ...w, materialId: e.target.value } : w
                      ),
                    }),
                    true
                  )
                }
                className="mt-1 w-full border border-[var(--arch-border)] bg-[var(--arch-surface)] px-2 py-1 text-xs text-[var(--arch-text)]"
              >
                {glazingMaterials.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} (SHGC {m.shgc?.toFixed(2)})
                  </option>
                ))}
              </select>
            </label>
          </PropertyGroup>

          <PropertyGroup title="Exterior Shading Overhang" defaultOpen={selectedWindow.overhangDepthMm > 0}>
            <label className="block">
              <div className="mb-0.5 flex justify-between text-[11px] text-[var(--arch-text-secondary)]">
                <span>Projection</span>
                <span className="font-mono text-[var(--arch-text)] tabular-nums">
                  {selectedWindow.overhangDepthMm} mm
                </span>
              </div>
              <input
                type="range"
                aria-label="Window overhang projection"
                min={0}
                max={2200}
                step={50}
                value={selectedWindow.overhangDepthMm}
                onPointerDown={() => snapshotHistory()}
                onChange={(e) =>
                  updateRoom(
                    (r) => ({
                      ...r,
                      windows: r.windows.map((w) =>
                        w.id === selectedWindow.id
                          ? { ...w, overhangDepthMm: Number(e.target.value) }
                          : w
                      ),
                    }),
                    false
                  )
                }
                className="arch-slider w-full"
              />
            </label>

            <button
              type="button"
              onClick={() => setSelectedElement({ kind: 'overhang', id: selectedWindow.id })}
              className="w-full border border-[var(--arch-border)] bg-[var(--arch-bg)] px-2 py-1 text-[11px] font-medium text-[var(--arch-text)] hover:border-[var(--arch-text)] cursor-pointer"
            >
              Inspect Overhang Properties →
            </button>
          </PropertyGroup>
        </div>
      );
    }

    if (selectedOverhangWindow) {
      const ohWidthExt = selectedOverhangWindow.overhangWidthExtensionMm ?? 0;
      const totalOhWidth = selectedOverhangWindow.widthMm + ohWidthExt * 2;
      const ohThick = selectedOverhangWindow.overhangThicknessMm ?? 80;
      const ohHeightOff = selectedOverhangWindow.overhangHeightOffsetMm ?? 30;
      const ohOffset = selectedOverhangWindow.overhangOffsetMm ?? 0;
      const ohMatId = selectedOverhangWindow.overhangMaterialId ?? 'mat_timber_clt';

      return (
        <div className="space-y-2.5">
          <div className="flex items-center justify-between border-b border-[var(--arch-border)] pb-2">
            <div>
              <div className="text-xs font-semibold text-[var(--arch-text)]">
                {selectedOverhangWindow.name} Overhang
              </div>
              <div className="font-mono text-[10px] uppercase text-[var(--arch-text-secondary)]">
                Shading Device · {selectedOverhangWindow.wall} Wall
              </div>
            </div>
            <button
              type="button"
              onClick={deleteSelectedElement}
              aria-label="Remove overhang"
              title="Set projection to 0"
              className="p-1 text-[var(--arch-text-secondary)] hover:text-red-600 cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>

          <PropertyGroup title="Overhang Dimensions" defaultOpen={true}>
            <label className="block">
              <div className="mb-0.5 flex justify-between text-[11px] text-[var(--arch-text-secondary)]">
                <span>Length / Projection</span>
                <span className="font-mono text-[var(--arch-text)] tabular-nums">
                  {selectedOverhangWindow.overhangDepthMm} mm
                </span>
              </div>
              <input
                type="range"
                aria-label="Overhang projection"
                min={0}
                max={2200}
                step={50}
                value={selectedOverhangWindow.overhangDepthMm}
                onPointerDown={() => snapshotHistory()}
                onChange={(e) =>
                  updateRoom(
                    (r) => ({
                      ...r,
                      windows: r.windows.map((w) =>
                        w.id === selectedOverhangWindow.id
                          ? { ...w, overhangDepthMm: Number(e.target.value) }
                          : w
                      ),
                    }),
                    false
                  )
                }
                className="arch-slider w-full"
              />
            </label>

            <label className="block">
              <div className="mb-0.5 flex justify-between text-[11px] text-[var(--arch-text-secondary)]">
                <span>Width</span>
                <span className="font-mono text-[var(--arch-text)] tabular-nums">
                  {totalOhWidth} mm
                </span>
              </div>
              <input
                type="range"
                aria-label="Overhang width"
                min={selectedOverhangWindow.widthMm}
                max={selectedOverhangWindow.widthMm + 2400}
                step={50}
                value={totalOhWidth}
                onPointerDown={() => snapshotHistory()}
                onChange={(e) => {
                  const ext = Math.max(0, Math.round((Number(e.target.value) - selectedOverhangWindow.widthMm) / 2));
                  updateRoom(
                    (r) => ({
                      ...r,
                      windows: r.windows.map((w) =>
                        w.id === selectedOverhangWindow.id
                          ? { ...w, overhangWidthExtensionMm: ext }
                          : w
                      ),
                    }),
                    false
                  );
                }}
                className="arch-slider w-full"
              />
            </label>

            <label className="block">
              <div className="mb-0.5 flex justify-between text-[11px] text-[var(--arch-text-secondary)]">
                <span>Thickness</span>
                <span className="font-mono text-[var(--arch-text)] tabular-nums">
                  {ohThick} mm
                </span>
              </div>
              <input
                type="range"
                aria-label="Overhang thickness"
                min={30}
                max={250}
                step={10}
                value={ohThick}
                onPointerDown={() => snapshotHistory()}
                onChange={(e) =>
                  updateRoom(
                    (r) => ({
                      ...r,
                      windows: r.windows.map((w) =>
                        w.id === selectedOverhangWindow.id
                          ? { ...w, overhangThicknessMm: Number(e.target.value) }
                          : w
                      ),
                    }),
                    false
                  )
                }
                className="arch-slider w-full"
              />
            </label>
          </PropertyGroup>

          <PropertyGroup title="Position & Material" defaultOpen={true}>
            <label className="block">
              <div className="mb-0.5 flex justify-between text-[11px] text-[var(--arch-text-secondary)]">
                <span>Height Above Head</span>
                <span className="font-mono text-[var(--arch-text)] tabular-nums">
                  {ohHeightOff} mm
                </span>
              </div>
              <input
                type="range"
                aria-label="Overhang height offset"
                min={-100}
                max={600}
                step={25}
                value={ohHeightOff}
                onPointerDown={() => snapshotHistory()}
                onChange={(e) =>
                  updateRoom(
                    (r) => ({
                      ...r,
                      windows: r.windows.map((w) =>
                        w.id === selectedOverhangWindow.id
                          ? { ...w, overhangHeightOffsetMm: Number(e.target.value) }
                          : w
                      ),
                    }),
                    false
                  )
                }
                className="arch-slider w-full"
              />
            </label>

            <label className="block">
              <div className="mb-0.5 flex justify-between text-[11px] text-[var(--arch-text-secondary)]">
                <span>Lateral Position</span>
                <span className="font-mono text-[var(--arch-text)] tabular-nums">
                  {ohOffset} mm
                </span>
              </div>
              <input
                type="range"
                aria-label="Overhang lateral offset"
                min={-1500}
                max={1500}
                step={50}
                value={ohOffset}
                onPointerDown={() => snapshotHistory()}
                onChange={(e) =>
                  updateRoom(
                    (r) => ({
                      ...r,
                      windows: r.windows.map((w) =>
                        w.id === selectedOverhangWindow.id
                          ? { ...w, overhangOffsetMm: Number(e.target.value) }
                          : w
                      ),
                    }),
                    false
                  )
                }
                className="arch-slider w-full"
              />
            </label>

            <label className="block">
              <span className="text-[11px] text-[var(--arch-text-secondary)]">Material</span>
              <select
                aria-label="Overhang material"
                value={ohMatId}
                onChange={(e) =>
                  updateRoom(
                    (r) => ({
                      ...r,
                      windows: r.windows.map((w) =>
                        w.id === selectedOverhangWindow.id
                          ? { ...w, overhangMaterialId: e.target.value }
                          : w
                      ),
                    }),
                    true
                  )
                }
                className="mt-1 w-full border border-[var(--arch-border)] bg-[var(--arch-surface)] px-2 py-1 text-xs text-[var(--arch-text)]"
              >
                {shadingMaterials.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            </label>
          </PropertyGroup>

          <button
            type="button"
            onClick={() => setSelectedElement({ kind: 'window', id: selectedOverhangWindow.id })}
            className="w-full border border-[var(--arch-border)] bg-[var(--arch-bg)] px-2 py-1.5 text-[11px] font-medium text-[var(--arch-text)] hover:border-[var(--arch-text)] cursor-pointer"
          >
            ← Select Parent Window
          </button>
        </div>
      );
    }

    if (selectedDoor) {
      const hostLen = getWallLengthMm(room, selectedDoor.wall);
      return (
        <div className="space-y-3">
          <div className="flex items-center justify-between border-b border-[var(--arch-border)] pb-2">
            <div>
              <div className="text-xs font-semibold text-[var(--arch-text)]">
                {selectedDoor.name}
              </div>
              <div className="font-mono text-[10px] uppercase text-[var(--arch-text-secondary)]">
                Door · {selectedDoor.wall} Wall
              </div>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={duplicateSelectedElement}
                aria-label="Duplicate selected door"
                className="p-1 text-[var(--arch-text-secondary)] hover:text-[var(--arch-text)] cursor-pointer"
              >
                <Copy className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={deleteSelectedElement}
                aria-label="Delete selected door"
                className="p-1 text-[var(--arch-text-secondary)] hover:text-red-600 cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <label className="block">
            <span className="text-[11px] text-[var(--arch-text-secondary)]">Host Wall</span>
            <select
              value={selectedDoor.wall}
              onChange={(e) => {
                const wall = e.target.value as WallSide;
                updateRoom((r) => ({
                  ...r,
                  doors: r.doors.map((d) =>
                    d.id === selectedDoor.id ? { ...d, wall, offsetMm: 600 } : d
                  ),
                }));
              }}
              className="mt-1 w-full border border-[var(--arch-border)] bg-[var(--arch-surface)] px-2 py-1 text-xs text-[var(--arch-text)]"
            >
              <option value="north">North Wall</option>
              <option value="south">South Wall</option>
              <option value="east">East Wall</option>
              <option value="west">West Wall</option>
            </select>
          </label>

          <label className="block">
            <div className="mb-0.5 flex justify-between text-[11px] text-[var(--arch-text-secondary)]">
              <span>Width</span>
              <span className="font-mono text-[var(--arch-text)]">{selectedDoor.widthMm} mm</span>
            </div>
            <input
              type="range"
              min={700}
              max={2000}
              step={50}
              value={selectedDoor.widthMm}
              onPointerDown={() => snapshotHistory()}
              onChange={(e) =>
                updateRoom(
                  (r) => ({
                    ...r,
                    doors: r.doors.map((d) =>
                      d.id === selectedDoor.id ? { ...d, widthMm: Number(e.target.value) } : d
                    ),
                  }),
                  false
                )
              }
              className="arch-slider w-full"
            />
          </label>

          <label className="block">
            <div className="mb-0.5 flex justify-between text-[11px] text-[var(--arch-text-secondary)]">
              <span>Offset Along Wall</span>
              <span className="font-mono text-[var(--arch-text)]">{selectedDoor.offsetMm} mm</span>
            </div>
            <input
              type="range"
              min={100}
              max={Math.max(150, hostLen - selectedDoor.widthMm - 100)}
              step={50}
              value={selectedDoor.offsetMm}
              onPointerDown={() => snapshotHistory()}
              onChange={(e) =>
                updateRoom(
                  (r) => ({
                    ...r,
                    doors: r.doors.map((d) =>
                      d.id === selectedDoor.id ? { ...d, offsetMm: Number(e.target.value) } : d
                    ),
                  }),
                  false
                )
              }
              className="arch-slider w-full"
            />
          </label>

          <label className="block">
            <div className="mb-0.5 flex justify-between text-[11px] text-[var(--arch-text-secondary)]">
              <span>Opening Percentage</span>
              <span className="font-mono text-[var(--arch-text)]">
                {selectedDoor.openPercentage}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              step={5}
              value={selectedDoor.openPercentage}
              onPointerDown={() => snapshotHistory()}
              onChange={(e) =>
                updateRoom(
                  (r) => ({
                    ...r,
                    doors: r.doors.map((d) =>
                      d.id === selectedDoor.id
                        ? { ...d, openPercentage: Number(e.target.value) }
                        : d
                    ),
                  }),
                  false
                )
              }
              className="arch-slider w-full"
            />
          </label>
        </div>
      );
    }

    if (selectedPartition) {
      return (
        <div className="space-y-3">
          <div className="flex items-center justify-between border-b border-[var(--arch-border)] pb-2">
            <div>
              <div className="text-xs font-semibold text-[var(--arch-text)]">
                {selectedPartition.name}
              </div>
              <div className="font-mono text-[10px] uppercase text-[var(--arch-text-secondary)]">
                Interior Partition
              </div>
            </div>
            <button
              type="button"
              onClick={deleteSelectedElement}
              aria-label="Delete selected partition"
              className="p-1 text-[var(--arch-text-secondary)] hover:text-red-600 cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>

          <label className="block">
            <div className="mb-0.5 flex justify-between text-[11px] text-[var(--arch-text-secondary)]">
              <span>Partition Height</span>
              <span className="font-mono text-[var(--arch-text)]">
                {selectedPartition.heightMm} mm
              </span>
            </div>
            <input
              type="range"
              min={900}
              max={room.ceilingHeightMm}
              step={100}
              value={selectedPartition.heightMm}
              onPointerDown={() => snapshotHistory()}
              onChange={(e) =>
                updateRoom(
                  (r) => ({
                    ...r,
                    partitions: r.partitions.map((p) =>
                      p.id === selectedPartition.id
                        ? { ...p, heightMm: Number(e.target.value) }
                        : p
                    ),
                  }),
                  false
                )
              }
              className="arch-slider w-full"
            />
          </label>

          <label className="block">
            <div className="mb-0.5 flex justify-between text-[11px] text-[var(--arch-text-secondary)]">
              <span>Thickness</span>
              <span className="font-mono text-[var(--arch-text)]">
                {selectedPartition.thicknessMm} mm
              </span>
            </div>
            <input
              type="range"
              min={80}
              max={300}
              step={20}
              value={selectedPartition.thicknessMm}
              onPointerDown={() => snapshotHistory()}
              onChange={(e) =>
                updateRoom(
                  (r) => ({
                    ...r,
                    partitions: r.partitions.map((p) =>
                      p.id === selectedPartition.id
                        ? { ...p, thicknessMm: Number(e.target.value) }
                        : p
                    ),
                  }),
                  false
                )
              }
              className="arch-slider w-full"
            />
          </label>

          <label className="block">
            <span className="text-[11px] text-[var(--arch-text-secondary)]">Partition Material</span>
            <select
              value={selectedPartition.materialId}
              onChange={(e) =>
                updateRoom((r) => ({
                  ...r,
                  partitions: r.partitions.map((p) =>
                    p.id === selectedPartition.id
                      ? { ...p, materialId: e.target.value }
                      : p
                  ),
                }))
              }
              className="mt-1 w-full border border-[var(--arch-border)] bg-[var(--arch-surface)] px-2 py-1 text-xs text-[var(--arch-text)]"
            >
              {wallMaterials.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name} (NRC {m.acousticAbsorption.nrc.toFixed(2)})
                </option>
              ))}
            </select>
          </label>
        </div>
      );
    }

    if (selectedWallSide) {
      const isNS = selectedWallSide === 'north' || selectedWallSide === 'south';
      const wallSpanMm = getWallLengthMm(room, selectedWallSide);
      return (
        <div className="space-y-2.5">
          <div className="flex items-center justify-between border-b border-[var(--arch-border)] pb-2">
            <div>
              <div className="text-xs font-semibold uppercase text-[var(--arch-text)]">
                {selectedWallSide} Wall
              </div>
              <div className="font-mono text-[10px] text-[var(--arch-text-secondary)]">
                Azimuth {Math.round(getWallOutwardAzimuthDeg(selectedWallSide, room.orientationDeg))}° ·{' '}
                {wallSpanMm} mm
              </div>
            </div>
          </div>

          <PropertyGroup title="Wall Dimensions" defaultOpen={true}>
            <label className="block">
              <div className="mb-0.5 flex justify-between text-[11px] text-[var(--arch-text-secondary)]">
                <span>Length</span>
                <span className="font-mono text-[var(--arch-text)] tabular-nums">
                  {wallSpanMm} mm
                </span>
              </div>
              <input
                type="range"
                aria-label="Wall length"
                min={2500}
                max={isNS ? 12000 : 10000}
                step={100}
                value={wallSpanMm}
                onPointerDown={() => snapshotHistory()}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  updateRoom(
                    (r) => (isNS ? { ...r, lengthMm: val } : { ...r, widthMm: val }),
                    false
                  );
                }}
                className="arch-slider w-full"
              />
            </label>

            <label className="block">
              <div className="mb-0.5 flex justify-between text-[11px] text-[var(--arch-text-secondary)]">
                <span>Height</span>
                <span className="font-mono text-[var(--arch-text)] tabular-nums">
                  {room.ceilingHeightMm} mm
                </span>
              </div>
              <input
                type="range"
                aria-label="Wall height"
                min={2200}
                max={5500}
                step={50}
                value={room.ceilingHeightMm}
                onPointerDown={() => snapshotHistory()}
                onChange={(e) =>
                  updateRoom((r) => ({ ...r, ceilingHeightMm: Number(e.target.value) }), false)
                }
                className="arch-slider w-full"
              />
            </label>

            <label className="block">
              <div className="mb-0.5 flex justify-between text-[11px] text-[var(--arch-text-secondary)]">
                <span>Thickness</span>
                <span className="font-mono text-[var(--arch-text)] tabular-nums">
                  {room.wallThicknessMm} mm
                </span>
              </div>
              <input
                type="range"
                aria-label="Wall thickness"
                min={120}
                max={500}
                step={20}
                value={room.wallThicknessMm}
                onPointerDown={() => snapshotHistory()}
                onChange={(e) =>
                  updateRoom((r) => ({ ...r, wallThicknessMm: Number(e.target.value) }), false)
                }
                className="arch-slider w-full"
              />
            </label>
          </PropertyGroup>

          <PropertyGroup title="Material & Openings" defaultOpen={true}>
            <label className="block">
              <span className="text-[11px] text-[var(--arch-text-secondary)]">Material</span>
              <select
                value={room.wallMaterialId}
                onChange={(e) => updateRoom((r) => ({ ...r, wallMaterialId: e.target.value }), true)}
                className="mt-1 w-full border border-[var(--arch-border)] bg-[var(--arch-surface)] px-2 py-1 text-xs text-[var(--arch-text)]"
              >
                {wallMaterials.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} (λ={m.thermalConductivity})
                  </option>
                ))}
              </select>
            </label>

            <div className="grid grid-cols-2 gap-1.5 pt-0.5">
              <button
                type="button"
                onClick={() => addWindow(selectedWallSide)}
                className="border border-[var(--arch-border)] bg-[var(--arch-bg)] px-2 py-1.5 text-[11px] font-medium text-[var(--arch-text)] hover:border-[var(--arch-text)] cursor-pointer"
              >
                + Window Here
              </button>
              <button
                type="button"
                onClick={() => addDoor(selectedWallSide)}
                className="border border-[var(--arch-border)] bg-[var(--arch-bg)] px-2 py-1.5 text-[11px] font-medium text-[var(--arch-text)] hover:border-[var(--arch-text)] cursor-pointer"
              >
                + Door Here
              </button>
            </div>
          </PropertyGroup>
        </div>
      );
    }

    if (selectedElement?.kind === 'sound_source' || selectedElement?.kind === 'sound_receiver') {
      const isSource = selectedElement.kind === 'sound_source';
      return (
        <div className="space-y-3">
          <div className="border-b border-[var(--arch-border)] pb-2 text-xs font-semibold text-[var(--arch-text)]">
            {isSource ? 'Acoustic Source Position' : 'Acoustic Receiver Position'}
          </div>
          <label className="block">
            <div className="mb-0.5 flex justify-between text-[11px] text-[var(--arch-text-secondary)]">
              <span>X Coordinate</span>
              <span className="font-mono text-[var(--arch-text)]">
                {isSource ? acoustics.sourceXMm : acoustics.receiverXMm} mm
              </span>
            </div>
            <input
              type="range"
              min={300}
              max={room.lengthMm - 300}
              step={50}
              value={isSource ? acoustics.sourceXMm : acoustics.receiverXMm}
              onChange={(e) =>
                updateAcoustics(
                  isSource
                    ? { sourceXMm: Number(e.target.value) }
                    : { receiverXMm: Number(e.target.value) }
                )
              }
              className="arch-slider w-full"
            />
          </label>
          <label className="block">
            <div className="mb-0.5 flex justify-between text-[11px] text-[var(--arch-text-secondary)]">
              <span>Y Coordinate</span>
              <span className="font-mono text-[var(--arch-text)]">
                {isSource ? acoustics.sourceYMm : acoustics.receiverYMm} mm
              </span>
            </div>
            <input
              type="range"
              min={300}
              max={room.widthMm - 300}
              step={50}
              value={isSource ? acoustics.sourceYMm : acoustics.receiverYMm}
              onChange={(e) =>
                updateAcoustics(
                  isSource
                    ? { sourceYMm: Number(e.target.value) }
                    : { receiverYMm: Number(e.target.value) }
                )
              }
              className="arch-slider w-full"
            />
          </label>
          {isSource && (
            <label className="block">
              <div className="mb-0.5 flex justify-between text-[11px] text-[var(--arch-text-secondary)]">
                <span>Source Power</span>
                <span className="font-mono text-[var(--arch-text)]">{acoustics.sourcePowerDb} dB</span>
              </div>
              <input
                type="range"
                min={45}
                max={95}
                step={1}
                value={acoustics.sourcePowerDb}
                onChange={(e) => updateAcoustics({ sourcePowerDb: Number(e.target.value) })}
                className="arch-slider w-full"
              />
            </label>
          )}
        </div>
      );
    }

    // Room Envelope or Empty Selection Fallback
    return (
      <div className="space-y-3">
        <div className="flex items-center justify-between border-b border-[var(--arch-border)] pb-2">
          <div>
            <div className="text-xs font-semibold text-[var(--arch-text)]">Room Enclosure</div>
            <div className="font-mono text-[10px] text-[var(--arch-text-secondary)]">
              {roomMetrics.floorAreaM2.toFixed(1)} m² · {roomMetrics.volumeM3.toFixed(1)} m³ · WWR{' '}
              {roomMetrics.windowToWallRatioPct.toFixed(0)}%
            </div>
          </div>
        </div>

        <label className="block">
          <div className="mb-0.5 flex justify-between text-[11px] text-[var(--arch-text-secondary)]">
            <span>Wall Thickness</span>
            <span className="font-mono text-[var(--arch-text)]">{room.wallThicknessMm} mm</span>
          </div>
          <input
            type="range"
            min={120}
            max={500}
            step={20}
            value={room.wallThicknessMm}
            onPointerDown={() => snapshotHistory()}
            onChange={(e) =>
              updateRoom((r) => ({ ...r, wallThicknessMm: Number(e.target.value) }), false)
            }
            className="arch-slider w-full"
          />
        </label>

        <label className="block">
          <div className="mb-0.5 flex justify-between text-[11px] text-[var(--arch-text-secondary)]">
            <span>Insulation Thickness</span>
            <span className="font-mono text-[var(--arch-text)]">
              {room.insulationThicknessMm} mm
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={300}
            step={10}
            value={room.insulationThicknessMm}
            onPointerDown={() => snapshotHistory()}
            onChange={(e) =>
              updateRoom((r) => ({ ...r, insulationThicknessMm: Number(e.target.value) }), false)
            }
            className="arch-slider w-full"
          />
        </label>

        <label className="block">
          <span className="text-[11px] text-[var(--arch-text-secondary)]">Primary Wall Material</span>
          <select
            value={room.wallMaterialId}
            onChange={(e) => updateRoom((r) => ({ ...r, wallMaterialId: e.target.value }))}
            className="mt-1 w-full border border-[var(--arch-border)] bg-[var(--arch-surface)] px-2 py-1 text-xs text-[var(--arch-text)]"
          >
            {wallMaterials.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
        </label>

        <label className="block">
          <span className="text-[11px] text-[var(--arch-text-secondary)]">Ceiling Finish</span>
          <select
            value={room.ceilingMaterialId}
            onChange={(e) => updateRoom((r) => ({ ...r, ceilingMaterialId: e.target.value }))}
            className="mt-1 w-full border border-[var(--arch-border)] bg-[var(--arch-surface)] px-2 py-1 text-xs text-[var(--arch-text)]"
          >
            {ceilingMaterials.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
        </label>

        <button
          type="button"
          onClick={() => setMaterialModalOpen(true)}
          className="w-full border border-[var(--arch-border)] bg-[var(--arch-bg)] px-2.5 py-1.5 text-xs font-medium text-[var(--arch-text)] hover:border-[var(--arch-text)] cursor-pointer"
        >
          Browse Material Library
        </button>
      </div>
    );
  };

  // ==================== SOLAR INSPECTOR ====================
  const renderSolarInspector = () => (
    <div className="space-y-3">
      {renderWarningsBanner(solarResult.warnings)}

      <SunPathWidget
        solar={solar}
        buildingOrientationDeg={room.orientationDeg}
        onChangeHour={(h) => updateSolar({ hourDecimal: h })}
      />

      <div className="space-y-2 border-b border-[var(--arch-border)] pb-2.5">
        <div className="text-xs font-semibold text-[var(--arch-text)]">Location & Season</div>
        <select
          value={solar.locationName}
          onChange={(e) => {
            const c = PRESET_CITIES.find((x) => x.name === e.target.value);
            if (c)
              updateSolar({
                locationName: c.name,
                latitude: c.lat,
                longitude: c.lon,
                timezoneOffsetHours: c.tz,
              });
          }}
          className="w-full border border-[var(--arch-border)] bg-[var(--arch-surface)] px-2 py-1.5 text-xs text-[var(--arch-text)]"
        >
          {PRESET_CITIES.map((c) => (
            <option key={c.name} value={c.name}>
              {c.name}
            </option>
          ))}
        </select>

        <div className="grid grid-cols-3 gap-1.5">
          <label className="block">
            <span className="text-[10px] text-[var(--arch-text-secondary)]">Lat (°)</span>
            <input
              type="number"
              min={-66}
              max={66}
              step={0.5}
              value={solar.latitude}
              onChange={(e) => updateSolar({ latitude: Number(e.target.value) })}
              className="mt-0.5 w-full border border-[var(--arch-border)] bg-[var(--arch-surface)] px-1.5 py-1 font-mono text-xs text-[var(--arch-text)]"
            />
          </label>
          <label className="block">
            <span className="text-[10px] text-[var(--arch-text-secondary)]">Lon (°)</span>
            <input
              type="number"
              min={-180}
              max={180}
              step={0.5}
              value={solar.longitude}
              onChange={(e) => updateSolar({ longitude: Number(e.target.value) })}
              className="mt-0.5 w-full border border-[var(--arch-border)] bg-[var(--arch-surface)] px-1.5 py-1 font-mono text-xs text-[var(--arch-text)]"
            />
          </label>
          <label className="block">
            <span className="text-[10px] text-[var(--arch-text-secondary)]">UTC (h)</span>
            <input
              type="number"
              min={-12}
              max={14}
              step={1}
              value={solar.timezoneOffsetHours ?? 1}
              onChange={(e) => updateSolar({ timezoneOffsetHours: Number(e.target.value) })}
              className="mt-0.5 w-full border border-[var(--arch-border)] bg-[var(--arch-surface)] px-1.5 py-1 font-mono text-xs text-[var(--arch-text)]"
            />
          </label>
        </div>

        <div className="grid grid-cols-3 gap-1">
          {[
            { label: 'Summer', month: 6, day: 21 },
            { label: 'Equinox', month: 3, day: 21 },
            { label: 'Winter', month: 12, day: 21 },
          ].map((s) => (
            <button
              key={s.label}
              type="button"
              onClick={() => updateSolar({ month: s.month, day: s.day })}
              className={`border px-2 py-1 text-[11px] cursor-pointer ${
                solar.month === s.month
                  ? 'border-[var(--arch-text)] bg-[var(--arch-text)] text-[var(--arch-surface)]'
                  : 'border-[var(--arch-border)] text-[var(--arch-text-secondary)] hover:text-[var(--arch-text)]'
              }`}
            >
              {s.label}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-1.5 font-mono text-[11px] tabular-nums">
        <div className="flex justify-between">
          <span className="text-[var(--arch-text-secondary)]">Sunlit Floor</span>
          <span className="text-[var(--arch-text)]">
            {solarResult.totalSunlitFloorAreaM2.toFixed(2)} m² ({solarResult.sunlitFloorPct.toFixed(0)}%)
          </span>
        </div>
        <div className="flex justify-between">
          <span className="text-[var(--arch-text-secondary)]">Overhang Shading</span>
          <span className="text-[var(--arch-text)]">
            {solarResult.shadingPerformancePct.toFixed(0)}%
          </span>
        </div>
        <div className="flex justify-between">
          <span className="text-[var(--arch-text-secondary)]">Est. Solar Gain</span>
          <span className="text-[#F59E0B] font-semibold">{solarResult.totalSolarGainW} W</span>
        </div>
        <div className="border border-[var(--arch-border)] bg-[var(--arch-bg)] p-2 text-[10px]">
          <div className="mb-1 text-[var(--arch-text-secondary)]">Facade Irradiance (W/m²)</div>
          <div className="grid grid-cols-4 gap-1 text-[var(--arch-text)]">
            <span>N:{Math.round(solarResult.wallIrradianceWm2.north)}</span>
            <span>S:{Math.round(solarResult.wallIrradianceWm2.south)}</span>
            <span>E:{Math.round(solarResult.wallIrradianceWm2.east)}</span>
            <span>W:{Math.round(solarResult.wallIrradianceWm2.west)}</span>
          </div>
        </div>
      </div>

      <p className="border border-[var(--arch-border)] bg-[var(--arch-bg)] p-2 text-[10px] leading-relaxed text-[var(--arch-text-secondary)]">
        {solarResult.assumptionNote}
      </p>
    </div>
  );

  // ==================== WIND INSPECTOR ====================
  const renderWindInspector = () => (
    <div className="space-y-3">
      {renderWarningsBanner(windResult.warnings)}

      <div className="space-y-2.5 border-b border-[var(--arch-border)] pb-3">
        <div className="text-xs font-semibold text-[var(--arch-text)]">Wind Parameters</div>

        <label className="block">
          <div className="mb-0.5 flex justify-between text-[11px] text-[var(--arch-text-secondary)]">
            <span>Wind Direction (From)</span>
            <span className="font-mono text-[var(--arch-text)]">
              {wind.directionDeg}° ({formatCompassLabel(wind.directionDeg)})
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={355}
            step={5}
            value={wind.directionDeg}
            onChange={(e) => updateWind({ directionDeg: Number(e.target.value) })}
            className="arch-slider w-full"
          />
        </label>

        <label className="block">
          <div className="mb-0.5 flex justify-between text-[11px] text-[var(--arch-text-secondary)]">
            <span>Wind Speed</span>
            <span className="font-mono text-[var(--arch-text)]">{wind.speedMs.toFixed(1)} m/s</span>
          </div>
          <input
            type="range"
            min={0}
            max={15}
            step={0.5}
            value={wind.speedMs}
            onChange={(e) => updateWind({ speedMs: Number(e.target.value) })}
            className="arch-slider w-full"
          />
        </label>

        <label className="block">
          <span className="text-[11px] text-[var(--arch-text-secondary)]">Terrain Exposure</span>
          <select
            value={wind.terrainRoughness}
            onChange={(e) =>
              updateWind({ terrainRoughness: e.target.value as 'open' | 'suburban' | 'urban' })
            }
            className="mt-1 w-full border border-[var(--arch-border)] bg-[var(--arch-surface)] px-2 py-1 text-xs text-[var(--arch-text)]"
          >
            <option value="open">Open Country (1.00×)</option>
            <option value="suburban">Suburban (0.76×)</option>
            <option value="urban">Dense Urban (0.56×)</option>
          </select>
        </label>

        <div className="grid grid-cols-2 gap-2">
          <label className="block">
            <span className="text-[10px] text-[var(--arch-text-secondary)]">Cd</span>
            <input
              type="number"
              min={0.4}
              max={0.9}
              step={0.02}
              value={wind.dischargeCoeffCd ?? 0.62}
              onChange={(e) => updateWind({ dischargeCoeffCd: Number(e.target.value) })}
              className="mt-0.5 w-full border border-[var(--arch-border)] bg-[var(--arch-surface)] px-1.5 py-1 font-mono text-xs text-[var(--arch-text)]"
            />
          </label>
          <label className="block">
            <span className="text-[10px] text-[var(--arch-text-secondary)]">Cp Mode</span>
            <select
              value={wind.cpMode ?? 'auto'}
              onChange={(e) => updateWind({ cpMode: e.target.value as 'auto' | 'custom' })}
              className="mt-0.5 w-full border border-[var(--arch-border)] bg-[var(--arch-surface)] px-1.5 py-1 font-mono text-xs text-[var(--arch-text)]"
            >
              <option value="auto">Auto</option>
              <option value="custom">Custom</option>
            </select>
          </label>
        </div>

        {wind.cpMode === 'custom' && (
          <div className="grid grid-cols-2 gap-2">
            <label className="block">
              <span className="text-[10px] text-[var(--arch-text-secondary)]">Windward Cp</span>
              <input
                type="number"
                min={0.1}
                max={1.0}
                step={0.05}
                value={wind.windwardCp ?? 0.7}
                onChange={(e) => updateWind({ windwardCp: Number(e.target.value) })}
                className="mt-0.5 w-full border border-[var(--arch-border)] bg-[var(--arch-surface)] px-1.5 py-1 font-mono text-xs text-[var(--arch-text)]"
              />
            </label>
            <label className="block">
              <span className="text-[10px] text-[var(--arch-text-secondary)]">Leeward Cp</span>
              <input
                type="number"
                min={-0.9}
                max={0.0}
                step={0.05}
                value={wind.leewardCp ?? -0.35}
                onChange={(e) => updateWind({ leewardCp: Number(e.target.value) })}
                className="mt-0.5 w-full border border-[var(--arch-border)] bg-[var(--arch-surface)] px-1.5 py-1 font-mono text-xs text-[var(--arch-text)]"
              />
            </label>
          </div>
        )}
      </div>

      {/* Quick Aperture Openness */}
      <div className="space-y-2 border-b border-[var(--arch-border)] pb-3">
        <div className="text-xs font-semibold text-[var(--arch-text)]">Aperture Openings</div>
        {room.windows.map((w) => (
          <label key={w.id} className="block">
            <div className="mb-0.5 flex justify-between text-[11px] text-[var(--arch-text-secondary)]">
              <span className="truncate">{w.name}</span>
              <span className="font-mono text-[var(--arch-text)]">{w.openPercentage}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              step={5}
              value={w.openPercentage}
              onChange={(e) =>
                updateRoom((r) => ({
                  ...r,
                  windows: r.windows.map((item) =>
                    item.id === w.id ? { ...item, openPercentage: Number(e.target.value) } : item
                  ),
                }))
              }
              className="arch-slider w-full"
            />
          </label>
        ))}
        {room.doors.map((d) => (
          <label key={d.id} className="block">
            <div className="mb-0.5 flex justify-between text-[11px] text-[var(--arch-text-secondary)]">
              <span className="truncate">{d.name}</span>
              <span className="font-mono text-[var(--arch-text)]">{d.openPercentage}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              step={5}
              value={d.openPercentage}
              onChange={(e) =>
                updateRoom((r) => ({
                  ...r,
                  doors: r.doors.map((item) =>
                    item.id === d.id ? { ...item, openPercentage: Number(e.target.value) } : item
                  ),
                }))
              }
              className="arch-slider w-full"
            />
          </label>
        ))}
      </div>

      {/* Solved Multi-Aperture Readouts */}
      <div className="space-y-1 font-mono text-[11px] tabular-nums">
        <div className="flex justify-between">
          <span className="text-[var(--arch-text-secondary)]">Regime</span>
          <span className="text-[#0284C7] font-medium">
            {windResult.ventilationMode.replace('_', ' ')}
          </span>
        </div>
        <div className="flex justify-between">
          <span className="text-[var(--arch-text-secondary)]">Inlets / Outlets</span>
          <span className="text-[var(--arch-text)]">
            {windResult.inletCount} ({windResult.inletAreaM2.toFixed(2)}m²) /{' '}
            {windResult.outletCount} ({windResult.outletAreaM2.toFixed(2)}m²)
          </span>
        </div>
        <div className="flex justify-between">
          <span className="text-[var(--arch-text-secondary)]">Internal Pressure (Pi)</span>
          <span className="text-[var(--arch-text)]">
            {windResult.internalPressurePa.toFixed(2)} Pa (Cpi {windResult.internalCp.toFixed(2)})
          </span>
        </div>
        <div className="flex justify-between">
          <span className="text-[var(--arch-text-secondary)]">Stack Buoyancy ΔP</span>
          <span className="text-[var(--arch-text)]">{windResult.stackPressurePa.toFixed(2)} Pa</span>
        </div>
        <div className="flex justify-between">
          <span className="text-[var(--arch-text-secondary)]">Airflow Rate</span>
          <span className="text-[var(--arch-text)]">{windResult.estimatedAirflowM3H.toFixed(0)} m³/h</span>
        </div>
        <div className="flex justify-between">
          <span className="text-[var(--arch-text-secondary)]">Air Exchange</span>
          <span className="text-[#06B6D4] font-semibold">{windResult.estimatedAch.toFixed(1)} ACH</span>
        </div>
      </div>

      <p className="border border-[var(--arch-border)] bg-[var(--arch-bg)] p-2 text-[10px] leading-relaxed text-[var(--arch-text-secondary)]">
        {windResult.assumptionNote}
      </p>
    </div>
  );

  // ==================== THERMAL INSPECTOR ====================
  const renderThermalInspector = () => {
    const layersList = room.wallLayers || [];
    const minT = Math.min(thermal.externalTempC, thermal.internalTempC, thermal.groundTempC ?? 11);
    const maxT = Math.max(thermal.externalTempC, thermal.internalTempC, thermal.groundTempC ?? 11);
    const rangeT = Math.max(1, maxT - minT);

    return (
      <div className="space-y-3">
        {renderWarningsBanner(thermalResult.warnings)}

        <div className="space-y-2 border-b border-[var(--arch-border)] pb-3">
          <div className="text-xs font-semibold text-[var(--arch-text)]">Boundary Temperatures</div>

          <label className="block">
            <div className="mb-0.5 flex justify-between text-[11px] text-[var(--arch-text-secondary)]">
              <span>External Air Temp</span>
              <span className="font-mono text-[var(--arch-text)]">{thermal.externalTempC} °C</span>
            </div>
            <input
              type="range"
              min={-20}
              max={45}
              step={1}
              value={thermal.externalTempC}
              onChange={(e) => updateThermal({ externalTempC: Number(e.target.value) })}
              className="arch-slider w-full"
            />
          </label>

          <label className="block">
            <div className="mb-0.5 flex justify-between text-[11px] text-[var(--arch-text-secondary)]">
              <span>Internal Setpoint</span>
              <span className="font-mono text-[var(--arch-text)]">{thermal.internalTempC} °C</span>
            </div>
            <input
              type="range"
              min={14}
              max={28}
              step={0.5}
              value={thermal.internalTempC}
              onChange={(e) => updateThermal({ internalTempC: Number(e.target.value) })}
              className="arch-slider w-full"
            />
          </label>

          <label className="block">
            <div className="mb-0.5 flex justify-between text-[11px] text-[var(--arch-text-secondary)]">
              <span>Subgrade Ground Temp</span>
              <span className="font-mono text-[var(--arch-text)]">
                {thermal.groundTempC ?? 11} °C
              </span>
            </div>
            <input
              type="range"
              min={2}
              max={24}
              step={1}
              value={thermal.groundTempC ?? 11}
              onChange={(e) => updateThermal({ groundTempC: Number(e.target.value) })}
              className="arch-slider w-full"
            />
          </label>

          <label className="flex items-center gap-2 text-xs text-[var(--arch-text)] cursor-pointer">
            <input
              type="checkbox"
              checked={thermal.includeSolarGain}
              onChange={(e) => updateThermal({ includeSolarGain: e.target.checked })}
            />
            <span>Include window solar heat gain</span>
          </label>
        </div>

        {/* Multi-Layer Wall Assembly */}
        <div className="space-y-2 border-b border-[var(--arch-border)] pb-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[var(--arch-text)]">Wall Assembly Layers</span>
            <button
              type="button"
              onClick={() =>
                syncWallLayers([
                  ...layersList,
                  {
                    id: `layer_${Date.now().toString(36)}`,
                    name: 'Cladding / Finish',
                    materialId: 'mat_timber_clt',
                    thicknessMm: 40,
                    role: 'cladding_ext',
                  },
                ])
              }
              className="flex items-center gap-1 border border-[var(--arch-border)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--arch-text)] hover:bg-[var(--arch-bg)] cursor-pointer"
            >
              <Plus className="h-3 w-3" /> Add Layer
            </button>
          </div>

          <div className="space-y-2">
            {layersList.map((layer, idx) => (
              <div
                key={layer.id}
                className="space-y-1 border border-[var(--arch-border)] bg-[var(--arch-bg)] p-2"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[10px] uppercase text-[var(--arch-text-secondary)]">
                    L{idx + 1} · {layer.role.replace('_', ' ')}
                  </span>
                  {layersList.length > 1 && (
                    <button
                      type="button"
                      onClick={() => syncWallLayers(layersList.filter((l) => l.id !== layer.id))}
                      aria-label={`Remove ${layer.name}`}
                      className="text-[var(--arch-text-secondary)] hover:text-red-600 cursor-pointer"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  )}
                </div>
                <select
                  value={layer.materialId}
                  onChange={(e) =>
                    syncWallLayers(
                      layersList.map((l) =>
                        l.id === layer.id ? { ...l, materialId: e.target.value } : l
                      )
                    )
                  }
                  className="w-full border border-[var(--arch-border)] bg-[var(--arch-surface)] px-1.5 py-1 text-[11px] text-[var(--arch-text)]"
                >
                  {opaqueEnvelopeMaterials.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name} (λ={m.thermalConductivity})
                    </option>
                  ))}
                </select>
                <div className="flex items-center gap-2">
                  <input
                    type="range"
                    min={0}
                    max={400}
                    step={10}
                    value={layer.thicknessMm}
                    onChange={(e) =>
                      syncWallLayers(
                        layersList.map((l) =>
                          l.id === layer.id ? { ...l, thicknessMm: Number(e.target.value) } : l
                        )
                      )
                    }
                    className="arch-slider flex-1"
                  />
                  <span className="w-14 text-right font-mono text-[10px] text-[var(--arch-text)]">
                    {layer.thicknessMm} mm
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Thermal Layer Gradient */}
        <div className="space-y-1.5 border border-[var(--arch-border)] bg-[var(--arch-bg)] p-2 font-mono text-[10px]">
          <div className="flex justify-between text-[var(--arch-text)]">
            <span className="font-semibold">Layer Temperature Profile</span>
            <span className="text-[var(--arch-text-secondary)]">
              {thermalResult.insulationPerformanceRating}
            </span>
          </div>
          {thermalResult.wallLayers.map((layer) => {
            const avgTemp = (layer.tempStartC + layer.tempEndC) / 2;
            const pct = Math.max(8, Math.min(100, ((avgTemp - minT) / rangeT) * 100));
            return (
              <div key={layer.label} className="space-y-0.5">
                <div className="flex items-center justify-between">
                  <span className="truncate pr-2 text-[var(--arch-text-secondary)]">{layer.label}</span>
                  <span className="text-[var(--arch-text)] tabular-nums">
                    {layer.tempStartC.toFixed(1)}° → {layer.tempEndC.toFixed(1)}°C
                  </span>
                </div>
                <div className="h-1 w-full bg-[var(--arch-border)]">
                  <div
                    className="h-full"
                    style={{
                      width: `${pct}%`,
                      backgroundColor: avgTemp > 14 ? '#EF4444' : avgTemp > 6 ? '#F59E0B' : '#3B82F6',
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>

        <div className="space-y-1 font-mono text-[11px] tabular-nums">
          <div className="flex justify-between">
            <span className="text-[var(--arch-text-secondary)]">Wall / Glazing U</span>
            <span className="text-[var(--arch-text)]">
              {thermalResult.opaqueWallUValueWm2K.toFixed(2)} /{' '}
              {thermalResult.glazingUValueWm2K.toFixed(2)} W/m²K
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-[var(--arch-text-secondary)]">Indoor Air / Operative T</span>
            <span className="text-[var(--arch-text)] font-semibold">
              {thermalResult.indoorAirTempC.toFixed(1)}° / {thermalResult.operativeTempC.toFixed(1)}°C
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-[var(--arch-text-secondary)]">Wall / Glass Surface T</span>
            <span className="text-[var(--arch-text)]">
              {thermalResult.wallSurfaceTempInteriorC.toFixed(1)}° /{' '}
              {thermalResult.glazingSurfaceTempInteriorC.toFixed(1)}°C
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-[var(--arch-text-secondary)]">Ext Sol-Air Temp</span>
            <span className="text-[var(--arch-text)]">
              {thermalResult.solAirTempExteriorC.toFixed(1)} °C
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-[var(--arch-text-secondary)]">Ventilation Flow</span>
            <span className="text-[var(--arch-text)]">
              {thermalResult.ventilationHeatFlowW >= 0 ? '+' : ''}
              {Math.round(thermalResult.ventilationHeatFlowW)} W
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-[var(--arch-text-secondary)]">Net Thermal Balance</span>
            <span className="font-semibold text-[var(--arch-text)]">
              {thermalResult.netThermalBalanceW >= 0 ? '+' : ''}
              {Math.round(thermalResult.netThermalBalanceW)} W
            </span>
          </div>
        </div>

        <p className="border border-[var(--arch-border)] bg-[var(--arch-bg)] p-2 text-[10px] leading-relaxed text-[var(--arch-text-secondary)]">
          {thermalResult.assumptionNote}
        </p>
      </div>
    );
  };

  // ==================== DAYLIGHT INSPECTOR ====================
  const renderDaylightInspector = () => (
    <div className="space-y-3">
      {renderWarningsBanner(daylightResult.warnings)}

      <div className="space-y-2.5 border-b border-[var(--arch-border)] pb-3">
        <div className="text-xs font-semibold text-[var(--arch-text)]">Sky & Workplane</div>

        <label className="block">
          <span className="text-[11px] text-[var(--arch-text-secondary)]">Sky Condition</span>
          <select
            value={daylight.skyCondition}
            onChange={(e) =>
              updateDaylight({
                skyCondition: e.target.value as 'clear' | 'partly_cloudy' | 'overcast',
              })
            }
            className="mt-1 w-full border border-[var(--arch-border)] bg-[var(--arch-surface)] px-2 py-1 text-xs text-[var(--arch-text)]"
          >
            <option value="clear">CIE Clear Sky</option>
            <option value="partly_cloudy">Partly Cloudy</option>
            <option value="overcast">CIE Overcast Sky</option>
          </select>
        </label>

        <label className="flex items-center gap-2 text-xs text-[var(--arch-text)] cursor-pointer">
          <input
            type="checkbox"
            checked={daylight.falseColorMode}
            onChange={(e) => updateDaylight({ falseColorMode: e.target.checked })}
          />
          <span>False-color lux scale</span>
        </label>

        <label className="block">
          <div className="mb-0.5 flex justify-between text-[11px] text-[var(--arch-text-secondary)]">
            <span>Horizon Obstruction</span>
            <span className="font-mono text-[var(--arch-text)]">
              {daylight.obstructionAngleDeg ?? 10}°
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={60}
            step={5}
            value={daylight.obstructionAngleDeg ?? 10}
            onChange={(e) => updateDaylight({ obstructionAngleDeg: Number(e.target.value) })}
            className="arch-slider w-full"
          />
        </label>

        <label className="block">
          <div className="mb-0.5 flex justify-between text-[11px] text-[var(--arch-text-secondary)]">
            <span>Glare Threshold</span>
            <span className="font-mono text-[var(--arch-text)]">
              {daylight.glareThresholdLux} lux
            </span>
          </div>
          <input
            type="range"
            min={1000}
            max={5000}
            step={250}
            value={daylight.glareThresholdLux}
            onChange={(e) => updateDaylight({ glareThresholdLux: Number(e.target.value) })}
            className="arch-slider w-full"
          />
        </label>
      </div>

      <div className="space-y-1 font-mono text-[11px] tabular-nums">
        <div className="flex justify-between">
          <span className="text-[var(--arch-text-secondary)]">Mean Illuminance</span>
          <span className="text-[#EAB308] font-semibold">{daylightResult.meanLux} lux</span>
        </div>
        <div className="flex justify-between">
          <span className="text-[var(--arch-text-secondary)]">Min / Max Lux</span>
          <span className="text-[var(--arch-text)]">
            {daylightResult.minLux} / {daylightResult.maxLux} lux
          </span>
        </div>
        <div className="flex justify-between">
          <span className="text-[var(--arch-text-secondary)]">Daylight Factor</span>
          <span className="text-[var(--arch-text)]">
            {daylightResult.meanDaylightFactorPct.toFixed(1)}%
          </span>
        </div>
        <div className="flex justify-between">
          <span className="text-[var(--arch-text-secondary)]">Uniformity</span>
          <span className="text-[var(--arch-text)]">
            {daylightResult.uniformityRatio.toFixed(2)}
          </span>
        </div>
        <div className="flex justify-between">
          <span className="text-[var(--arch-text-secondary)]">Glare Zone</span>
          <span className="text-[var(--arch-text)]">{daylightResult.glareZonePct.toFixed(1)}%</span>
        </div>
      </div>

      <p className="border border-[var(--arch-border)] bg-[var(--arch-bg)] p-2 text-[10px] leading-relaxed text-[var(--arch-text-secondary)]">
        {daylightResult.assumptionNote}
      </p>
    </div>
  );

  // ==================== ACOUSTICS INSPECTOR ====================
  const renderAcousticsInspector = () => (
    <div className="space-y-3">
      {renderWarningsBanner(acousticResult.warnings)}

      <div className="space-y-2.5 border-b border-[var(--arch-border)] pb-3">
        <div className="text-xs font-semibold text-[var(--arch-text)]">Octave Band & Finishes</div>

        <div className="grid grid-cols-3 gap-1">
          {([125, 500, 2000] as const).map((freq) => (
            <button
              key={freq}
              type="button"
              onClick={() => updateAcoustics({ frequencyHz: freq })}
              className={`border py-1 font-mono text-[11px] cursor-pointer ${
                acoustics.frequencyHz === freq
                  ? 'border-[#8B5CF6] bg-[#8B5CF6] text-white'
                  : 'border-[var(--arch-border)] text-[var(--arch-text-secondary)]'
              }`}
            >
              {freq} Hz
            </button>
          ))}
        </div>

        <label className="block">
          <span className="text-[11px] text-[var(--arch-text-secondary)]">Ceiling Finish</span>
          <select
            value={room.ceilingMaterialId}
            onChange={(e) => updateRoom((r) => ({ ...r, ceilingMaterialId: e.target.value }))}
            className="mt-1 w-full border border-[var(--arch-border)] bg-[var(--arch-surface)] px-2 py-1 text-xs text-[var(--arch-text)]"
          >
            {ceilingMaterials.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name} (NRC {m.acousticAbsorption.nrc.toFixed(2)})
              </option>
            ))}
          </select>
        </label>

        <label className="block">
          <span className="text-[11px] text-[var(--arch-text-secondary)]">Wall Finish</span>
          <select
            value={room.wallMaterialId}
            onChange={(e) => updateRoom((r) => ({ ...r, wallMaterialId: e.target.value }))}
            className="mt-1 w-full border border-[var(--arch-border)] bg-[var(--arch-surface)] px-2 py-1 text-xs text-[var(--arch-text)]"
          >
            {wallMaterials.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name} (NRC {m.acousticAbsorption.nrc.toFixed(2)})
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="space-y-1 font-mono text-[11px] tabular-nums">
        <div className="flex justify-between">
          <span className="text-[var(--arch-text-secondary)]">Sabine RT60</span>
          <span className="text-[#8B5CF6] font-semibold">
            {acousticResult.rt60SabineSec.toFixed(2)} s
          </span>
        </div>
        <div className="flex justify-between">
          <span className="text-[var(--arch-text-secondary)]">Eyring RT60</span>
          <span className="text-[var(--arch-text)]">
            {acousticResult.rt60EyringSec.toFixed(2)} s
          </span>
        </div>
        <div className="flex justify-between">
          <span className="text-[var(--arch-text-secondary)]">Receiver SPL</span>
          <span className="text-[var(--arch-text)]">
            {acousticResult.totalSplAtReceiverDb.toFixed(1)} dB
          </span>
        </div>
        <div className="flex justify-between">
          <span className="text-[var(--arch-text-secondary)]">Speech Clarity</span>
          <span className="text-[var(--arch-text)]">{acousticResult.speechClarityRating}</span>
        </div>
      </div>

      <p className="border border-[var(--arch-border)] bg-[var(--arch-bg)] p-2 text-[10px] leading-relaxed text-[var(--arch-text-secondary)]">
        {acousticResult.assumptionNote}
      </p>
    </div>
  );

  // ==================== SETTINGS INSPECTOR ====================
  const renderSettingsInspector = () => (
    <div className="space-y-3">
      <div className="text-xs font-semibold text-[var(--arch-text)]">Project Settings</div>
      <label className="block">
        <span className="text-[11px] text-[var(--arch-text-secondary)]">Dimension Units</span>
        <select
          value={activeProject.units.dimensions}
          onChange={(e) =>
            updateActiveProject((p) => ({
              ...p,
              units: { ...p.units, dimensions: e.target.value as 'mm' | 'm' },
            }))
          }
          className="mt-1 w-full border border-[var(--arch-border)] bg-[var(--arch-surface)] px-2 py-1.5 text-xs text-[var(--arch-text)]"
        >
          <option value="mm">Millimeters (mm)</option>
          <option value="m">Meters (m)</option>
        </select>
      </label>

      <label className="block">
        <span className="text-[11px] text-[var(--arch-text-secondary)]">Project Description</span>
        <textarea
          rows={3}
          value={activeProject.description}
          onChange={(e) =>
            updateActiveProject((p) => ({ ...p, description: e.target.value }), false)
          }
          className="mt-1 w-full border border-[var(--arch-border)] bg-[var(--arch-surface)] p-2 text-xs text-[var(--arch-text)]"
        />
      </label>

      <div className="space-y-1 border-t border-[var(--arch-border)] pt-2 text-xs text-[var(--arch-text)]">
        <div className="text-[11px] font-semibold text-[var(--arch-text-secondary)]">
          Reference & Drawing Layers
        </div>
        {(
          [
            ['furnitureRef', 'Scale Desk Reference'],
            ['compass', 'North Compass Indicator'],
            ['grid', 'Technical Grid'],
            ['dimensions', 'Architectural Dimensions'],
          ] as const
        ).map(([key, label]) => (
          <label key={key} className="flex items-center justify-between py-0.5 cursor-pointer">
            <span>{label}</span>
            <input
              type="checkbox"
              checked={Boolean(layers[key])}
              onChange={(e) => updateLayers({ [key]: e.target.checked })}
            />
          </label>
        ))}
      </div>

      <div className="grid grid-cols-2 gap-1.5 border-t border-[var(--arch-border)] pt-3">
        <button
          type="button"
          onClick={() =>
            saveCurrentAsAlternative(
              `Scheme ${String.fromCharCode(65 + activeProject.alternatives.length)}`,
              `Captured from ${activeModule} module`
            )
          }
          className="border border-[var(--arch-border)] bg-[var(--arch-bg)] px-2 py-1.5 text-[11px] font-medium text-[var(--arch-text)] hover:border-[var(--arch-text)] cursor-pointer"
        >
          Capture Scheme
        </button>
        <button
          type="button"
          onClick={resetActiveProjectToDefault}
          className="border border-[var(--arch-border)] bg-[var(--arch-bg)] px-2 py-1.5 text-[11px] text-[var(--arch-text-secondary)] hover:text-red-600 cursor-pointer"
        >
          Reset Model
        </button>
      </div>
    </div>
  );

  const tabMode = activeInspectorTab || 'element';

  return (
    <aside
      aria-label="Properties inspector"
      className="flex h-full w-full lg:w-76 shrink-0 flex-col border-l border-[var(--arch-border)] bg-[var(--arch-surface)]"
    >
      {/* Compact Header with Mode Tabs & Close */}
      <div className="flex items-center justify-between border-b border-[var(--arch-border)] px-3 py-2">
        <div className="flex items-center gap-1">
          {(
            [
              { id: 'element', label: 'Properties' },
              { id: 'physics', label: 'Physics' },
              { id: 'settings', label: 'Settings' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveInspectorTab(t.id)}
              className={`px-2 py-0.5 text-[11px] cursor-pointer ${
                tabMode === t.id
                  ? 'bg-[var(--arch-text)] text-[var(--arch-surface)] font-medium'
                  : 'text-[var(--arch-text-secondary)] hover:text-[var(--arch-text)]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-1.5">
          {isPhysicsUpdating && (
            <span className="font-mono text-[9px] text-[var(--arch-text-secondary)] whitespace-nowrap">
              Updating…
            </span>
          )}
          <button
            type="button"
            onClick={handleDismiss}
            aria-label="Close properties panel"
            title="Close properties panel"
            className="flex h-6 w-6 items-center justify-center border border-transparent text-[var(--arch-text-secondary)] hover:border-[var(--arch-border)] hover:text-[var(--arch-text)] cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Physics Module Sub-Tabs */}
      {tabMode === 'physics' && (
        <div className="grid grid-cols-5 border-b border-[var(--arch-border)] bg-[var(--arch-bg)] text-[10px]">
          {PHYSICS_TABS.map((pt) => (
            <button
              key={pt.id}
              type="button"
              onClick={() => setActiveModule(pt.id)}
              className={`py-1.5 text-center cursor-pointer ${
                activeModule === pt.id
                  ? 'bg-[var(--arch-surface)] font-semibold text-[var(--arch-text)] border-b-2 border-[var(--arch-text)]'
                  : 'text-[var(--arch-text-secondary)] hover:text-[var(--arch-text)]'
              }`}
            >
              {pt.label}
            </button>
          ))}
        </div>
      )}

      {/* Inspector Content */}
      <div className="flex-1 overflow-y-auto p-3.5">
        {tabMode === 'element' && renderElementInspector()}
        {tabMode === 'physics' && (
          <>
            {(activeModule === 'solar' || activeModule === 'model' || activeModule === 'materials' || activeModule === 'layers' || activeModule === 'settings') &&
              renderSolarInspector()}
            {activeModule === 'wind' && renderWindInspector()}
            {activeModule === 'thermal' && renderThermalInspector()}
            {activeModule === 'daylight' && renderDaylightInspector()}
            {activeModule === 'acoustics' && renderAcousticsInspector()}
          </>
        )}
        {tabMode === 'settings' && renderSettingsInspector()}
      </div>
    </aside>
  );
};
