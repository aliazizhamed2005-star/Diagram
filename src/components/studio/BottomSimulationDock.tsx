import React, { useEffect, useRef, useState } from 'react';
import {
  Columns2,
  Eye,
  FlipHorizontal,
  Hand,
  Maximize2,
  Minimize2,
  Orbit,
  Pause,
  Play,
  RotateCcw,
  Ruler,
  SlidersHorizontal,
  Sun,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useStudioStore } from '../../state/useStudioStore';
import type { ElevationSide, ThreeDisplayMode } from '../../types/archlab';

function formatHour(hourDecimal: number): string {
  const h = Math.floor(hourDecimal);
  const m = Math.round((hourDecimal - h) * 60);
  return `${String(h).padStart(2, '0')}:${String(m === 60 ? 0 : m).padStart(2, '0')}`;
}

interface BottomSimulationDockProps {
  projectionMode: 'perspective' | 'orthographic';
  onChangeProjection: (mode: 'perspective' | 'orthographic') => void;
  navMode: 'orbit' | 'pan';
  onChangeNavMode: (mode: 'orbit' | 'pan') => void;
  measureDistanceM: number | null;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onResetCamera: () => void;
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
  onExportSvg: () => void;
  onExportPng: () => void;
  onExportPdf: () => void;
}

