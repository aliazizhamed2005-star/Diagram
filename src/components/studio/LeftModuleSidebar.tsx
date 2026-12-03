import React, { useState } from 'react';
import {
  Box,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  FlipHorizontal,
  Lightbulb,
  Palette,
  Plus,
  Scissors,
  SlidersHorizontal,
  Sun,
  Thermometer,
  Volume2,
  Wind,
} from 'lucide-react';
import { useStudioStore } from '../../state/useStudioStore';
import { computeRoomMetrics } from '../../geometry/roomGeometry';
import type { SimulationModule } from '../../types/archlab';

interface LeftModuleSidebarProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  onOpenInspector?: () => void;
}

const PHYSICS_MODULES: Array<{
  id: SimulationModule;
  label: string;
  layerKey: 'solarRays' | 'airflowVectors' | 'thermalOverlay' | 'daylightHeatmap' | 'acousticRays';
  icon: React.FC<{ className?: string }>;
  accent: string;
}> = [
  { id: 'solar', label: 'Solar & Shadows', layerKey: 'solarRays', icon: Sun, accent: '#F59E0B' },
  { id: 'wind', label: 'Wind & Ventilation', layerKey: 'airflowVectors', icon: Wind, accent: '#06B6D4' },
  { id: 'thermal', label: 'Thermal Envelope', layerKey: 'thermalOverlay', icon: Thermometer, accent: '#EF4444' },
  { id: 'daylight', label: 'Daylight Lux', layerKey: 'daylightHeatmap', icon: Lightbulb, accent: '#EAB308' },
  { id: 'acoustics', label: 'Acoustics RT60', layerKey: 'acousticRays', icon: Volume2, accent: '#8B5CF6' },
];

