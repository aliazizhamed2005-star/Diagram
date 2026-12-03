import React, { useImperativeHandle, useRef, useState } from 'react';
import { useStudioStore } from '../../state/useStudioStore';
import {
  getElevationGeometry,
  getOpeningSpanMm,
  getSectionCutGeometry,
  getWallLengthMm,
} from '../../geometry/roomGeometry';
import { getProjectedSolarProfileAngleDeg } from '../../calculations/solar';
import type { ElevationSide, WallSide } from '../../types/archlab';

export interface Viewport2DHandle {
  zoomBy: (factor: number) => void;
  resetView: () => void;
}

interface Viewport2DProps {
  svgRef: React.RefObject<SVGSVGElement | null>;
  controllerRef?: React.MutableRefObject<Viewport2DHandle | null>;
}

function formatDim(mm: number, unit: 'mm' | 'm'): string {
  return unit === 'm' ? `${(mm / 1000).toFixed(2)} m` : `${Math.round(mm)} mm`;
}

function luxColor(lux: number, falseColor: boolean): string {
  if (!falseColor) {
    const t = Math.min(1, lux / 2600);
    const alpha = 0.08 + t * 0.58;
    return `rgba(234, 179, 8, ${alpha.toFixed(2)})`;
  }
  if (lux < 150) return 'rgba(37, 99, 235, 0.55)';
  if (lux < 400) return 'rgba(6, 182, 212, 0.55)';
  if (lux < 900) return 'rgba(16, 185, 129, 0.55)';
  if (lux < 1800) return 'rgba(234, 179, 8, 0.65)';
  return 'rgba(239, 68, 68, 0.72)';
}