export const BottomSimulationDock: React.FC<BottomSimulationDockProps> = ({
  projectionMode,
  onChangeProjection,
  navMode,
  onChangeNavMode,
  measureDistanceM,
  onZoomIn,
  onZoomOut,
  onResetCamera,
  isFullscreen,
  onToggleFullscreen,
  onExportSvg,
  onExportPng,
  onExportPdf,
}) => {
  const {
    activeProject,
    viewportMode,
    activeTool,
    setActiveTool,
    displayMode3D,
    setDisplayMode3D,
    updateLayers,
    updateSectionCut,
    setElevationSide,
    updateSolar,
    isPlaying,
    setIsPlaying,
    setPlaybackMode,
    activeInspectorTab,
    setActiveInspectorTab,
    solarResult,
    windResult,
    thermalResult,
    isPhysicsUpdating,
    sunHudOpen,
    setSunHudOpen,
    miniSectionOpen,
    setMiniSectionOpen,
  } = useStudioStore();

  const { room, layers, sectionCut, elevationSide, solar } = activeProject;
  const [elementsOpen, setElementsOpen] = useState(false);
  const popoverRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        setElementsOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const cutSpanMm = sectionCut.axis === 'ns' ? room.lengthMm : room.widthMm;
  const cutMm = Math.round((sectionCut.positionPct / 100) * cutSpanMm);

  return (
    <section
      aria-label="Workspace view controls and measurements"
      className="relative z-30 border-t border-[var(--arch-border)] bg-[var(--arch-surface)] px-3 py-1.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        {/* Left: Workspace-Specific View Controls */}
        <div className="flex flex-wrap items-center gap-1.5">
          {viewportMode === '3d' && (
            <>
              {/* Orbit / Pan / Measure */}
              <div className="flex items-center border border-[var(--arch-border)] bg-[var(--arch-bg)] p-0.5">
                <button
                  type="button"
                  onClick={() => {
                    onChangeNavMode('orbit');
                    setActiveTool('select');
                  }}
                  title="Orbit & Select"
                  className={`flex items-center gap-1 px-2 py-0.5 text-[11px] cursor-pointer whitespace-nowrap ${
                    navMode === 'orbit' && activeTool !== 'measure'
                      ? 'bg-[var(--arch-surface)] text-[var(--arch-text)] font-medium'
                      : 'text-[var(--arch-text-secondary)] hover:text-[var(--arch-text)]'
                  }`}
                >
                  <Orbit className="h-3 w-3" />
                  <span className="hidden sm:inline">Orbit</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onChangeNavMode('pan');
                    setActiveTool('pan');
                  }}
                  title="Pan View"
                  className={`flex items-center gap-1 px-2 py-0.5 text-[11px] cursor-pointer whitespace-nowrap ${
                    navMode === 'pan' && activeTool !== 'measure'
                      ? 'bg-[var(--arch-surface)] text-[var(--arch-text)] font-medium'
                      : 'text-[var(--arch-text-secondary)] hover:text-[var(--arch-text)]'
                  }`}
                >
                  <Hand className="h-3 w-3" />
                  <span className="hidden sm:inline">Pan</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onChangeNavMode('orbit');
                    setActiveTool(activeTool === 'measure' ? 'select' : 'measure');
                  }}
                  title="Measure Distance"
                  className={`flex items-center gap-1 px-2 py-0.5 text-[11px] cursor-pointer whitespace-nowrap ${
                    activeTool === 'measure'
                      ? 'bg-[var(--arch-surface)] text-[var(--arch-text)] font-medium'
                      : 'text-[var(--arch-text-secondary)] hover:text-[var(--arch-text)]'
                  }`}
                >
                  <Ruler className="h-3 w-3" />
                  <span className="hidden sm:inline">Measure</span>
                </button>
              </div>

              {/* Perspective / Orthographic */}
              <div className="flex items-center border border-[var(--arch-border)] bg-[var(--arch-bg)] p-0.5 font-mono text-[10px]">
                {(['perspective', 'orthographic'] as const).map((proj) => (
                  <button
                    key={proj}
                    type="button"
                    onClick={() => onChangeProjection(proj)}
                    className={`px-2 py-0.5 uppercase cursor-pointer whitespace-nowrap ${
                      projectionMode === proj
                        ? 'bg-[var(--arch-text)] text-[var(--arch-surface)] font-medium'
                        : 'text-[var(--arch-text-secondary)] hover:text-[var(--arch-text)]'
                    }`}
                  >
                    {proj === 'perspective' ? 'PERSP' : 'ORTHO'}
                  </button>
                ))}
              </div>

              {/* Display Modes: Realistic | Shaded | Wireframe */}
              <div
                role="group"
                aria-label="3D display mode"
                className="flex items-center border border-[var(--arch-border)] bg-[var(--arch-bg)] p-0.5 text-[11px]"
              >
                {(
                  [
                    { id: 'realistic', label: 'Realistic' },
                    { id: 'shaded', label: 'Shaded' },
                    { id: 'wireframe', label: 'Wireframe' },
                  ] as Array<{ id: ThreeDisplayMode; label: string }>
                ).map((mode) => (
                  <button
                    key={mode.id}
                    type="button"
                    onClick={() => setDisplayMode3D(mode.id)}
                    className={`px-2 py-0.5 cursor-pointer whitespace-nowrap ${
                      displayMode3D === mode.id
                        ? 'bg-[var(--arch-surface)] text-[var(--arch-text)] font-medium'
                        : 'text-[var(--arch-text-secondary)] hover:text-[var(--arch-text)]'
                    }`}
                  >
                    {mode.label}
                  </button>
                ))}
              </div>

              {/* Quick 3D Overlays: Sun HUD & Live Section PiP */}
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setSunHudOpen(!sunHudOpen)}
                  aria-pressed={sunHudOpen}
                  title="Toggle floating Sun & Shadows HUD"
                  className={`flex h-6 items-center gap-1 border px-2 text-[11px] cursor-pointer whitespace-nowrap ${
                    sunHudOpen
                      ? 'border-[var(--arch-text)] bg-[var(--arch-surface-subtle)] text-[var(--arch-text)] font-medium'
                      : 'border-[var(--arch-border)] text-[var(--arch-text-secondary)] hover:text-[var(--arch-text)]'
                  }`}
                >
                  <Sun className="h-3 w-3 text-[#F59E0B]" />
                  <span className="hidden md:inline">Sun</span>
                </button>
                <button
                  type="button"
                  onClick={() => setMiniSectionOpen(!miniSectionOpen)}
                  aria-pressed={miniSectionOpen}
                  title="Toggle live Section Mini-Preview"
                  className={`flex h-6 items-center gap-1 border px-2 text-[11px] cursor-pointer whitespace-nowrap ${
                    miniSectionOpen
                      ? 'border-[var(--arch-text)] bg-[var(--arch-surface-subtle)] text-[var(--arch-text)] font-medium'
                      : 'border-[var(--arch-border)] text-[var(--arch-text-secondary)] hover:text-[var(--arch-text)]'
                  }`}
                >
                  <Columns2 className="h-3 w-3" />
                  <span className="hidden md:inline">Section PiP</span>
                </button>
              </div>
            </>
          )}

          {viewportMode === 'section' && (
            <>
              <div className="flex items-center border border-[var(--arch-border)] bg-[var(--arch-bg)] p-0.5 font-mono text-[11px]">
                {(['ns', 'ew'] as const).map((ax) => (
                  <button
                    key={ax}
                    type="button"
                    onClick={() => updateSectionCut({ axis: ax })}
                    className={`px-2 py-0.5 uppercase cursor-pointer whitespace-nowrap ${
                      sectionCut.axis === ax
                        ? 'bg-[var(--arch-text)] text-[var(--arch-surface)] font-medium'
                        : 'text-[var(--arch-text-secondary)] hover:text-[var(--arch-text)]'
                    }`}
                  >
                    {ax === 'ns' ? 'N–S' : 'E–W'}
                  </button>
                ))}
              </div>

              <label className="flex items-center gap-1.5 border border-[var(--arch-border)] bg-[var(--arch-bg)] px-2 py-0.5 font-mono text-[11px] text-[var(--arch-text)]">
                <span className="text-[var(--arch-text-secondary)]">Pos</span>
                <input
                  type="range"
                  aria-label="Section plane position"
                  min={10}
                  max={90}
                  step={5}
                  value={sectionCut.positionPct}
                  onChange={(e) => updateSectionCut({ positionPct: Number(e.target.value) })}
                  className="arch-slider w-20 sm:w-28"
                />
                <span className="tabular-nums">{sectionCut.positionPct}%</span>
              </label>

              <button
                type="button"
                onClick={() => updateSectionCut({ flipDirection: !sectionCut.flipDirection })}
                className={`flex items-center gap-1 border px-2 py-0.5 text-[11px] cursor-pointer whitespace-nowrap ${
                  sectionCut.flipDirection
                    ? 'border-[var(--arch-text)] bg-[var(--arch-surface-subtle)] text-[var(--arch-text)] font-medium'
                    : 'border-[var(--arch-border)] text-[var(--arch-text-secondary)] hover:text-[var(--arch-text)]'
                }`}
              >
                <FlipHorizontal className="h-3 w-3" />
                <span>Flip</span>
              </button>

              <div className="hidden sm:flex items-center border border-[var(--arch-border)] bg-[var(--arch-bg)] p-0.5 font-mono text-[10px]">
                <button
                  type="button"
                  onClick={onExportSvg}
                  className="px-2 py-0.5 text-[var(--arch-text-secondary)] hover:text-[var(--arch-text)] cursor-pointer"
                >
                  SVG
                </button>
                <button
                  type="button"
                  onClick={onExportPng}
                  className="px-2 py-0.5 text-[var(--arch-text-secondary)] hover:text-[var(--arch-text)] cursor-pointer"
                >
                  PNG
                </button>
                <button
                  type="button"
                  onClick={onExportPdf}
                  className="px-2 py-0.5 text-[var(--arch-text-secondary)] hover:text-[var(--arch-text)] cursor-pointer"
                >
                  PDF
                </button>
              </div>
            </>
          )}

          {viewportMode !== '3d' && viewportMode !== 'section' && (
            <>
              <div className="flex items-center border border-[var(--arch-border)] bg-[var(--arch-bg)] p-0.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => setActiveTool('select')}
                  className={`px-2 py-0.5 cursor-pointer ${
                    activeTool === 'select'
                      ? 'bg-[var(--arch-surface)] text-[var(--arch-text)] font-medium'
                      : 'text-[var(--arch-text-secondary)]'
                  }`}
                >
                  Select
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTool('pan')}
                  className={`px-2 py-0.5 cursor-pointer ${
                    activeTool === 'pan'
                      ? 'bg-[var(--arch-surface)] text-[var(--arch-text)] font-medium'
                      : 'text-[var(--arch-text-secondary)]'
                  }`}
                >
                  Pan
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTool('measure')}
                  className={`px-2 py-0.5 cursor-pointer ${
                    activeTool === 'measure'
                      ? 'bg-[var(--arch-surface)] text-[var(--arch-text)] font-medium'
                      : 'text-[var(--arch-text-secondary)]'
                  }`}
                >
                  Measure
                </button>
              </div>

              {viewportMode === 'elevation' && (
                <div className="flex items-center border border-[var(--arch-border)] bg-[var(--arch-bg)] p-0.5 font-mono text-[10px]">
                  {(['south', 'east', 'north', 'west'] as ElevationSide[]).map((side) => (
                    <button
                      key={side}
                      type="button"
                      onClick={() => setElevationSide(side)}
                      className={`px-1.5 py-0.5 uppercase cursor-pointer ${
                        elevationSide === side
                          ? 'bg-[var(--arch-text)] text-[var(--arch-surface)]'
                          : 'text-[var(--arch-text-secondary)]'
                      }`}
                    >
                      {side[0]}
                    </button>
                  ))}
                </div>
              )}
            </>
          )}

          {/* Element / Layer Visibility Popover */}
          <div ref={popoverRef} className="relative">
            <button
              type="button"
              onClick={() => setElementsOpen((o) => !o)}
              aria-expanded={elementsOpen}
              className="flex items-center gap-1 border border-[var(--arch-border)] bg-[var(--arch-bg)] px-2 py-0.5 text-[11px] text-[var(--arch-text)] hover:border-[var(--arch-text-secondary)] cursor-pointer whitespace-nowrap"
            >
              <Eye className="h-3 w-3" />
              <span>Elements</span>
            </button>

            {elementsOpen && (
              <div className="absolute bottom-8 left-0 z-50 w-56 border border-[var(--arch-border)] bg-[var(--arch-surface)] p-2.5 shadow-sm">
                <div className="mb-1.5 font-mono text-[10px] uppercase tracking-wider text-[var(--arch-text-secondary)]">
                  Building Elements
                </div>
                <div className="grid grid-cols-2 gap-1 text-[11px] text-[var(--arch-text)]">
                  {(
                    [
                      ['wallsVisible', 'Walls'],
                      ['windowsVisible', 'Windows'],
                      ['doorsVisible', 'Doors'],
                      ['partitionsVisible', 'Partitions'],
                      ['roofVisible', 'Roof'],
                      ['grid', 'Grid'],
                      ['axesHelper', 'Axes'],
                      ['dimensions', 'Dims'],
                    ] as const
                  ).map(([key, label]) => (
                    <label key={key} className="flex items-center gap-1.5 cursor-pointer py-0.5">
                      <input
                        type="checkbox"
                        checked={Boolean(layers[key])}
                        onChange={(e) => updateLayers({ [key]: e.target.checked })}
                      />
                      <span>{label}</span>
                    </label>
                  ))}
                </div>
                <div className="my-2 border-t border-[var(--arch-border)]" />
                <div className="mb-1 font-mono text-[10px] uppercase tracking-wider text-[var(--arch-text-secondary)]">
                  Simulation Overlays
                </div>
                <div className="grid grid-cols-2 gap-1 text-[11px] text-[var(--arch-text)]">
                  {(
                    [
                      ['solarRays', 'Solar'],
                      ['airflowVectors', 'Wind'],
                      ['thermalOverlay', 'Thermal'],
                      ['daylightHeatmap', 'Daylight'],
                      ['acousticRays', 'Acoustics'],
                      ['sectionLevels', 'Datums'],
                    ] as const
                  ).map(([key, label]) => (
                    <label key={key} className="flex items-center gap-1.5 cursor-pointer py-0.5">
                      <input
                        type="checkbox"
                        checked={Boolean(layers[key])}
                        onChange={(e) => updateLayers({ [key]: e.target.checked })}
                      />
                      <span>{label}</span>
                    </label>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Zoom -, Zoom +, Reset Camera, Fullscreen */}
          <div className="flex items-center">
            <button
              type="button"
              onClick={onZoomOut}
              aria-label="Zoom out"
              title="Zoom out"
              className="flex h-6 w-6 items-center justify-center border border-[var(--arch-border)] text-[var(--arch-text)] hover:bg-[var(--arch-bg)] cursor-pointer"
            >
              <ZoomOut className="h-3 w-3" />
            </button>
            <button
              type="button"
              onClick={onZoomIn}
              aria-label="Zoom in"
              title="Zoom in"
              className="flex h-6 w-6 items-center justify-center border border-l-0 border-[var(--arch-border)] text-[var(--arch-text)] hover:bg-[var(--arch-bg)] cursor-pointer"
            >
              <ZoomIn className="h-3 w-3" />
            </button>
            <button
              type="button"
              onClick={onResetCamera}
              aria-label="Reset camera view"
              title="Reset view"
              className="flex h-6 items-center gap-1 border border-l-0 border-[var(--arch-border)] px-2 text-[11px] text-[var(--arch-text)] hover:bg-[var(--arch-bg)] cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="h-3 w-3" />
              <span className="hidden md:inline">Reset</span>
            </button>
          </div>

          <button
            type="button"
            onClick={onToggleFullscreen}
            aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
            title={isFullscreen ? 'Exit fullscreen' : 'Fullscreen viewport'}
            className="flex h-6 items-center gap-1 border border-[var(--arch-border)] px-2 text-[11px] text-[var(--arch-text)] hover:bg-[var(--arch-bg)] cursor-pointer whitespace-nowrap"
          >
            {isFullscreen ? <Minimize2 className="h-3 w-3" /> : <Maximize2 className="h-3 w-3" />}
            <span className="hidden lg:inline">{isFullscreen ? 'Exit' : 'Fullscreen'}</span>
          </button>

          <button
            type="button"
            onClick={() =>
              setActiveInspectorTab(activeInspectorTab === 'physics' ? null : 'physics')
            }
            className={`flex h-6 items-center gap-1 border px-2 text-[11px] cursor-pointer whitespace-nowrap ${
              activeInspectorTab === 'physics'
                ? 'border-[var(--arch-text)] bg-[var(--arch-text)] text-[var(--arch-surface)] font-medium'
                : 'border-[var(--arch-border)] text-[var(--arch-text)] hover:bg-[var(--arch-bg)]'
            }`}
          >
            <SlidersHorizontal className="h-3 w-3" />
            <span>Physics</span>
          </button>
        </div>

        {/* Right: Scale, Solar Scrub & Live Readouts */}
        <div className="flex flex-wrap items-center gap-3 font-mono text-[11px] tabular-nums">
          {measureDistanceM !== null && (
            <span className="border border-[#0284C7] px-1.5 py-0.5 text-[#0284C7] font-semibold">
              DIST {measureDistanceM.toFixed(2)} m
            </span>
          )}

          <div className="hidden xl:flex items-center gap-1.5 text-[var(--arch-text-secondary)]">
            <button
              type="button"
              onClick={() => {
                setPlaybackMode('solar_day');
                setIsPlaying((p) => !p);
              }}
              aria-label={isPlaying ? 'Pause solar day' : 'Play solar day'}
              className="flex h-5 w-5 items-center justify-center border border-[var(--arch-border)] text-[var(--arch-text)] cursor-pointer"
            >
              {isPlaying ? <Pause className="h-2.5 w-2.5" /> : <Play className="h-2.5 w-2.5" />}
            </button>
            <input
              type="range"
              aria-label="Solar time of day"
              min={5.5}
              max={20.5}
              step={0.25}
              value={solar.hourDecimal}
              onChange={(e) => {
                setIsPlaying(false);
                updateSolar({ hourDecimal: Number(e.target.value) });
              }}
              className="arch-slider w-20"
            />
            <span className="text-[var(--arch-text)]">{formatHour(solar.hourDecimal)}</span>
          </div>

          {viewportMode === 'section' ? (
            <span className="text-[var(--arch-text-secondary)]">
              CUT {sectionCut.axis.toUpperCase()} @ {cutMm} mm
            </span>
          ) : (
            <span className="text-[var(--arch-text-secondary)]">
              {(room.lengthMm / 1000).toFixed(1)}×{(room.widthMm / 1000).toFixed(1)}×
              {(room.ceilingHeightMm / 1000).toFixed(1)} m
            </span>
          )}

          {isPhysicsUpdating && (
            <span className="text-[var(--arch-text-secondary)] whitespace-nowrap">
              Updating…
            </span>
          )}

          <span className="text-[var(--arch-text)]">
            ALT {solarResult.position.altitudeDeg.toFixed(0)}°
          </span>
          <span className="text-[var(--arch-text)]">
            {windResult.estimatedAch.toFixed(1)} ACH
          </span>
          <span className="text-[var(--arch-text)]">
            {thermalResult.indoorAirTempC.toFixed(1)}°C
          </span>
        </div>
      </div>
    </section>
  );
};