export const LeftModuleSidebar: React.FC<LeftModuleSidebarProps> = ({
  collapsed,
  onToggleCollapse,
  onOpenInspector,
}) => {
  const {
    activeProject,
    activeModule,
    setActiveModule,
    setActiveInspectorTab,
    viewportMode,
    setViewportMode,
    selectedElement,
    setSelectedElement,
    updateRoom,
    snapshotHistory,
    updateSectionCut,
    updateLayers,
    addWindow,
    addDoor,
    addPartition,
    setMaterialModalOpen,
  } = useStudioStore();

  const [openGroups, setOpenGroups] = useState({
    model: true,
    section: true,
    physics: false,
  });

  const { room, sectionCut, layers } = activeProject;
  const metrics = computeRoomMetrics(room);

  const toggleGroup = (key: keyof typeof openGroups) => {
    setOpenGroups((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  if (collapsed) {
    return (
      <aside
        aria-label="Collapsed workspace sidebar"
        className="hidden lg:flex w-10 shrink-0 flex-col items-center border-r border-[var(--arch-border)] bg-[var(--arch-surface)] py-2 gap-2"
      >
        <button
          type="button"
          onClick={onToggleCollapse}
          aria-label="Expand left panel"
          title="Expand Model & Section Panel"
          className="flex h-7 w-7 items-center justify-center border border-[var(--arch-border)] text-[var(--arch-text-secondary)] hover:text-[var(--arch-text)] cursor-pointer"
        >
          <ChevronRight className="h-3.5 w-3.5" />
        </button>
        <div className="my-1 w-5 border-t border-[var(--arch-border)]" />
        <button
          type="button"
          onClick={() => {
            onToggleCollapse();
            setOpenGroups((g) => ({ ...g, model: true }));
          }}
          title="Model Elements"
          className="flex h-7 w-7 items-center justify-center border border-transparent text-[var(--arch-text-secondary)] hover:border-[var(--arch-border)] hover:text-[var(--arch-text)] cursor-pointer"
        >
          <Box className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => {
            onToggleCollapse();
            setOpenGroups((g) => ({ ...g, section: true }));
          }}
          title="Section Controls"
          className="flex h-7 w-7 items-center justify-center border border-transparent text-[var(--arch-text-secondary)] hover:border-[var(--arch-border)] hover:text-[var(--arch-text)] cursor-pointer"
        >
          <Scissors className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => {
            onToggleCollapse();
            setOpenGroups((g) => ({ ...g, physics: true }));
          }}
          title="Physics & Overlays"
          className="flex h-7 w-7 items-center justify-center border border-transparent text-[var(--arch-text-secondary)] hover:border-[var(--arch-border)] hover:text-[var(--arch-text)] cursor-pointer"
        >
          <SlidersHorizontal className="h-3.5 w-3.5" />
        </button>
      </aside>
    );
  }

  const cutAxisSpanMm = sectionCut.axis === 'ns' ? room.lengthMm : room.widthMm;
  const cutPositionMm = Math.round((sectionCut.positionPct / 100) * cutAxisSpanMm);

  return (
    <aside
      aria-label="Model elements and section controls"
      className="flex h-full w-full lg:w-60 shrink-0 flex-col border-r border-[var(--arch-border)] bg-[var(--arch-surface)] overflow-y-auto"
    >
      {/* Header */}
      <div className="flex items-center justify-between border-b border-[var(--arch-border)] px-3 py-2">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--arch-text-secondary)]">
          Model & Section
        </span>
        <button
          type="button"
          onClick={onToggleCollapse}
          aria-label="Collapse left panel"
          title="Collapse panel"
          className="hidden lg:flex h-6 w-6 items-center justify-center border border-transparent text-[var(--arch-text-secondary)] hover:border-[var(--arch-border)] hover:text-[var(--arch-text)] cursor-pointer"
        >
          <ChevronLeft className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Group 1: Model & Building Elements */}
      <div className="border-b border-[var(--arch-border)]">
        <button
          type="button"
          onClick={() => toggleGroup('model')}
          aria-expanded={openGroups.model}
          className="flex w-full items-center justify-between px-3 py-2 text-left text-xs font-semibold text-[var(--arch-text)] hover:bg-[var(--arch-bg)] cursor-pointer"
        >
          <span className="flex items-center gap-1.5">
            <Box className="h-3.5 w-3.5 text-[var(--arch-text-secondary)]" />
            <span>Model Elements</span>
          </span>
          <ChevronDown
            className={`h-3.5 w-3.5 text-[var(--arch-text-secondary)] transition-transform ${
              openGroups.model ? '' : '-rotate-90'
            }`}
          />
        </button>

        {openGroups.model && (
          <div className="space-y-3 px-3 pb-3 pt-1">
            {/* Key Dimensions */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-[10px] font-mono text-[var(--arch-text-secondary)] tabular-nums">
                <span>ROOM ENVELOPE</span>
                <span>{metrics.floorAreaM2.toFixed(1)} m²</span>
              </div>

              <label className="block">
                <div className="mb-0.5 flex justify-between text-[11px] text-[var(--arch-text-secondary)]">
                  <span>Length</span>
                  <span className="font-mono text-[var(--arch-text)] tabular-nums">
                    {(room.lengthMm / 1000).toFixed(1)} m
                  </span>
                </div>
                <input
                  type="range"
                  aria-label="Room length"
                  min={2500}
                  max={12000}
                  step={100}
                  value={room.lengthMm}
                  onPointerDown={() => snapshotHistory()}
                  onChange={(e) =>
                    updateRoom((r) => ({ ...r, lengthMm: Number(e.target.value) }), false)
                  }
                  className="arch-slider w-full"
                />
              </label>

              <label className="block">
                <div className="mb-0.5 flex justify-between text-[11px] text-[var(--arch-text-secondary)]">
                  <span>Width</span>
                  <span className="font-mono text-[var(--arch-text)] tabular-nums">
                    {(room.widthMm / 1000).toFixed(1)} m
                  </span>
                </div>
                <input
                  type="range"
                  aria-label="Room width"
                  min={2500}
                  max={10000}
                  step={100}
                  value={room.widthMm}
                  onPointerDown={() => snapshotHistory()}
                  onChange={(e) =>
                    updateRoom((r) => ({ ...r, widthMm: Number(e.target.value) }), false)
                  }
                  className="arch-slider w-full"
                />
              </label>

              <label className="block">
                <div className="mb-0.5 flex justify-between text-[11px] text-[var(--arch-text-secondary)]">
                  <span>Height</span>
                  <span className="font-mono text-[var(--arch-text)] tabular-nums">
                    {(room.ceilingHeightMm / 1000).toFixed(2)} m
                  </span>
                </div>
                <input
                  type="range"
                  aria-label="Ceiling height"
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
                  <span>Orientation</span>
                  <span className="font-mono text-[var(--arch-text)] tabular-nums">
                    {room.orientationDeg}°
                  </span>
                </div>
                <input
                  type="range"
                  aria-label="Building orientation"
                  min={0}
                  max={355}
                  step={5}
                  value={room.orientationDeg}
                  onPointerDown={() => snapshotHistory()}
                  onChange={(e) =>
                    updateRoom((r) => ({ ...r, orientationDeg: Number(e.target.value) }), false)
                  }
                  className="arch-slider w-full"
                />
              </label>
            </div>

            {/* Quick Add Elements */}
            <div className="grid grid-cols-3 gap-1">
              <button
                type="button"
                onClick={() => {
                  addWindow('south');
                  onOpenInspector?.();
                }}
                className="flex items-center justify-center gap-0.5 border border-[var(--arch-border)] bg-[var(--arch-bg)] px-1.5 py-1 text-[10px] font-medium text-[var(--arch-text)] hover:border-[var(--arch-text-secondary)] cursor-pointer whitespace-nowrap"
              >
                <Plus className="h-2.5 w-2.5" /> Win
              </button>
              <button
                type="button"
                onClick={() => {
                  addDoor('north');
                  onOpenInspector?.();
                }}
                className="flex items-center justify-center gap-0.5 border border-[var(--arch-border)] bg-[var(--arch-bg)] px-1.5 py-1 text-[10px] font-medium text-[var(--arch-text)] hover:border-[var(--arch-text-secondary)] cursor-pointer whitespace-nowrap"
              >
                <Plus className="h-2.5 w-2.5" /> Door
              </button>
              <button
                type="button"
                onClick={() => {
                  addPartition({
                    name: `Partition P${room.partitions.length + 1}`,
                    x1Mm: Math.round(room.lengthMm * 0.45),
                    y1Mm: 300,
                    x2Mm: Math.round(room.lengthMm * 0.45),
                    y2Mm: Math.round(room.widthMm * 0.65),
                    thicknessMm: 140,
                    heightMm: room.ceilingHeightMm,
                    materialId: 'mat_plaster_gypsum',
                  });
                  onOpenInspector?.();
                }}
                className="flex items-center justify-center gap-0.5 border border-[var(--arch-border)] bg-[var(--arch-bg)] px-1.5 py-1 text-[10px] font-medium text-[var(--arch-text)] hover:border-[var(--arch-text-secondary)] cursor-pointer whitespace-nowrap"
              >
                <Plus className="h-2.5 w-2.5" /> Wall
              </button>
            </div>

            {/* Interactive Model Tree */}
            <div className="space-y-1 max-h-36 overflow-y-auto pr-0.5">
              <button
                type="button"
                onClick={() => {
                  setSelectedElement({ kind: 'room' });
                  onOpenInspector?.();
                }}
                className={`flex w-full items-center justify-between border px-2 py-1 text-left text-[11px] cursor-pointer ${
                  selectedElement?.kind === 'room'
                    ? 'border-[var(--arch-text)] bg-[var(--arch-surface-subtle)] text-[var(--arch-text)] font-medium'
                    : 'border-[var(--arch-border)] text-[var(--arch-text-secondary)] hover:text-[var(--arch-text)]'
                }`}
              >
                <span className="truncate">Room Enclosure</span>
                <span className="font-mono text-[9px] uppercase">ENV</span>
              </button>
              {room.windows.map((w) => (
                <React.Fragment key={w.id}>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedElement({ kind: 'window', id: w.id });
                      onOpenInspector?.();
                    }}
                    className={`flex w-full items-center justify-between border px-2 py-1 text-left text-[11px] cursor-pointer ${
                      selectedElement?.kind === 'window' && selectedElement.id === w.id
                        ? 'border-[var(--arch-text)] bg-[var(--arch-surface-subtle)] text-[var(--arch-text)] font-medium'
                        : 'border-[var(--arch-border)] text-[var(--arch-text-secondary)] hover:text-[var(--arch-text)]'
                    }`}
                  >
                    <span className="truncate">{w.name}</span>
                    <span className="font-mono text-[9px] uppercase">{w.wall}</span>
                  </button>
                  {w.overhangDepthMm > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedElement({ kind: 'overhang', id: w.id });
                        onOpenInspector?.();
                      }}
                      className={`ml-2.5 flex w-[calc(100%-0.625rem)] items-center justify-between border px-2 py-0.5 text-left text-[10px] cursor-pointer ${
                        selectedElement?.kind === 'overhang' && selectedElement.id === w.id
                          ? 'border-[var(--arch-text)] bg-[var(--arch-surface-subtle)] text-[var(--arch-text)] font-medium'
                          : 'border-[var(--arch-border)] text-[var(--arch-text-secondary)] hover:text-[var(--arch-text)]'
                      }`}
                    >
                      <span className="truncate">└ Overhang ({w.overhangDepthMm}mm)</span>
                      <span className="font-mono text-[9px] uppercase">SHADE</span>
                    </button>
                  )}
                </React.Fragment>
              ))}
              {room.doors.map((d) => (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => {
                    setSelectedElement({ kind: 'door', id: d.id });
                    onOpenInspector?.();
                  }}
                  className={`flex w-full items-center justify-between border px-2 py-1 text-left text-[11px] cursor-pointer ${
                    selectedElement?.kind === 'door' && selectedElement.id === d.id
                      ? 'border-[var(--arch-text)] bg-[var(--arch-surface-subtle)] text-[var(--arch-text)] font-medium'
                      : 'border-[var(--arch-border)] text-[var(--arch-text-secondary)] hover:text-[var(--arch-text)]'
                  }`}
                >
                  <span className="truncate">{d.name}</span>
                  <span className="font-mono text-[9px] uppercase">{d.wall}</span>
                </button>
              ))}
              {room.partitions.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    setSelectedElement({ kind: 'partition', id: p.id });
                    onOpenInspector?.();
                  }}
                  className={`flex w-full items-center justify-between border px-2 py-1 text-left text-[11px] cursor-pointer ${
                    selectedElement?.kind === 'partition' && selectedElement.id === p.id
                      ? 'border-[var(--arch-text)] bg-[var(--arch-surface-subtle)] text-[var(--arch-text)] font-medium'
                      : 'border-[var(--arch-border)] text-[var(--arch-text-secondary)] hover:text-[var(--arch-text)]'
                  }`}
                >
                  <span className="truncate">{p.name}</span>
                  <span className="font-mono text-[9px]">PART</span>
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setMaterialModalOpen(true)}
              className="flex w-full items-center justify-center gap-1.5 border border-[var(--arch-border)] bg-[var(--arch-bg)] px-2 py-1.5 text-[11px] font-medium text-[var(--arch-text)] hover:border-[var(--arch-text-secondary)] cursor-pointer"
            >
              <Palette className="h-3 w-3" /> Materials
            </button>
          </div>
        )}
      </div>

      {/* Group 2: Section Controls */}
      <div className="border-b border-[var(--arch-border)]">
        <button
          type="button"
          onClick={() => toggleGroup('section')}
          aria-expanded={openGroups.section}
          className="flex w-full items-center justify-between px-3 py-2 text-left text-xs font-semibold text-[var(--arch-text)] hover:bg-[var(--arch-bg)] cursor-pointer"
        >
          <span className="flex items-center gap-1.5">
            <Scissors className="h-3.5 w-3.5 text-[var(--arch-text-secondary)]" />
            <span>Section Controls</span>
          </span>
          <ChevronDown
            className={`h-3.5 w-3.5 text-[var(--arch-text-secondary)] transition-transform ${
              openGroups.section ? '' : '-rotate-90'
            }`}
          />
        </button>

        {openGroups.section && (
          <div className="space-y-2.5 px-3 pb-3 pt-1">
            <div className="grid grid-cols-2 gap-1">
              {(['ns', 'ew'] as const).map((ax) => (
                <button
                  key={ax}
                  type="button"
                  onClick={() => updateSectionCut({ axis: ax })}
                  className={`border py-1 font-mono text-[11px] uppercase cursor-pointer ${
                    sectionCut.axis === ax
                      ? 'border-[var(--arch-text)] bg-[var(--arch-text)] text-[var(--arch-surface)] font-medium'
                      : 'border-[var(--arch-border)] text-[var(--arch-text-secondary)] hover:text-[var(--arch-text)]'
                  }`}
                >
                  {ax === 'ns' ? 'N–S Cut' : 'E–W Cut'}
                </button>
              ))}
            </div>

            <label className="block">
              <div className="mb-0.5 flex justify-between text-[11px] text-[var(--arch-text-secondary)]">
                <span>Cut Position</span>
                <span className="font-mono text-[var(--arch-text)] tabular-nums">
                  {sectionCut.positionPct}% ({cutPositionMm} mm)
                </span>
              </div>
              <input
                type="range"
                aria-label="Section position percentage"
                min={10}
                max={90}
                step={5}
                value={sectionCut.positionPct}
                onChange={(e) => updateSectionCut({ positionPct: Number(e.target.value) })}
                className="arch-slider w-full"
              />
            </label>

            <div className="grid grid-cols-2 gap-1">
              <button
                type="button"
                onClick={() => updateSectionCut({ flipDirection: !sectionCut.flipDirection })}
                className={`flex items-center justify-center gap-1 border px-1.5 py-1 text-[11px] cursor-pointer whitespace-nowrap ${
                  sectionCut.flipDirection
                    ? 'border-[var(--arch-text)] bg-[var(--arch-surface-subtle)] text-[var(--arch-text)] font-medium'
                    : 'border-[var(--arch-border)] text-[var(--arch-text-secondary)] hover:text-[var(--arch-text)]'
                }`}
              >
                <FlipHorizontal className="h-3 w-3" /> Flip Dir
              </button>
              <button
                type="button"
                onClick={() => updateSectionCut({ enableIn3D: !sectionCut.enableIn3D })}
                className={`border px-1.5 py-1 text-[11px] cursor-pointer whitespace-nowrap ${
                  sectionCut.enableIn3D
                    ? 'border-[var(--arch-text)] bg-[var(--arch-surface-subtle)] text-[var(--arch-text)] font-medium'
                    : 'border-[var(--arch-border)] text-[var(--arch-text-secondary)] hover:text-[var(--arch-text)]'
                }`}
              >
                3D Clip {sectionCut.enableIn3D ? 'On' : 'Off'}
              </button>
            </div>

            <div className="space-y-1 pt-0.5 text-[11px] text-[var(--arch-text-secondary)]">
              <label className="flex items-center justify-between cursor-pointer">
                <span>Level Datums</span>
                <input
                  type="checkbox"
                  checked={layers.sectionLevels}
                  onChange={(e) => updateLayers({ sectionLevels: e.target.checked })}
                />
              </label>
              <label className="flex items-center justify-between cursor-pointer">
                <span>Background Lines</span>
                <input
                  type="checkbox"
                  checked={layers.sectionBackground}
                  onChange={(e) => updateLayers({ sectionBackground: e.target.checked })}
                />
              </label>
              <label className="flex items-center justify-between cursor-pointer">
                <span>Dimensions</span>
                <input
                  type="checkbox"
                  checked={layers.dimensions}
                  onChange={(e) => updateLayers({ dimensions: e.target.checked })}
                />
              </label>
            </div>

            <button
              type="button"
              onClick={() => setViewportMode(viewportMode === 'section' ? '3d' : 'section')}
              className="w-full border border-[var(--arch-border)] bg-[var(--arch-bg)] px-2 py-1 text-[11px] font-medium text-[var(--arch-text)] hover:border-[var(--arch-text)] cursor-pointer"
            >
              {viewportMode === 'section' ? 'Switch to 3D View' : 'Open Section View'}
            </button>
          </div>
        )}
      </div>

      {/* Group 3: Physics & Overlays */}
      <div className="border-b border-[var(--arch-border)]">
        <button
          type="button"
          onClick={() => toggleGroup('physics')}
          aria-expanded={openGroups.physics}
          className="flex w-full items-center justify-between px-3 py-2 text-left text-xs font-semibold text-[var(--arch-text)] hover:bg-[var(--arch-bg)] cursor-pointer"
        >
          <span className="flex items-center gap-1.5">
            <SlidersHorizontal className="h-3.5 w-3.5 text-[var(--arch-text-secondary)]" />
            <span>Physics & Overlays</span>
          </span>
          <ChevronDown
            className={`h-3.5 w-3.5 text-[var(--arch-text-secondary)] transition-transform ${
              openGroups.physics ? '' : '-rotate-90'
            }`}
          />
        </button>

        {openGroups.physics && (
          <div className="space-y-1 px-2 pb-3 pt-1">
            {PHYSICS_MODULES.map((mod) => {
              const Icon = mod.icon;
              const isActive = activeModule === mod.id;
              return (
                <div
                  key={mod.id}
                  className={`flex items-center justify-between border px-2 py-1.5 text-[11px] ${
                    isActive
                      ? 'border-[var(--arch-text)] bg-[var(--arch-surface-subtle)] text-[var(--arch-text)] font-medium'
                      : 'border-[var(--arch-border)] text-[var(--arch-text-secondary)]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setActiveModule(mod.id);
                      setActiveInspectorTab('physics');
                      onOpenInspector?.();
                    }}
                    className="flex min-w-0 flex-1 items-center gap-1.5 text-left cursor-pointer"
                  >
                    <span className="shrink-0" style={{ color: mod.accent }}>
                      <Icon className="h-3.5 w-3.5" />
                    </span>
                    <span className="truncate">{mod.label}</span>
                  </button>
                  <input
                    type="checkbox"
                    aria-label={`Toggle ${mod.label} overlay`}
                    checked={Boolean(layers[mod.layerKey])}
                    onChange={(e) => updateLayers({ [mod.layerKey]: e.target.checked })}
                    className="ml-2 shrink-0 cursor-pointer"
                  />
                </div>
              );
            })}
            <button
              type="button"
              onClick={() => {
                setActiveInspectorTab('physics');
                onOpenInspector?.();
              }}
              className="mt-1.5 w-full border border-[var(--arch-border)] bg-[var(--arch-bg)] px-2 py-1 text-[11px] font-medium text-[var(--arch-text)] hover:border-[var(--arch-text)] cursor-pointer"
            >
              Configure Physics Parameters
            </button>
          </div>
        )}
      </div>
    </aside>
  );
};