export const Viewport2D: React.FC<Viewport2DProps> = ({ svgRef, controllerRef }) => {
  const {
    activeProject,
    activeModule,
    viewportMode,
    activeTool,
    selectedElement,
    setSelectedElement,
    updateRoom,
    updateAcoustics,
    addWindow,
    addDoor,
    addPartition,
    setElevationSide,
    updateSectionCut,
    solarResult,
    windResult,
    thermalResult,
    daylightResult,
    acousticResult,
  } = useStudioStore();

  const { room, layers, units, sectionCut, elevationSide } = activeProject;
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [measurePts, setMeasurePts] = useState<{
    p1: { x: number; y: number } | null;
    p2: { x: number; y: number } | null;
  }>({ p1: null, p2: null });

  const [dragState, setDragState] = useState<
    | null
    | { kind: 'pan'; startX: number; startY: number; origPanX: number; origPanY: number }
    | { kind: 'window'; id: string; wall: WallSide }
    | { kind: 'window_resize'; id: string; wall: WallSide; handle: 'start' | 'end' }
    | { kind: 'door'; id: string; wall: WallSide }
    | { kind: 'door_resize'; id: string; wall: WallSide; handle: 'start' | 'end' }
    | { kind: 'partition'; id: string; startX: number; startY: number; origX1: number; origY1: number; origX2: number; origY2: number }
    | { kind: 'draw_partition'; x1: number; y1: number; x2: number; y2: number }
    | { kind: 'section_cut' }
    | { kind: 'sound_source' }
    | { kind: 'sound_receiver' }
  >(null);

  const containerRef = useRef<HTMLDivElement | null>(null);

  useImperativeHandle(
    controllerRef,
    () => ({
      zoomBy: (factor: number) => {
        setZoom((z) => Math.max(0.45, Math.min(3.5, z * factor)));
      },
      resetView: () => {
        setZoom(1);
        setPan({ x: 0, y: 0 });
      },
    }),
    []
  );

  const L = room.lengthMm;
  const W = room.widthMm;
  const H = room.ceilingHeightMm;
  const T = room.wallThicknessMm;

  // ViewBox coordinate system in mm around drawing bounds
  const pad = 2200;
  const drawingW =
    viewportMode === 'section'
      ? sectionCut.axis === 'ns'
        ? W
        : L
      : viewportMode === 'elevation'
        ? getElevationGeometry(room, elevationSide).wallLengthMm
        : L;
  const drawingH = viewportMode === 'section' || viewportMode === 'elevation' ? H : W;

  const vbWidth = Math.max(drawingW, H) + pad * 2;
  const vbHeight = Math.max(drawingH, H) + pad * 2;
  const cx = drawingW / 2;
  const cy = drawingH / 2;

  const effWidth = vbWidth / zoom;
  const effHeight = vbHeight / zoom;
  const vbMinX = cx - effWidth / 2 - pan.x;
  const vbMinY = cy - effHeight / 2 - pan.y;

  const clientToSvgMm = (clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return { x: 0, y: 0 };
    const rect = svg.getBoundingClientRect();
    const nx = (clientX - rect.left) / rect.width;
    const ny = (clientY - rect.top) / rect.height;
    return {
      x: vbMinX + nx * effWidth,
      y: vbMinY + ny * effHeight,
    };
  };

  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.12 : 0.89;
    setZoom((z) => Math.max(0.45, Math.min(3.5, z * factor)));
  };

  const handleSvgPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (activeTool === 'zoom') {
      setZoom((z) => (e.shiftKey ? Math.max(0.5, z * 0.8) : Math.min(3.2, z * 1.25)));
      return;
    }
    if (activeTool === 'pan' || e.button === 1) {
      setDragState({
        kind: 'pan',
        startX: e.clientX,
        startY: e.clientY,
        origPanX: pan.x,
        origPanY: pan.y,
      });
      return;
    }

    const pt = clientToSvgMm(e.clientX, e.clientY);

    if (activeTool === 'measure') {
      const snapped = { x: Math.round(pt.x / 50) * 50, y: Math.round(pt.y / 50) * 50 };
      if (!measurePts.p1 || (measurePts.p1 && measurePts.p2)) {
        setMeasurePts({ p1: snapped, p2: null });
      } else {
        setMeasurePts({ p1: measurePts.p1, p2: snapped });
      }
      return;
    }

    if (viewportMode === 'plan' && activeTool === 'add_wall') {
      const sx = Math.round(Math.max(150, Math.min(L - 150, pt.x)) / 50) * 50;
      const sy = Math.round(Math.max(150, Math.min(W - 150, pt.y)) / 50) * 50;
      setDragState({ kind: 'draw_partition', x1: sx, y1: sy, x2: sx, y2: sy });
      return;
    }

    if (viewportMode === 'plan' && (activeTool === 'add_window' || activeTool === 'add_door')) {
      const dNorth = Math.abs(pt.y - 0);
      const dSouth = Math.abs(pt.y - W);
      const dWest = Math.abs(pt.x - 0);
      const dEast = Math.abs(pt.x - L);
      const minD = Math.min(dNorth, dSouth, dWest, dEast);
      let wall: WallSide = 'south';
      let along = pt.x;
      if (minD === dNorth) {
        wall = 'north';
        along = pt.x - 500;
      } else if (minD === dSouth) {
        wall = 'south';
        along = pt.x - 500;
      } else if (minD === dWest) {
        wall = 'west';
        along = pt.y - 500;
      } else {
        wall = 'east';
        along = pt.y - 500;
      }
      if (activeTool === 'add_window') addWindow(wall, Math.round(along / 50) * 50);
      else addDoor(wall, Math.round(along / 50) * 50);
      return;
    }

    if (e.target === svgRef.current) {
      setSelectedElement(null);
    }
  };

  const handleSvgPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!dragState) return;
    if (dragState.kind === 'pan') {
      const svg = svgRef.current;
      if (!svg) return;
      const rect = svg.getBoundingClientRect();
      const dxMm = ((e.clientX - dragState.startX) / rect.width) * effWidth;
      const dyMm = ((e.clientY - dragState.startY) / rect.height) * effHeight;
      setPan({ x: dragState.origPanX + dxMm, y: dragState.origPanY + dyMm });
      return;
    }
    if (viewportMode !== 'plan') return;
    const pt = clientToSvgMm(e.clientX, e.clientY);

    if (dragState.kind === 'draw_partition') {
      let x2 = Math.round(Math.max(150, Math.min(L - 150, pt.x)) / 50) * 50;
      let y2 = Math.round(Math.max(150, Math.min(W - 150, pt.y)) / 50) * 50;
      // Orthogonal snap assist when angle is within ~10 deg of horizontal/vertical
      if (Math.abs(x2 - dragState.x1) < 250) x2 = dragState.x1;
      if (Math.abs(y2 - dragState.y1) < 250) y2 = dragState.y1;
      setDragState({ ...dragState, x2, y2 });
      return;
    }

    if (dragState.kind === 'section_cut') {
      const pct =
        sectionCut.axis === 'ns'
          ? Math.round(Math.max(10, Math.min(90, (pt.x / L) * 100)))
          : Math.round(Math.max(10, Math.min(90, (pt.y / W) * 100)));
      updateSectionCut({ positionPct: pct });
      return;
    }

    if (dragState.kind === 'partition') {
      const dx = Math.round((pt.x - dragState.startX) / 50) * 50;
      const dy = Math.round((pt.y - dragState.startY) / 50) * 50;
      updateRoom(
        (prev) => ({
          ...prev,
          partitions: prev.partitions.map((p) => {
            if (p.id !== dragState.id) return p;
            return {
              ...p,
              x1Mm: Math.max(100, Math.min(L - 100, dragState.origX1 + dx)),
              y1Mm: Math.max(100, Math.min(W - 100, dragState.origY1 + dy)),
              x2Mm: Math.max(100, Math.min(L - 100, dragState.origX2 + dx)),
              y2Mm: Math.max(100, Math.min(W - 100, dragState.origY2 + dy)),
            };
          }),
        }),
        false
      );
      return;
    }

    if (dragState.kind === 'sound_source') {
      updateAcoustics({
        sourceXMm: Math.round(Math.max(300, Math.min(L - 300, pt.x)) / 50) * 50,
        sourceYMm: Math.round(Math.max(300, Math.min(W - 300, pt.y)) / 50) * 50,
      });
      return;
    }
    if (dragState.kind === 'sound_receiver') {
      updateAcoustics({
        receiverXMm: Math.round(Math.max(300, Math.min(L - 300, pt.x)) / 50) * 50,
        receiverYMm: Math.round(Math.max(300, Math.min(W - 300, pt.y)) / 50) * 50,
      });
      return;
    }

    if (dragState.kind === 'window') {
      const wallLen = getWallLengthMm(room, dragState.wall);
      const coord = dragState.wall === 'north' || dragState.wall === 'south' ? pt.x : pt.y;
      updateRoom(
        (prev) => ({
          ...prev,
          windows: prev.windows.map((w) => {
            if (w.id !== dragState.id) return w;
            const off = Math.max(150, Math.min(wallLen - w.widthMm - 150, coord - w.widthMm / 2));
            return { ...w, offsetMm: Math.round(off / 50) * 50 };
          }),
        }),
        false
      );
    } else if (dragState.kind === 'window_resize') {
      const wallLen = getWallLengthMm(room, dragState.wall);
      const coord = Math.round((dragState.wall === 'north' || dragState.wall === 'south' ? pt.x : pt.y) / 50) * 50;
      updateRoom(
        (prev) => ({
          ...prev,
          windows: prev.windows.map((w) => {
            if (w.id !== dragState.id) return w;
            const oldEnd = w.offsetMm + w.widthMm;
            if (dragState.handle === 'start') {
              const newStart = Math.max(100, Math.min(oldEnd - 400, coord));
              return { ...w, offsetMm: newStart, widthMm: oldEnd - newStart };
            }
            const newEnd = Math.min(wallLen - 100, Math.max(w.offsetMm + 400, coord));
            return { ...w, widthMm: newEnd - w.offsetMm };
          }),
        }),
        false
      );
    } else if (dragState.kind === 'door') {
      const wallLen = getWallLengthMm(room, dragState.wall);
      const coord = dragState.wall === 'north' || dragState.wall === 'south' ? pt.x : pt.y;
      updateRoom(
        (prev) => ({
          ...prev,
          doors: prev.doors.map((d) => {
            if (d.id !== dragState.id) return d;
            const off = Math.max(150, Math.min(wallLen - d.widthMm - 150, coord - d.widthMm / 2));
            return { ...d, offsetMm: Math.round(off / 50) * 50 };
          }),
        }),
        false
      );
    } else if (dragState.kind === 'door_resize') {
      const wallLen = getWallLengthMm(room, dragState.wall);
      const coord = Math.round((dragState.wall === 'north' || dragState.wall === 'south' ? pt.x : pt.y) / 50) * 50;
      updateRoom(
        (prev) => ({
          ...prev,
          doors: prev.doors.map((d) => {
            if (d.id !== dragState.id) return d;
            const oldEnd = d.offsetMm + d.widthMm;
            if (dragState.handle === 'start') {
              const newStart = Math.max(100, Math.min(oldEnd - 600, coord));
              return { ...d, offsetMm: newStart, widthMm: oldEnd - newStart };
            }
            const newEnd = Math.min(wallLen - 100, Math.max(d.offsetMm + 600, coord));
            return { ...d, widthMm: newEnd - d.offsetMm };
          }),
        }),
        false
      );
    }
  };

  const handleSvgPointerUp = () => {
    if (dragState?.kind === 'draw_partition') {
      const len = Math.hypot(dragState.x2 - dragState.x1, dragState.y2 - dragState.y1);
      if (len >= 400) {
        addPartition({
          name: `Partition P${room.partitions.length + 1}`,
          x1Mm: dragState.x1,
          y1Mm: dragState.y1,
          x2Mm: dragState.x2,
          y2Mm: dragState.y2,
          thicknessMm: 140,
          heightMm: room.ceilingHeightMm,
          materialId: 'mat_plaster_gypsum',
        });
      }
    }
    setDragState(null);
  };

  const heatColor = thermalResult.deltaTC > 0 ? '#EF4444' : '#3B82F6';
  const showSolarOverlay =
    layers.solarRays && (activeModule === 'solar' || viewportMode === 'section');
  const showWindOverlay = activeModule === 'wind' && layers.airflowVectors;
  const showThermalOverlay = activeModule === 'thermal' && layers.thermalOverlay;
  const showDaylightOverlay = activeModule === 'daylight' && layers.daylightHeatmap;
  const showAcousticOverlay = activeModule === 'acoustics' && layers.acousticRays;

  const relSunAzRad = (((solarResult.position.azimuthDeg - room.orientationDeg) % 360) * Math.PI) / 180;
  const sunVecX = Math.sin(relSunAzRad);
  const sunVecY = -Math.cos(relSunAzRad);

  const relWindAzRad = (((windResult.windDirectionDeg - room.orientationDeg) % 360) * Math.PI) / 180;
  const windFromX = Math.sin(relWindAzRad);
  const windFromY = -Math.cos(relWindAzRad);

  const sectionGeom = getSectionCutGeometry(room, sectionCut);
  const elevGeom = getElevationGeometry(room, elevationSide);

  // ==================== RENDER FLOOR PLAN ====================
  const renderPlanView = () => {
    const selectedWallSide = selectedElement?.kind === 'wall' ? selectedElement.side : null;

    return (
      <g>
        {activeProject.importedUnderlay && (
          <image
            href={activeProject.importedUnderlay.dataUrl}
            x={-500}
            y={-500}
            width={L + 1000}
            height={W + 1000}
            opacity={activeProject.importedUnderlay.opacity}
            preserveAspectRatio="xMidYMid meet"
          />
        )}

        {/* Room Floor Surface */}
        <rect
          x={0}
          y={0}
          width={L}
          height={W}
          fill="var(--arch-surface)"
          stroke="none"
          className="cursor-pointer"
          onClick={() => setSelectedElement({ kind: 'room' })}
        />

        {/* Daylight Lux Heatmap Grid */}
        {showDaylightOverlay && (
          <g>
            {daylightResult.cells.map((cell) => {
              const cellW = L / daylightResult.cols;
              const cellH = W / daylightResult.rows;
              const x = cell.ix * cellW;
              const y = cell.iy * cellH;
              return (
                <g key={`${cell.ix}-${cell.iy}`}>
                  <rect
                    x={x}
                    y={y}
                    width={cellW}
                    height={cellH}
                    fill={luxColor(cell.lux, activeProject.daylight.falseColorMode)}
                    stroke={cell.glareRisk ? '#EA580C' : 'var(--arch-grid)'}
                    strokeWidth={cell.glareRisk ? 18 : 6}
                  />
                  <text
                    x={x + cellW / 2}
                    y={y + cellH / 2 + 25}
                    textAnchor="middle"
                    className="fill-[var(--arch-text)] font-mono text-[85px]"
                  >
                    {cell.lux}
                  </text>
                </g>
              );
            })}
          </g>
        )}

        {/* Thermal Floor/Envelope Gradient Tint */}
        {showThermalOverlay && (
          <g>
            <rect
              x={0}
              y={0}
              width={L}
              height={W}
              fill={thermalResult.netThermalBalanceW >= 0 ? 'rgba(249, 115, 22, 0.08)' : 'rgba(59, 130, 246, 0.08)'}
            />
            {[
              { x1: L / 2, y1: -T - 450, x2: L / 2, y2: 200, dir: thermalResult.deltaTC >= 0 ? 1 : -1 },
              { x1: L / 2, y1: W + T + 450, x2: L / 2, y2: W - 200, dir: thermalResult.deltaTC >= 0 ? 1 : -1 },
              { x1: -T - 450, y1: W / 2, x2: 200, y2: W / 2, dir: thermalResult.deltaTC >= 0 ? 1 : -1 },
              { x1: L + T + 450, y1: W / 2, x2: L - 200, y2: W / 2, dir: thermalResult.deltaTC >= 0 ? 1 : -1 },
            ].map((arr, idx) => {
              const sx = arr.dir > 0 ? arr.x1 : arr.x2;
              const sy = arr.dir > 0 ? arr.y1 : arr.y2;
              const ex = arr.dir > 0 ? arr.x2 : arr.x1;
              const ey = arr.dir > 0 ? arr.y2 : arr.y1;
              return (
                <line
                  key={idx}
                  x1={sx}
                  y1={sy}
                  x2={ex}
                  y2={ey}
                  stroke={heatColor}
                  strokeWidth={28}
                  markerEnd={thermalResult.deltaTC >= 0 ? 'url(#arrow-heat)' : 'url(#arrow-cool)'}
                />
              );
            })}
          </g>
        )}

        {/* Reference Architectural Desk / Scale Silhouette */}
        {layers.furnitureRef && (
          <g opacity={0.35} pointerEvents="none">
            <rect
              x={L * 0.28}
              y={W * 0.34}
              width={1600}
              height={800}
              fill="none"
              stroke="var(--arch-text-secondary)"
              strokeWidth={14}
              strokeDasharray="60 40"
            />
            <circle
              cx={L * 0.28 + 800}
              cy={W * 0.34 - 280}
              r={210}
              fill="none"
              stroke="var(--arch-text-secondary)"
              strokeWidth={12}
              strokeDasharray="40 30"
            />
          </g>
        )}

        {/* Solar Sunlight Penetration Polygons on Floor */}
        {showSolarOverlay && solarResult.position.isDaylight && (
          <g>
            {solarResult.windowPatches.map((patch) => {
              if (patch.floorPolygonMm.length < 3) return null;
              const pts = patch.floorPolygonMm.map((p) => `${p.x},${p.y}`).join(' ');
              return (
                <polygon
                  key={patch.windowId}
                  points={pts}
                  fill="rgba(245, 158, 11, 0.34)"
                  stroke="#F59E0B"
                  strokeWidth={20}
                />
              );
            })}
          </g>
        )}

        {/* Wind Pressure Zones & Streamlines */}
        {showWindOverlay && (
          <g>
            {activeProject.wind.showPressureZones &&
              windResult.pressureZones.map((pz) => {
                const color =
                  pz.zone === 'positive'
                    ? 'rgba(6, 182, 212, 0.28)'
                    : pz.zone === 'negative'
                      ? 'rgba(59, 130, 246, 0.16)'
                      : 'rgba(119, 124, 130, 0.12)';
                const strokeColor = pz.zone === 'positive' ? '#06B6D4' : '#3B82F6';
                if (pz.wall === 'north') {
                  return (
                    <g key={pz.wall}>
                      <rect x={0} y={-T - 340} width={L} height={240} fill={color} stroke={strokeColor} strokeWidth={12} strokeDasharray="50 30" />
                      <text x={L / 2} y={-T - 190} textAnchor="middle" className="fill-[var(--arch-text)] font-mono text-[115px]">
                        Cp {pz.cp >= 0 ? '+' : ''}{pz.cp.toFixed(2)}
                      </text>
                    </g>
                  );
                }
                if (pz.wall === 'south') {
                  return (
                    <g key={pz.wall}>
                      <rect x={0} y={W + T + 100} width={L} height={240} fill={color} stroke={strokeColor} strokeWidth={12} strokeDasharray="50 30" />
                      <text x={L / 2} y={W + T + 260} textAnchor="middle" className="fill-[var(--arch-text)] font-mono text-[115px]">
                        Cp {pz.cp >= 0 ? '+' : ''}{pz.cp.toFixed(2)}
                      </text>
                    </g>
                  );
                }
                if (pz.wall === 'west') {
                  return (
                    <g key={pz.wall}>
                      <rect x={-T - 340} y={0} width={240} height={W} fill={color} stroke={strokeColor} strokeWidth={12} strokeDasharray="50 30" />
                      <text
                        x={-T - 210}
                        y={W / 2}
                        textAnchor="middle"
                        transform={`rotate(-90 ${-T - 210} ${W / 2})`}
                        className="fill-[var(--arch-text)] font-mono text-[105px]"
                      >
                        Cp {pz.cp >= 0 ? '+' : ''}{pz.cp.toFixed(2)}
                      </text>
                    </g>
                  );
                }
                return (
                  <g key={pz.wall}>
                    <rect x={L + T + 100} y={0} width={240} height={W} fill={color} stroke={strokeColor} strokeWidth={12} strokeDasharray="50 30" />
                    <text
                      x={L + T + 230}
                      y={W / 2}
                      textAnchor="middle"
                      transform={`rotate(90 ${L + T + 230} ${W / 2})`}
                      className="fill-[var(--arch-text)] font-mono text-[105px]"
                    >
                      Cp {pz.cp >= 0 ? '+' : ''}{pz.cp.toFixed(2)}
                    </text>
                  </g>
                );
              })}

            {activeProject.wind.showStreamlines &&
              windResult.streamlines.map((sl, idx) => {
                if (sl.points.length < 2) return null;
                const d =
                  sl.points.length === 4
                    ? `M ${sl.points[0].x} ${sl.points[0].y} C ${sl.points[1].x} ${sl.points[1].y}, ${sl.points[2].x} ${sl.points[2].y}, ${sl.points[3].x} ${sl.points[3].y}`
                    : sl.points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ');
                const strokeW = Math.max(16, Math.min(44, 16 + sl.velocityMs * 5));
                const durSec = Math.max(0.55, Math.min(3.5, 4.2 / Math.max(0.5, sl.velocityMs)));
                return (
                  <path
                    key={idx}
                    d={d}
                    fill="none"
                    stroke="#06B6D4"
                    strokeWidth={strokeW}
                    strokeDasharray="110 70"
                    markerEnd="url(#arrow-wind)"
                  >
                    <animate
                      attributeName="stroke-dashoffset"
                      from="180"
                      to="0"
                      dur={`${durSec.toFixed(2)}s`}
                      repeatCount="indefinite"
                    />
                  </path>
                );
              })}

            {windResult.effectiveWindSpeedMs > 0.05 &&
              [-1, 0, 1].map((offset) => {
                const perpX = -windFromY * offset * 1200;
                const perpY = windFromX * offset * 1200;
                const startX = cx + windFromX * (Math.max(L, W) * 0.68) + perpX;
                const startY = cy + windFromY * (Math.max(L, W) * 0.68) + perpY;
                const endX = cx + windFromX * (Math.max(L, W) * 0.48) + perpX;
                const endY = cy + windFromY * (Math.max(L, W) * 0.48) + perpY;
                return (
                  <line
                    key={offset}
                    x1={startX}
                    y1={startY}
                    x2={endX}
                    y2={endY}
                    stroke="#0284C7"
                    strokeWidth={34}
                    markerEnd="url(#arrow-wind)"
                  />
                );
              })}
          </g>
        )}

        {/* Acoustic Reflection Rays & Draggable Source/Receiver */}
        {showAcousticOverlay && (
          <g>
            {[600, 1300, 2100].map((r) => (
              <circle
                key={r}
                cx={activeProject.acoustics.sourceXMm}
                cy={activeProject.acoustics.sourceYMm}
                r={r}
                fill="none"
                stroke="#8B5CF6"
                strokeWidth={14}
                strokeDasharray="40 40"
                opacity={0.45}
              />
            ))}
            <line
              x1={activeProject.acoustics.sourceXMm}
              y1={activeProject.acoustics.sourceYMm}
              x2={activeProject.acoustics.receiverXMm}
              y2={activeProject.acoustics.receiverYMm}
              stroke="#8B5CF6"
              strokeWidth={24}
            />
            {activeProject.acoustics.showReflections &&
              acousticResult.reflectionPaths.map((rp) => (
                <g key={rp.surface}>
                  <polyline
                    points={`${activeProject.acoustics.sourceXMm},${activeProject.acoustics.sourceYMm} ${rp.bounceXMm},${rp.bounceYMm} ${activeProject.acoustics.receiverXMm},${activeProject.acoustics.receiverYMm}`}
                    fill="none"
                    stroke="#8B5CF6"
                    strokeWidth={14}
                    strokeDasharray="55 35"
                    opacity={0.75}
                  />
                  <circle cx={rp.bounceXMm} cy={rp.bounceYMm} r={55} fill="#8B5CF6" />
                </g>
              ))}
            <g
              className="cursor-grab"
              onPointerDown={(e) => {
                e.stopPropagation();
                setSelectedElement({ kind: 'sound_source' });
                setDragState({ kind: 'sound_source' });
              }}
            >
              <circle
                cx={activeProject.acoustics.sourceXMm}
                cy={activeProject.acoustics.sourceYMm}
                r={130}
                fill="#8B5CF6"
                stroke="var(--arch-surface)"
                strokeWidth={24}
              />
              <text
                x={activeProject.acoustics.sourceXMm}
                y={activeProject.acoustics.sourceYMm + 42}
                textAnchor="middle"
                className="fill-white font-mono text-[115px] font-semibold"
              >
                S
              </text>
            </g>
            <g
              className="cursor-grab"
              onPointerDown={(e) => {
                e.stopPropagation();
                setSelectedElement({ kind: 'sound_receiver' });
                setDragState({ kind: 'sound_receiver' });
              }}
            >
              <circle
                cx={activeProject.acoustics.receiverXMm}
                cy={activeProject.acoustics.receiverYMm}
                r={120}
                fill="var(--arch-surface)"
                stroke="#8B5CF6"
                strokeWidth={28}
              />
              <text
                x={activeProject.acoustics.receiverXMm}
                y={activeProject.acoustics.receiverYMm + 40}
                textAnchor="middle"
                className="fill-[var(--arch-text)] font-mono text-[110px] font-semibold"
              >
                R
              </text>
            </g>
          </g>
        )}

        {/* Clickable Perimeter Walls */}
        {[
          { side: 'north' as const, x: -T, y: -T, w: L + T * 2, h: T },
          { side: 'south' as const, x: -T, y: W, w: L + T * 2, h: T },
          { side: 'west' as const, x: -T, y: 0, w: T, h: W },
          { side: 'east' as const, x: L, y: 0, w: T, h: W },
        ].map((wallRect) => {
          const isSel = selectedWallSide === wallRect.side;
          return (
            <rect
              key={wallRect.side}
              x={wallRect.x}
              y={wallRect.y}
              width={wallRect.w}
              height={wallRect.h}
              fill={
                isSel
                  ? '#0284C7'
                  : showThermalOverlay
                    ? heatColor
                    : 'var(--arch-text)'
              }
              fillOpacity={isSel ? 0.92 : showThermalOverlay ? 0.35 : 0.85}
              stroke={isSel ? '#0284C7' : 'var(--arch-text)'}
              strokeWidth={isSel ? 28 : 16}
              className="cursor-pointer"
              onPointerDown={(e) => {
                if (activeTool === 'select') {
                  e.stopPropagation();
                  setSelectedElement({ kind: 'wall', side: wallRect.side });
                }
              }}
            />
          );
        })}

        {/* Thermal Insulation Outer Layer Indicator */}
        {room.insulationThicknessMm > 0 && (
          <rect
            x={-T - room.insulationThicknessMm * 0.45}
            y={-T - room.insulationThicknessMm * 0.45}
            width={L + 2 * (T + room.insulationThicknessMm * 0.45)}
            height={W + 2 * (T + room.insulationThicknessMm * 0.45)}
            fill="none"
            stroke="#D97706"
            strokeWidth={14}
            strokeDasharray="45 35"
            opacity={showThermalOverlay ? 0.9 : 0.35}
            pointerEvents="none"
          />
        )}

        {/* Interior Partition Walls (Interactive drag & select) */}
        {room.partitions.map((p) => {
          const isSel = selectedElement?.kind === 'partition' && selectedElement.id === p.id;
          return (
            <g key={p.id}>
              <line
                x1={p.x1Mm}
                y1={p.y1Mm}
                x2={p.x2Mm}
                y2={p.y2Mm}
                stroke={isSel ? '#0284C7' : 'var(--arch-text)'}
                strokeWidth={p.thicknessMm}
                strokeLinecap="square"
                className="cursor-grab"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  setSelectedElement({ kind: 'partition', id: p.id });
                  const pt = clientToSvgMm(e.clientX, e.clientY);
                  setDragState({
                    kind: 'partition',
                    id: p.id,
                    startX: pt.x,
                    startY: pt.y,
                    origX1: p.x1Mm,
                    origY1: p.y1Mm,
                    origX2: p.x2Mm,
                    origY2: p.y2Mm,
                  });
                }}
              />
              {isSel && (
                <>
                  <circle cx={p.x1Mm} cy={p.y1Mm} r={65} fill="#0284C7" />
                  <circle cx={p.x2Mm} cy={p.y2Mm} r={65} fill="#0284C7" />
                </>
              )}
            </g>
          );
        })}

        {/* Partition Preview while drawing */}
        {dragState?.kind === 'draw_partition' && (
          <g pointerEvents="none">
            <line
              x1={dragState.x1}
              y1={dragState.y1}
              x2={dragState.x2}
              y2={dragState.y2}
              stroke="#0284C7"
              strokeWidth={140}
              strokeDasharray="90 50"
            />
            <text
              x={(dragState.x1 + dragState.x2) / 2}
              y={(dragState.y1 + dragState.y2) / 2 - 140}
              textAnchor="middle"
              className="fill-[#0284C7] font-mono text-[130px] font-semibold"
            >
              {formatDim(Math.hypot(dragState.x2 - dragState.x1, dragState.y2 - dragState.y1), units.dimensions)}
            </text>
          </g>
        )}

        {/* Windows (Cut through walls, draggable + edge resize handles) */}
        {room.windows.map((win) => {
          const span = getOpeningSpanMm(room, win);
          const isHoriz = win.wall === 'north' || win.wall === 'south';
          const isSel = selectedElement?.kind === 'window' && selectedElement.id === win.id;
          const x = isHoriz ? span.x1 : win.wall === 'west' ? -T : L;
          const y = isHoriz ? (win.wall === 'north' ? -T : W) : span.y1;
          const w = isHoriz ? span.x2 - span.x1 : T;
          const h = isHoriz ? T : span.y2 - span.y1;

          const ohDepth = win.overhangDepthMm;
          const ohLat = win.overhangOffsetMm ?? 0;
          const isOhSel = selectedElement?.kind === 'overhang' && selectedElement.id === win.id;
          let ohX = x;
          let ohY = y;
          let ohW = w;
          let ohH = h;
          if (win.wall === 'south') {
            ohX = x - win.overhangWidthExtensionMm + ohLat;
            ohY = W + T;
            ohW = w + win.overhangWidthExtensionMm * 2;
            ohH = ohDepth;
          } else if (win.wall === 'north') {
            ohX = x - win.overhangWidthExtensionMm + ohLat;
            ohY = -T - ohDepth;
            ohW = w + win.overhangWidthExtensionMm * 2;
            ohH = ohDepth;
          } else if (win.wall === 'west') {
            ohX = -T - ohDepth;
            ohY = y - win.overhangWidthExtensionMm + ohLat;
            ohW = ohDepth;
            ohH = h + win.overhangWidthExtensionMm * 2;
          } else {
            ohX = L + T;
            ohY = y - win.overhangWidthExtensionMm + ohLat;
            ohW = ohDepth;
            ohH = h + win.overhangWidthExtensionMm * 2;
          }

          return (
            <g
              key={win.id}
              className="cursor-grab"
              onPointerDown={(e) => {
                e.stopPropagation();
                setSelectedElement({ kind: 'window', id: win.id });
                setDragState({ kind: 'window', id: win.id, wall: win.wall });
              }}
            >
              {ohDepth > 0 && (
                <rect
                  x={ohX}
                  y={ohY}
                  width={ohW}
                  height={ohH}
                  fill="none"
                  stroke={isOhSel ? '#0284C7' : 'var(--arch-text-secondary)'}
                  strokeWidth={isOhSel ? 24 : 14}
                  strokeDasharray="65 45"
                  className="cursor-pointer"
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    setSelectedElement({ kind: 'overhang', id: win.id });
                  }}
                />
              )}
              <rect
                x={x}
                y={y}
                width={w}
                height={h}
                fill="var(--arch-surface)"
                stroke={isSel ? '#0284C7' : 'var(--arch-text)'}
                strokeWidth={isSel ? 34 : 18}
              />
              {isHoriz ? (
                <line x1={x} y1={y + h / 2} x2={x + w} y2={y + h / 2} stroke="#0284C7" strokeWidth={28} />
              ) : (
                <line x1={x + w / 2} y1={y} x2={x + w / 2} y2={y + h} stroke="#0284C7" strokeWidth={28} />
              )}

              {/* Edge Resize Handles when selected */}
              {isSel && (
                <>
                  <circle
                    cx={isHoriz ? x : x + w / 2}
                    cy={isHoriz ? y + h / 2 : y}
                    r={75}
                    fill="#0284C7"
                    stroke="#FFFFFF"
                    strokeWidth={18}
                    className={isHoriz ? 'cursor-ew-resize' : 'cursor-ns-resize'}
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      setDragState({ kind: 'window_resize', id: win.id, wall: win.wall, handle: 'start' });
                    }}
                  />
                  <circle
                    cx={isHoriz ? x + w : x + w / 2}
                    cy={isHoriz ? y + h / 2 : y + h}
                    r={75}
                    fill="#0284C7"
                    stroke="#FFFFFF"
                    strokeWidth={18}
                    className={isHoriz ? 'cursor-ew-resize' : 'cursor-ns-resize'}
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      setDragState({ kind: 'window_resize', id: win.id, wall: win.wall, handle: 'end' });
                    }}
                  />
                </>
              )}

              <text
                x={span.cx}
                y={isHoriz ? (win.wall === 'south' ? W + T + 230 : -T - 110) : span.cy}
                textAnchor="middle"
                className="fill-[var(--arch-text)] font-mono text-[125px] font-medium"
              >
                {win.name} ({win.openPercentage}%)
              </text>
            </g>
          );
        })}

        {/* Doors with architectural swing arc + edge resize */}
        {room.doors.map((door) => {
          const span = getOpeningSpanMm(room, door);
          const isHoriz = door.wall === 'north' || door.wall === 'south';
          const isSel = selectedElement?.kind === 'door' && selectedElement.id === door.id;
          const x = isHoriz ? span.x1 : door.wall === 'west' ? -T : L;
          const y = isHoriz ? (door.wall === 'north' ? -T : W) : span.y1;
          const w = isHoriz ? span.x2 - span.x1 : T;
          const h = isHoriz ? T : span.y2 - span.y1;
          const openAngle = (door.openPercentage / 100) * 90;
          const rad = (openAngle * Math.PI) / 180;

          let leafX2 = span.x1;
          let leafY2 = span.y1;
          if (door.wall === 'north') {
            leafX2 = span.x1 + door.widthMm * Math.cos(rad);
            leafY2 = door.widthMm * Math.sin(rad);
          } else if (door.wall === 'south') {
            leafX2 = span.x1 + door.widthMm * Math.cos(rad);
            leafY2 = W - door.widthMm * Math.sin(rad);
          } else if (door.wall === 'west') {
            leafX2 = door.widthMm * Math.sin(rad);
            leafY2 = span.y1 + door.widthMm * Math.cos(rad);
          } else {
            leafX2 = L - door.widthMm * Math.sin(rad);
            leafY2 = span.y1 + door.widthMm * Math.cos(rad);
          }

          return (
            <g
              key={door.id}
              className="cursor-grab"
              onPointerDown={(e) => {
                e.stopPropagation();
                setSelectedElement({ kind: 'door', id: door.id });
                setDragState({ kind: 'door', id: door.id, wall: door.wall });
              }}
            >
              <rect
                x={x}
                y={y}
                width={w}
                height={h}
                fill="var(--arch-surface)"
                stroke={isSel ? '#0284C7' : 'var(--arch-text-secondary)'}
                strokeWidth={isSel ? 34 : 16}
              />
              <circle
                cx={span.x1}
                cy={span.y1}
                r={door.widthMm}
                fill="none"
                stroke="var(--arch-text-secondary)"
                strokeWidth={12}
                strokeDasharray="40 35"
                clipPath="url(#room-interior-clip)"
              />
              <line
                x1={span.x1}
                y1={span.y1}
                x2={leafX2}
                y2={leafY2}
                stroke={isSel ? '#0284C7' : 'var(--arch-text)'}
                strokeWidth={26}
              />
              {isSel && (
                <circle
                  cx={isHoriz ? x + w : x + w / 2}
                  cy={isHoriz ? y + h / 2 : y + h}
                  r={70}
                  fill="#0284C7"
                  stroke="#FFFFFF"
                  strokeWidth={16}
                  className={isHoriz ? 'cursor-ew-resize' : 'cursor-ns-resize'}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    setDragState({ kind: 'door_resize', id: door.id, wall: door.wall, handle: 'end' });
                  }}
                />
              )}
            </g>
          );
        })}

        {/* Architectural Section Cut Plane Indicator (Draggable A — A') */}
        <g
          className={sectionCut.axis === 'ns' ? 'cursor-ew-resize' : 'cursor-ns-resize'}
          onPointerDown={(e) => {
            e.stopPropagation();
            setDragState({ kind: 'section_cut' });
          }}
        >
          <line
            x1={sectionGeom.cutLine.x1}
            y1={sectionGeom.cutLine.y1}
            x2={sectionGeom.cutLine.x2}
            y2={sectionGeom.cutLine.y2}
            stroke="var(--arch-text-secondary)"
            strokeWidth={16}
            strokeDasharray="140 60 30 60"
            opacity={0.75}
          />
          <circle cx={sectionGeom.cutLine.x1} cy={sectionGeom.cutLine.y1} r={115} fill="var(--arch-surface)" stroke="var(--arch-text)" strokeWidth={18} />
          <text x={sectionGeom.cutLine.x1} y={sectionGeom.cutLine.y1 + 42} textAnchor="middle" className="fill-[var(--arch-text)] font-mono text-[115px] font-bold">
            A
          </text>
          <circle cx={sectionGeom.cutLine.x2} cy={sectionGeom.cutLine.y2} r={115} fill="var(--arch-surface)" stroke="var(--arch-text)" strokeWidth={18} />
          <text x={sectionGeom.cutLine.x2} y={sectionGeom.cutLine.y2 + 42} textAnchor="middle" className="fill-[var(--arch-text)] font-mono text-[115px] font-bold">
            A&apos;
          </text>
        </g>

        {/* Sun Ray Indicator Vector Outside Building */}
        {showSolarOverlay && solarResult.position.isDaylight && (
          <g pointerEvents="none">
            <line
              x1={cx + sunVecX * (Math.max(L, W) * 0.72)}
              y1={cy + sunVecY * (Math.max(L, W) * 0.72)}
              x2={cx + sunVecX * (Math.max(L, W) * 0.52)}
              y2={cy + sunVecY * (Math.max(L, W) * 0.52)}
              stroke="#F59E0B"
              strokeWidth={38}
              markerEnd="url(#arrow-sun)"
            />
            <circle
              cx={cx + sunVecX * (Math.max(L, W) * 0.75)}
              cy={cy + sunVecY * (Math.max(L, W) * 0.75)}
              r={155}
              fill="#F59E0B"
              stroke="var(--arch-surface)"
              strokeWidth={24}
            />
          </g>
        )}

        {/* Dimension Callout Lines */}
        {layers.dimensions && (
          <g className="pointer-events-none">
            <line x1={0} y1={-T - 580} x2={L} y2={-T - 580} stroke="var(--arch-text-secondary)" strokeWidth={14} />
            <line x1={0} y1={-T - 680} x2={0} y2={-T - 480} stroke="var(--arch-text-secondary)" strokeWidth={14} />
            <line x1={L} y1={-T - 680} x2={L} y2={-T - 480} stroke="var(--arch-text-secondary)" strokeWidth={14} />
            <text x={L / 2} y={-T - 690} textAnchor="middle" className="fill-[var(--arch-text)] font-mono text-[145px]">
              {formatDim(L, units.dimensions)}
            </text>

            <line x1={-T - 580} y1={0} x2={-T - 580} y2={W} stroke="var(--arch-text-secondary)" strokeWidth={14} />
            <line x1={-T - 680} y1={0} x2={-T - 480} y2={0} stroke="var(--arch-text-secondary)" strokeWidth={14} />
            <line x1={-T - 680} y1={W} x2={-T - 480} y2={W} stroke="var(--arch-text-secondary)" strokeWidth={14} />
            <text
              x={-T - 700}
              y={W / 2}
              textAnchor="middle"
              transform={`rotate(-90 ${-T - 700} ${W / 2})`}
              className="fill-[var(--arch-text)] font-mono text-[145px]"
            >
              {formatDim(W, units.dimensions)}
            </text>
          </g>
        )}
      </g>
    );
  };

  // ==================== RENDER SECTION VIEW (Parametric N-S or E-W Cut) ====================
  const renderSectionView = () => {
    const secW = sectionGeom.spanLengthMm;
    const roofT = room.roofThicknessMm ?? 220;
    const floorT = room.floorThicknessMm ?? 200;
    const floorY = H;
    const ceilY = 0;

    const wallsVisible = layers.wallsVisible ?? true;
    const windowsVisible = layers.windowsVisible ?? true;
    const doorsVisible = layers.doorsVisible ?? true;
    const partitionsVisible = layers.partitionsVisible ?? true;
    const showLevels = layers.sectionLevels ?? true;
    const showBackground = layers.sectionBackground ?? true;

    // Pick sunlit window on right or left wall of section
    const endWin =
      sectionGeom.cutWindowsEnd[0] ||
      room.windows.find((w) => w.wall === sectionGeom.endWallSide);
    const startWin =
      sectionGeom.cutWindowsStart[0] ||
      room.windows.find((w) => w.wall === sectionGeom.startWallSide);

    const endPatch = endWin
      ? solarResult.windowPatches.find((p) => p.windowId === endWin.id)
      : undefined;
    const startPatch = startWin
      ? solarResult.windowPatches.find((p) => p.windowId === startWin.id)
      : undefined;

    const enterFromRight = Boolean(
      endWin && endPatch && endPatch.receivesDirectSun && solarResult.position.isDaylight
    );
    const enterFromLeft = Boolean(
      !enterFromRight &&
        startWin &&
        startPatch &&
        startPatch.receivesDirectSun &&
        solarResult.position.isDaylight
    );

    const projAltDeg = getProjectedSolarProfileAngleDeg(
      solarResult.position.altitudeDeg,
      solarResult.position.azimuthDeg,
      room.orientationDeg,
      sectionCut.axis
    );
    const projAltRad = (Math.max(2, Math.min(86, projAltDeg)) * Math.PI) / 180;

    const datumLevels = [
      { y: ceilY - roofT, tag: `TOR +${((H + roofT) / 1000).toFixed(2)}m` },
      { y: ceilY, tag: `TOC +${(H / 1000).toFixed(2)}m` },
      { y: floorY, tag: 'FFL ±0.00m' },
      { y: floorY + floorT, tag: `SSL -${(floorT / 1000).toFixed(2)}m` },
    ];

    const annotatedWin = sectionGeom.cutWindowsEnd[0] || sectionGeom.cutWindowsStart[0];
    if (annotatedWin) {
      datumLevels.push(
        {
          y: H - (annotatedWin.sillHeightMm + annotatedWin.heightMm),
          tag: `HEAD +${((annotatedWin.sillHeightMm + annotatedWin.heightMm) / 1000).toFixed(2)}m`,
        },
        {
          y: H - annotatedWin.sillHeightMm,
          tag: `SILL +${(annotatedWin.sillHeightMm / 1000).toFixed(2)}m`,
        }
      );
    }

    return (
      <g>
        {/* Interior Air Space Background */}
        <rect x={0} y={ceilY} width={secW} height={H} fill="var(--arch-surface)" />

        {/* Thermal Interior Air Tint when Thermal Overlay Active */}
        {showThermalOverlay && (
          <rect
            x={0}
            y={ceilY}
            width={secW}
            height={H}
            fill={thermalResult.netThermalBalanceW >= 0 ? 'rgba(249,115,22,0.12)' : 'rgba(59,130,246,0.12)'}
          />
        )}

        {/* Background Elevation Projection Lines (Uncut openings & partitions behind cut plane) */}
        {showBackground && (
          <g opacity={0.62}>
            {sectionGeom.backgroundPartitions.map((bp) =>
              partitionsVisible ? (
                <rect
                  key={`bg-p-${bp.id}`}
                  x={bp.posStartMm}
                  y={H - bp.heightMm}
                  width={Math.max(120, bp.posEndMm - bp.posStartMm)}
                  height={bp.heightMm}
                  fill="var(--arch-surface-subtle)"
                  fillOpacity={0.45}
                  stroke="var(--arch-text-secondary)"
                  strokeWidth={10}
                  strokeDasharray="40 28"
                />
              ) : null
            )}

            {sectionGeom.backgroundOpenings.map((op) => {
              if (op.kind === 'window' && !windowsVisible) return null;
              if (op.kind === 'door' && !doorsVisible) return null;
              const isSel = selectedElement?.kind === op.kind && selectedElement.id === op.id;
              const topY = H - op.sillHeightMm - op.heightMm;
              return (
                <g
                  key={`bg-op-${op.id}`}
                  className="cursor-pointer"
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelectedElement({ kind: op.kind, id: op.id });
                  }}
                >
                  <rect
                    x={op.posStartMm}
                    y={topY}
                    width={op.widthMm}
                    height={op.heightMm}
                    fill={op.kind === 'window' ? 'rgba(154,198,214,0.18)' : 'var(--arch-surface-subtle)'}
                    stroke={isSel ? '#0284C7' : 'var(--arch-text-secondary)'}
                    strokeWidth={isSel ? 18 : 10}
                  />
                  {op.kind === 'window' && (
                    <line
                      x1={op.posStartMm + op.widthMm / 2}
                      y1={topY}
                      x2={op.posStartMm + op.widthMm / 2}
                      y2={topY + op.heightMm}
                      stroke="var(--arch-text-secondary)"
                      strokeWidth={7}
                    />
                  )}
                </g>
              );
            })}
          </g>
        )}

        {/* Ground Line, Concrete Slab Poche & Subgrade */}
        <line x1={-1100} y1={floorY} x2={secW + 1100} y2={floorY} stroke="var(--arch-text)" strokeWidth={24} />
        <rect
          x={-900}
          y={floorY}
          width={secW + 1800}
          height={floorT}
          fill="var(--arch-surface-subtle)"
          stroke="var(--arch-text)"
          strokeWidth={18}
        />
        <rect
          x={-900}
          y={floorY + floorT}
          width={secW + 1800}
          height={180}
          fill="var(--arch-grid)"
          stroke="var(--arch-text-secondary)"
          strokeWidth={10}
        />

        {/* Roof Structural Assembly */}
        <rect
          x={-T - (room.insulationThicknessMm > 0 ? Math.min(180, room.insulationThicknessMm * 0.6) : 0)}
          y={ceilY - roofT}
          width={
            secW +
            T * 2 +
            (room.insulationThicknessMm > 0 ? Math.min(180, room.insulationThicknessMm * 0.6) * 2 : 0)
          }
          height={roofT}
          fill="var(--arch-text)"
          fillOpacity={0.22}
          stroke="var(--arch-text)"
          strokeWidth={18}
        />

        {/* Daylight Section Distribution */}
        {showDaylightOverlay && (endWin || startWin) && (
          <polygon
            points={
              enterFromLeft && startWin
                ? `0,${H - (startWin.sillHeightMm + startWin.heightMm)} ${secW},${H - 750} ${secW},${floorY} 0,${floorY}`
                : `0,${H - 750} ${secW},${H - ((endWin || startWin)!.sillHeightMm + (endWin || startWin)!.heightMm)} ${secW},${floorY} 0,${floorY}`
            }
            fill="rgba(234, 179, 8, 0.24)"
          />
        )}

        {/* Projected Solar Penetration Rays in Section (handles both Left & Right wall sun entry) */}
        {showSolarOverlay && (enterFromRight || enterFromLeft) && (
          <g>
            {(() => {
              const activeWin = enterFromRight ? endWin! : startWin!;
              const winBotY = H - activeWin.sillHeightMm;
              const winTopY = H - (activeWin.sillHeightMm + activeWin.heightMm);
              const tanA = Math.tan(projAltRad);

              const ohGap = activeWin.overhangHeightOffsetMm ?? 30;

              if (enterFromRight) {
                const ohTipX = secW + T + activeWin.overhangDepthMm;
                const ohY = winTopY - ohGap;
                const topHitFloorX = ohTipX - (H - ohY) / tanA;
                const botHitFloorX = secW - activeWin.sillHeightMm / tanA;
                const clampedTop = Math.max(0, Math.min(secW, topHitFloorX));
                const clampedBot = Math.max(0, Math.min(secW, botHitFloorX));
                return (
                  <g>
                    {clampedBot > clampedTop && (
                      <polygon
                        points={`${secW},${winTopY} ${clampedTop},${floorY} ${clampedBot},${floorY} ${secW},${winBotY}`}
                        fill="rgba(245, 158, 11, 0.30)"
                      />
                    )}
                    <line
                      x1={ohTipX + 900}
                      y1={ohY - 900 * tanA}
                      x2={clampedTop}
                      y2={floorY}
                      stroke="#F59E0B"
                      strokeWidth={20}
                      strokeDasharray="60 35"
                    />
                    <line
                      x1={secW + 900}
                      y1={winBotY - 900 * tanA}
                      x2={clampedBot}
                      y2={floorY}
                      stroke="#F59E0B"
                      strokeWidth={20}
                    />
                    <text
                      x={secW + 320}
                      y={winTopY - 220}
                      className="fill-[#D97706] font-mono text-[115px] font-semibold"
                    >
                      β={projAltDeg.toFixed(1)}°
                    </text>
                  </g>
                );
              }

              const ohTipX = -T - activeWin.overhangDepthMm;
              const ohY = winTopY - ohGap;
              const topHitFloorX = ohTipX + (H - ohY) / tanA;
              const botHitFloorX = activeWin.sillHeightMm / tanA;
              const clampedTop = Math.max(0, Math.min(secW, topHitFloorX));
              const clampedBot = Math.max(0, Math.min(secW, botHitFloorX));
              return (
                <g>
                  {clampedTop > clampedBot && (
                    <polygon
                      points={`0,${winTopY} ${clampedTop},${floorY} ${clampedBot},${floorY} 0,${winBotY}`}
                      fill="rgba(245, 158, 11, 0.30)"
                    />
                  )}
                  <line
                    x1={ohTipX - 900}
                    y1={ohY - 900 * tanA}
                    x2={clampedTop}
                    y2={floorY}
                    stroke="#F59E0B"
                    strokeWidth={20}
                    strokeDasharray="60 35"
                  />
                  <line
                    x1={-900}
                    y1={winBotY - 900 * tanA}
                    x2={clampedBot}
                    y2={floorY}
                    stroke="#F59E0B"
                    strokeWidth={20}
                  />
                  <text
                    x={-880}
                    y={winTopY - 220}
                    className="fill-[#D97706] font-mono text-[115px] font-semibold"
                  >
                    β={projAltDeg.toFixed(1)}°
                  </text>
                </g>
              );
            })()}
          </g>
        )}

        {/* Wind & Stack Airflow Cross-Section Arrows */}
        {showWindOverlay && windResult.estimatedAirflowM3S > 0.001 && (
          <g>
            <path
              d={
                sectionGeom.flipped
                  ? `M -750 ${H * 0.54} C ${secW * 0.35} ${H * 0.56}, ${secW * 0.65} ${H * 0.44}, ${secW + 800} ${H * 0.48}`
                  : `M ${secW + 800} ${H * 0.48} C ${secW * 0.65} ${H * 0.44}, ${secW * 0.35} ${H * 0.56}, -750 ${H * 0.52}`
              }
              fill="none"
              stroke="#06B6D4"
              strokeWidth={30}
              strokeDasharray="95 55"
              markerEnd="url(#arrow-wind)"
            />
            <path
              d={
                sectionGeom.flipped
                  ? `M -650 ${H * 0.68} C ${secW * 0.3} ${H * 0.64}, ${secW * 0.5} ${H * 0.72}, ${secW + 650} ${H * 0.65}`
                  : `M ${secW + 650} ${H * 0.65} C ${secW * 0.5} ${H * 0.72}, ${secW * 0.3} ${H * 0.64}, -650 ${H * 0.68}`
              }
              fill="none"
              stroke="#0284C7"
              strokeWidth={20}
              strokeDasharray="70 50"
              markerEnd="url(#arrow-wind)"
            />
          </g>
        )}

        {/* Cut Left & Right Envelope Walls (heavy poche + insulation band) */}
        {wallsVisible && (
          <g>
            <rect
              x={-T}
              y={ceilY}
              width={T}
              height={H}
              fill={showThermalOverlay ? heatColor : 'var(--arch-text)'}
              fillOpacity={showThermalOverlay ? 0.45 : 0.85}
              stroke="var(--arch-text)"
              strokeWidth={16}
            />
            <rect
              x={secW}
              y={ceilY}
              width={T}
              height={H}
              fill={showThermalOverlay ? heatColor : 'var(--arch-text)'}
              fillOpacity={showThermalOverlay ? 0.45 : 0.85}
              stroke="var(--arch-text)"
              strokeWidth={16}
            />

            {room.insulationThicknessMm > 0 && (
              <>
                <rect
                  x={-T - Math.min(180, room.insulationThicknessMm * 0.6)}
                  y={ceilY}
                  width={Math.min(180, room.insulationThicknessMm * 0.6)}
                  height={H}
                  fill="#D97706"
                  fillOpacity={0.35}
                  stroke="#D97706"
                  strokeWidth={10}
                />
                <rect
                  x={secW + T}
                  y={ceilY}
                  width={Math.min(180, room.insulationThicknessMm * 0.6)}
                  height={H}
                  fill="#D97706"
                  fillOpacity={0.35}
                  stroke="#D97706"
                  strokeWidth={10}
                />
              </>
            )}
          </g>
        )}

        {/* Intersected Interior Partitions */}
        {partitionsVisible &&
          sectionGeom.cutPartitions.map((cp) => {
            const isSel = selectedElement?.kind === 'partition' && selectedElement.id === cp.partition.id;
            return (
              <rect
                key={cp.partition.id}
                x={cp.intersectPosMm - cp.thicknessMm / 2}
                y={H - cp.heightMm}
                width={cp.thicknessMm}
                height={cp.heightMm}
                fill={isSel ? '#0284C7' : 'var(--arch-text)'}
                fillOpacity={0.78}
                stroke="var(--arch-text)"
                strokeWidth={12}
                className="cursor-pointer"
                onClick={(e) => {
                  e.stopPropagation();
                  setSelectedElement({ kind: 'partition', id: cp.partition.id });
                }}
              />
            );
          })}

        {/* Intersected Left Wall Openings */}
        {windowsVisible &&
          sectionGeom.cutWindowsStart.map((w) => {
            const isSel = selectedElement?.kind === 'window' && selectedElement.id === w.id;
            return (
              <g
                key={w.id}
                className="cursor-pointer"
                onClick={(e) => {
                  e.stopPropagation();
                  setSelectedElement({ kind: 'window', id: w.id });
                }}
              >
                <rect
                  x={-T}
                  y={H - w.sillHeightMm - w.heightMm}
                  width={T}
                  height={w.heightMm}
                  fill="var(--arch-surface)"
                  stroke={isSel ? '#0284C7' : '#0284C7'}
                  strokeWidth={isSel ? 32 : 20}
                />
                <line
                  x1={-T / 2}
                  y1={H - w.sillHeightMm - w.heightMm}
                  x2={-T / 2}
                  y2={H - w.sillHeightMm}
                  stroke="#0284C7"
                  strokeWidth={10}
                />
                {w.overhangDepthMm > 0 && (() => {
                  const ohThick = w.overhangThicknessMm ?? 80;
                  const ohGap = w.overhangHeightOffsetMm ?? 30;
                  const isOhSel = selectedElement?.kind === 'overhang' && selectedElement.id === w.id;
                  return (
                    <rect
                      x={-T - w.overhangDepthMm}
                      y={H - w.sillHeightMm - w.heightMm - ohGap - ohThick}
                      width={w.overhangDepthMm}
                      height={ohThick}
                      fill={isOhSel ? '#0284C7' : 'var(--arch-text)'}
                      className="cursor-pointer"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedElement({ kind: 'overhang', id: w.id });
                      }}
                    />
                  );
                })()}
              </g>
            );
          })}

        {doorsVisible &&
          sectionGeom.cutDoorsStart.map((d) => {
            const isSel = selectedElement?.kind === 'door' && selectedElement.id === d.id;
            return (
              <rect
                key={d.id}
                x={-T}
                y={H - d.heightMm}
                width={T}
                height={d.heightMm}
                fill="var(--arch-surface-subtle)"
                stroke={isSel ? '#0284C7' : 'var(--arch-text)'}
                strokeWidth={isSel ? 30 : 20}
                className="cursor-pointer"
                onClick={(e) => {
                  e.stopPropagation();
                  setSelectedElement({ kind: 'door', id: d.id });
                }}
              />
            );
          })}

        {/* Intersected Right Wall Openings */}
        {windowsVisible &&
          sectionGeom.cutWindowsEnd.map((w) => {
            const isSel = selectedElement?.kind === 'window' && selectedElement.id === w.id;
            return (
              <g
                key={w.id}
                className="cursor-pointer"
                onClick={(e) => {
                  e.stopPropagation();
                  setSelectedElement({ kind: 'window', id: w.id });
                }}
              >
                <rect
                  x={secW}
                  y={H - w.sillHeightMm - w.heightMm}
                  width={T}
                  height={w.heightMm}
                  fill="var(--arch-surface)"
                  stroke={isSel ? '#0284C7' : '#0284C7'}
                  strokeWidth={isSel ? 32 : 20}
                />
                <line
                  x1={secW + T / 2}
                  y1={H - w.sillHeightMm - w.heightMm}
                  x2={secW + T / 2}
                  y2={H - w.sillHeightMm}
                  stroke="#0284C7"
                  strokeWidth={10}
                />
                {w.overhangDepthMm > 0 && (() => {
                  const ohThick = w.overhangThicknessMm ?? 80;
                  const ohGap = w.overhangHeightOffsetMm ?? 30;
                  const isOhSel = selectedElement?.kind === 'overhang' && selectedElement.id === w.id;
                  return (
                    <rect
                      x={secW + T}
                      y={H - w.sillHeightMm - w.heightMm - ohGap - ohThick}
                      width={w.overhangDepthMm}
                      height={ohThick}
                      fill={isOhSel ? '#0284C7' : 'var(--arch-text)'}
                      className="cursor-pointer"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedElement({ kind: 'overhang', id: w.id });
                      }}
                    />
                  );
                })()}
              </g>
            );
          })}

        {doorsVisible &&
          sectionGeom.cutDoorsEnd.map((d) => {
            const isSel = selectedElement?.kind === 'door' && selectedElement.id === d.id;
            return (
              <rect
                key={d.id}
                x={secW}
                y={H - d.heightMm}
                width={T}
                height={d.heightMm}
                fill="var(--arch-surface-subtle)"
                stroke={isSel ? '#0284C7' : 'var(--arch-text)'}
                strokeWidth={isSel ? 30 : 20}
                className="cursor-pointer"
                onClick={(e) => {
                  e.stopPropagation();
                  setSelectedElement({ kind: 'door', id: d.id });
                }}
              />
            );
          })}

        {/* Architectural Elevation Datum Annotations */}
        {showLevels && (
          <g className="pointer-events-none">
            {(() => {
              const maxRightOverhang = sectionGeom.cutWindowsEnd.reduce(
                (m, w) => Math.max(m, w.overhangDepthMm || 0),
                0
              );
              const leaderStart = secW + T + Math.max(180, maxRightOverhang + 160);
              const xTick = secW + T + Math.max(520, maxRightOverhang + 420);
              return datumLevels.map((lvl, idx) => (
                <g key={`${lvl.tag}-${idx}`}>
                  <line
                    x1={leaderStart}
                    y1={lvl.y}
                    x2={xTick + 680}
                    y2={lvl.y}
                    stroke="var(--arch-text-secondary)"
                    strokeWidth={8}
                    strokeDasharray="40 24"
                  />
                  <polygon
                    points={`${xTick},${lvl.y} ${xTick - 55},${lvl.y - 75} ${xTick + 55},${lvl.y - 75}`}
                    fill="none"
                    stroke="var(--arch-text)"
                    strokeWidth={10}
                  />
                  <text
                    x={xTick + 85}
                    y={lvl.y - 25}
                    className="fill-[var(--arch-text)] font-mono text-[102px] font-medium"
                  >
                    {lvl.tag}
                  </text>
                </g>
              ));
            })()}
          </g>
        )}

        {/* Section Dimension & Title Callouts */}
        {layers.dimensions && (
          <g className="pointer-events-none">
            <line x1={-T - 420} y1={0} x2={-T - 420} y2={H} stroke="var(--arch-text-secondary)" strokeWidth={14} />
            <line x1={-T - 510} y1={0} x2={-T - 330} y2={0} stroke="var(--arch-text-secondary)" strokeWidth={14} />
            <line x1={-T - 510} y1={H} x2={-T - 330} y2={H} stroke="var(--arch-text-secondary)" strokeWidth={14} />
            <text
              x={-T - 560}
              y={H / 2}
              textAnchor="middle"
              transform={`rotate(-90 ${-T - 560} ${H / 2})`}
              className="fill-[var(--arch-text)] font-mono text-[140px]"
            >
              {formatDim(H, units.dimensions)}
            </text>
            <line x1={0} y1={H + floorT + 460} x2={secW} y2={H + floorT + 460} stroke="var(--arch-text-secondary)" strokeWidth={14} />
            <line x1={0} y1={H + floorT + 370} x2={0} y2={H + floorT + 550} stroke="var(--arch-text-secondary)" strokeWidth={14} />
            <line x1={secW} y1={H + floorT + 370} x2={secW} y2={H + floorT + 550} stroke="var(--arch-text-secondary)" strokeWidth={14} />
            <text x={secW / 2} y={H + floorT + 660} textAnchor="middle" className="fill-[var(--arch-text)] font-mono text-[138px] font-semibold">
              SECTION A–A&apos; ({sectionGeom.leftLabel} → {sectionGeom.rightLabel}) · CUT {sectionCut.positionPct}% ({formatDim(sectionGeom.cutCoordMm, units.dimensions)}) · SPAN {formatDim(secW, units.dimensions)}
            </text>
          </g>
        )}
      </g>
    );
  };

  // ==================== RENDER ELEVATION VIEW (North / South / East / West) ====================
  const renderElevationView = () => {
    const wallLen = elevGeom.wallLengthMm;
    const roofT = room.roofThicknessMm ?? 220;

    return (
      <g>
        <line x1={-800} y1={H} x2={wallLen + 800} y2={H} stroke="var(--arch-text)" strokeWidth={24} />
        <rect
          x={0}
          y={0}
          width={wallLen}
          height={H}
          fill="var(--arch-surface)"
          stroke="var(--arch-text)"
          strokeWidth={22}
        />
        {/* Roof Fascia */}
        <rect
          x={-120}
          y={-roofT}
          width={wallLen + 240}
          height={roofT}
          fill="var(--arch-text)"
          fillOpacity={0.14}
          stroke="var(--arch-text)"
          strokeWidth={18}
        />

        {elevGeom.openings.map((op) => {
          const wy = H - op.sillHeightMm - op.heightMm;
          const isSel =
            (selectedElement?.kind === op.kind && selectedElement.id === op.id) || false;

          if (op.kind === 'window') {
            const patch = solarResult.windowPatches.find((p) => p.windowId === op.id);
            const shadowDropMm = Math.round(op.heightMm * (patch?.shadedByOverhangFraction ?? 0));
            return (
              <g
                key={op.id}
                className="cursor-pointer"
                onClick={(e) => {
                  e.stopPropagation();
                  setSelectedElement({ kind: 'window', id: op.id });
                }}
              >
                <rect
                  x={op.leftMm}
                  y={wy}
                  width={op.widthMm}
                  height={op.heightMm}
                  fill="rgba(154, 198, 214, 0.45)"
                  stroke={isSel ? '#0284C7' : 'var(--arch-text)'}
                  strokeWidth={isSel ? 34 : 20}
                />
                {/* Center mullion line */}
                <line
                  x1={op.leftMm + op.widthMm / 2}
                  y1={wy}
                  x2={op.leftMm + op.widthMm / 2}
                  y2={wy + op.heightMm}
                  stroke="var(--arch-text)"
                  strokeWidth={12}
                  opacity={0.45}
                />
                {showSolarOverlay && shadowDropMm > 0 && (
                  <rect
                    x={op.leftMm}
                    y={wy}
                    width={op.widthMm}
                    height={shadowDropMm}
                    fill="rgba(23, 25, 28, 0.35)"
                  />
                )}
                {op.overhangDepthMm > 0 && (() => {
                  const ohExt = op.overhangWidthExtensionMm ?? 0;
                  const ohThick = op.overhangThicknessMm ?? 80;
                  const ohGap = op.overhangHeightOffsetMm ?? 30;
                  const ohLat = op.overhangOffsetMm ?? 0;
                  const isOhSel = selectedElement?.kind === 'overhang' && selectedElement.id === op.id;
                  return (
                    <rect
                      x={op.leftMm - ohExt + ohLat}
                      y={wy - ohGap - ohThick}
                      width={op.widthMm + ohExt * 2}
                      height={ohThick}
                      fill={isOhSel ? '#0284C7' : 'var(--arch-text)'}
                      className="cursor-pointer"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedElement({ kind: 'overhang', id: op.id });
                      }}
                    />
                  );
                })()}
                <text
                  x={op.leftMm + op.widthMm / 2}
                  y={wy + op.heightMm / 2 + 40}
                  textAnchor="middle"
                  className="fill-[var(--arch-text)] font-mono text-[125px]"
                >
                  {op.widthMm}×{op.heightMm}
                </text>
              </g>
            );
          }

          return (
            <g
              key={op.id}
              className="cursor-pointer"
              onClick={(e) => {
                e.stopPropagation();
                setSelectedElement({ kind: 'door', id: op.id });
              }}
            >
              <rect
                x={op.leftMm}
                y={wy}
                width={op.widthMm}
                height={op.heightMm}
                fill="var(--arch-surface-subtle)"
                stroke={isSel ? '#0284C7' : 'var(--arch-text)'}
                strokeWidth={isSel ? 34 : 20}
              />
              <circle
                cx={op.leftMm + op.widthMm - 120}
                cy={wy + op.heightMm / 2}
                r={35}
                fill="var(--arch-text)"
              />
            </g>
          );
        })}

        {/* Facade Corner & Title Annotations */}
        <text x={0} y={H + 220} textAnchor="start" className="fill-[var(--arch-text-secondary)] font-mono text-[115px]">
          {elevGeom.leftCornerLabel}
        </text>
        <text x={wallLen} y={H + 220} textAnchor="end" className="fill-[var(--arch-text-secondary)] font-mono text-[115px]">
          {elevGeom.rightCornerLabel}
        </text>
        <text x={wallLen / 2} y={H + 450} textAnchor="middle" className="fill-[var(--arch-text)] font-mono text-[145px]">
          {elevationSide.toUpperCase()} ELEVATION (Az {Math.round(elevGeom.outwardAzimuthDeg)}°) — {formatDim(wallLen, units.dimensions)} × {formatDim(H, units.dimensions)}
        </text>
      </g>
    );
  };

  // ==================== RENDER AXONOMETRIC VIEW ====================
  const renderAxonView = () => {
    const iso = (x: number, y: number, z: number) => {
      const ix = (x - y) * 0.866;
      const iy = (x + y) * 0.5 - z;
      return { x: ix + L * 0.45, y: iy + W * 0.25 };
    };
    const p000 = iso(0, 0, 0);
    const pL00 = iso(L, 0, 0);
    const pLW0 = iso(L, W, 0);
    const p0W0 = iso(0, W, 0);

    const p00H = iso(0, 0, H);
    const pL0H = iso(L, 0, H);
    const pLWH = iso(L, W, H);
    const p0WH = iso(0, W, H);

    return (
      <g>
        <polygon
          points={`${p000.x},${p000.y} ${pL00.x},${pL00.y} ${pLW0.x},${pLW0.y} ${p0W0.x},${p0W0.y}`}
          fill="var(--arch-surface)"
          stroke="var(--arch-text)"
          strokeWidth={18}
        />

        {showSolarOverlay &&
          solarResult.windowPatches.map((patch) => {
            if (patch.floorPolygonMm.length < 3) return null;
            const pts = patch.floorPolygonMm
              .map((pt) => {
                const p = iso(pt.x, pt.y, 10);
                return `${p.x},${p.y}`;
              })
              .join(' ');
            return (
              <polygon
                key={patch.windowId}
                points={pts}
                fill="rgba(245, 158, 11, 0.42)"
                stroke="#F59E0B"
                strokeWidth={18}
              />
            );
          })}

        {/* Interior Partition Walls in Axonometric */}
        {room.partitions.map((p) => {
          const a = iso(p.x1Mm, p.y1Mm, 0);
          const b = iso(p.x2Mm, p.y2Mm, 0);
          const c = iso(p.x2Mm, p.y2Mm, p.heightMm);
          const d = iso(p.x1Mm, p.y1Mm, p.heightMm);
          return (
            <polygon
              key={p.id}
              points={`${a.x},${a.y} ${b.x},${b.y} ${c.x},${c.y} ${d.x},${d.y}`}
              fill="var(--arch-text-secondary)"
              fillOpacity={0.32}
              stroke="var(--arch-text)"
              strokeWidth={14}
            />
          );
        })}

        {/* Back Walls (North & West) */}
        <polygon
          points={`${p000.x},${p000.y} ${pL00.x},${pL00.y} ${pL0H.x},${pL0H.y} ${p00H.x},${p00H.y}`}
          fill="var(--arch-surface-subtle)"
          fillOpacity={0.85}
          stroke="var(--arch-text)"
          strokeWidth={16}
        />
        <polygon
          points={`${p000.x},${p000.y} ${p0W0.x},${p0W0.y} ${p0WH.x},${p0WH.y} ${p00H.x},${p00H.y}`}
          fill="var(--arch-surface-subtle)"
          fillOpacity={0.7}
          stroke="var(--arch-text)"
          strokeWidth={16}
        />

        {/* Front South & East Walls Wireframe */}
        <polygon
          points={`${p0W0.x},${p0W0.y} ${pLW0.x},${pLW0.y} ${pLWH.x},${pLWH.y} ${p0WH.x},${p0WH.y}`}
          fill="var(--arch-surface)"
          fillOpacity={0.22}
          stroke="var(--arch-text)"
          strokeWidth={18}
        />
        <polygon
          points={`${pL00.x},${pL00.y} ${pLW0.x},${pLW0.y} ${pLWH.x},${pLWH.y} ${pL0H.x},${pL0H.y}`}
          fill="var(--arch-surface)"
          fillOpacity={0.18}
          stroke="var(--arch-text)"
          strokeWidth={18}
        />

        {/* Windows & Doors in Axonometric */}
        {room.windows.map((win) => {
          const span = getOpeningSpanMm(room, win);
          const z1 = win.sillHeightMm;
          const z2 = win.sillHeightMm + win.heightMm;
          const a = iso(span.x1, span.y1, z1);
          const b = iso(span.x2, span.y2, z1);
          const c = iso(span.x2, span.y2, z2);
          const d = iso(span.x1, span.y1, z2);
          return (
            <polygon
              key={win.id}
              points={`${a.x},${a.y} ${b.x},${b.y} ${c.x},${c.y} ${d.x},${d.y}`}
              fill="rgba(2, 132, 199, 0.28)"
              stroke="#0284C7"
              strokeWidth={22}
            />
          );
        })}

        {room.doors.map((door) => {
          const span = getOpeningSpanMm(room, door);
          const a = iso(span.x1, span.y1, 0);
          const b = iso(span.x2, span.y2, 0);
          const c = iso(span.x2, span.y2, door.heightMm);
          const d = iso(span.x1, span.y1, door.heightMm);
          return (
            <polygon
              key={door.id}
              points={`${a.x},${a.y} ${b.x},${b.y} ${c.x},${c.y} ${d.x},${d.y}`}
              fill="rgba(164, 123, 79, 0.35)"
              stroke="var(--arch-text)"
              strokeWidth={18}
            />
          );
        })}

        {showWindOverlay &&
          windResult.streamlines.map((sl, idx) => {
            const pts = sl.points
              .map((p) => {
                const a = iso(p.x, p.y, H * 0.45);
                return `${a.x},${a.y}`;
              })
              .join(' ');
            return (
              <polyline
                key={idx}
                points={pts}
                fill="none"
                stroke="#06B6D4"
                strokeWidth={26}
                strokeDasharray="80 50"
              />
            );
          })}
      </g>
    );
  };

  const measuredDistMm =
    measurePts.p1 && measurePts.p2
      ? Math.hypot(measurePts.p2.x - measurePts.p1.x, measurePts.p2.y - measurePts.p1.y)
      : null;

  return (
    <div
      ref={containerRef}
      className={`relative h-full w-full overflow-hidden select-none ${layers.grid ? 'arch-grid-bg' : 'bg-[var(--arch-bg)]'}`}
      data-testid="viewport-2d"
    >
      <svg
        ref={svgRef}
        viewBox={`${vbMinX} ${vbMinY} ${effWidth} ${effHeight}`}
        className={`h-full w-full ${activeTool === 'pan' ? 'cursor-grab' : activeTool === 'zoom' ? 'cursor-zoom-in' : 'cursor-crosshair'}`}
        onWheel={handleWheel}
        onPointerDown={handleSvgPointerDown}
        onPointerMove={handleSvgPointerMove}
        onPointerUp={handleSvgPointerUp}
        onPointerLeave={handleSvgPointerUp}
      >
        <defs>
          <marker id="arrow-sun" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
            <path d="M 0 1 L 10 5 L 0 9 z" fill="#F59E0B" />
          </marker>
          <marker id="arrow-wind" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
            <path d="M 0 1 L 10 5 L 0 9 z" fill="#06B6D4" />
          </marker>
          <marker id="arrow-heat" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
            <path d="M 0 1 L 10 5 L 0 9 z" fill="#EF4444" />
          </marker>
          <marker id="arrow-cool" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
            <path d="M 0 1 L 10 5 L 0 9 z" fill="#3B82F6" />
          </marker>
          <clipPath id="room-interior-clip">
            <rect x={0} y={0} width={L} height={W} />
          </clipPath>
        </defs>

        {viewportMode === 'plan' && renderPlanView()}
        {viewportMode === 'section' && renderSectionView()}
        {viewportMode === 'elevation' && renderElevationView()}
        {viewportMode === 'axon' && renderAxonView()}

        {/* 2D Measurement Tool Overlay */}
        {measurePts.p1 && (
          <g pointerEvents="none">
            <circle cx={measurePts.p1.x} cy={measurePts.p1.y} r={80} fill="#0284C7" stroke="#FFFFFF" strokeWidth={20} />
            {measurePts.p2 && (
              <>
                <line
                  x1={measurePts.p1.x}
                  y1={measurePts.p1.y}
                  x2={measurePts.p2.x}
                  y2={measurePts.p2.y}
                  stroke="#0284C7"
                  strokeWidth={24}
                  strokeDasharray="60 35"
                />
                <circle cx={measurePts.p2.x} cy={measurePts.p2.y} r={80} fill="#0284C7" stroke="#FFFFFF" strokeWidth={20} />
                <text
                  x={(measurePts.p1.x + measurePts.p2.x) / 2}
                  y={(measurePts.p1.y + measurePts.p2.y) / 2 - 110}
                  textAnchor="middle"
                  className="fill-[#0284C7] font-mono text-[140px] font-semibold"
                >
                  {formatDim(measuredDistMm ?? 0, units.dimensions)}
                </text>
              </>
            )}
          </g>
        )}
      </svg>

      {/* HUD: Facade Selector (Top Left in Elevation View) */}
      {viewportMode === 'elevation' && (
        <div className="absolute top-3 left-3 flex items-center gap-1 border border-[var(--arch-border)] bg-[var(--arch-surface)] p-1 text-xs">
          <span className="px-1.5 font-mono text-[11px] uppercase tracking-wider text-[var(--arch-text-secondary)]">
            Facade
          </span>
          {(['south', 'east', 'north', 'west'] as ElevationSide[]).map((side) => (
            <button
              key={side}
              type="button"
              onClick={() => setElevationSide(side)}
              className={`px-2 py-0.5 font-mono text-[11px] uppercase ${
                elevationSide === side
                  ? 'bg-[var(--arch-text)] text-[var(--arch-surface)]'
                  : 'text-[var(--arch-text-secondary)] hover:text-[var(--arch-text)]'
              }`}
            >
              {side}
            </button>
          ))}
        </div>
      )}

      {/* HUD: Measure Readout */}
      {activeTool === 'measure' && (
        <div className="absolute top-3 left-3 flex items-center gap-2 border border-[var(--arch-border)] bg-[var(--arch-surface)] px-2.5 py-1.5 font-mono text-[11px] text-[var(--arch-text)]">
          <span>
            {measuredDistMm !== null
              ? `Measured: ${formatDim(measuredDistMm, units.dimensions)}`
              : measurePts.p1
                ? 'Click second point to complete measurement'
                : 'Click first point in drawing'}
          </span>
          {measurePts.p1 && (
            <button
              type="button"
              onClick={() => setMeasurePts({ p1: null, p2: null })}
              className="border-l border-[var(--arch-border)] pl-2 text-[var(--arch-text-secondary)] hover:text-[var(--arch-text)]"
            >
              Clear
            </button>
          )}
        </div>
      )}

      {/* HUD: Compass Rose (Top Right) */}
      {layers.compass && (
        <div className="pointer-events-none absolute top-3 right-3 flex items-center gap-2 border border-[var(--arch-border)] bg-[var(--arch-surface)] px-2.5 py-1.5">
          <svg
            viewBox="0 0 40 40"
            className="h-7 w-7"
            style={{ transform: `rotate(${-room.orientationDeg}deg)` }}
          >
            <circle cx="20" cy="20" r="17" fill="none" stroke="var(--arch-border)" strokeWidth="1" />
            <polygon points="20,4 24,20 20,17 16,20" fill="var(--arch-text)" />
            <polygon points="20,36 24,20 20,23 16,20" fill="var(--arch-text-secondary)" opacity="0.4" />
          </svg>
          <div className="font-mono text-[11px] leading-tight">
            <div className="font-medium text-[var(--arch-text)]">N</div>
            <div className="text-[var(--arch-text-secondary)]">{room.orientationDeg}°</div>
          </div>
        </div>
      )}

      {/* HUD: Scale Bar & Zoom Reset (Bottom Left) */}
      <div className="absolute bottom-3 left-3 flex items-center gap-3 border border-[var(--arch-border)] bg-[var(--arch-surface)] px-2.5 py-1.5 font-mono text-[11px] text-[var(--arch-text-secondary)]">
        <div className="flex items-center gap-1.5">
          <span className="inline-block h-1.5 w-10 border-x border-b border-[var(--arch-text)]" />
          <span>1.0 m</span>
        </div>
        <span aria-hidden="true">·</span>
        <span>{Math.round(zoom * 100)}%</span>
        <button
          type="button"
          onClick={() => {
            setZoom(1);
            setPan({ x: 0, y: 0 });
          }}
          className="ml-1 border-l border-[var(--arch-border)] pl-2 text-[var(--arch-text)] hover:underline"
        >
          Fit
        </button>
      </div>
    </div>
  );
};
