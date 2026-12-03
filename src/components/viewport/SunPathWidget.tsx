import React, { useRef } from 'react';
import { calculateSolarPosition } from '../../calculations/solar';
import type { SolarParams } from '../../types/archlab';

interface SunPathWidgetProps {
  solar: SolarParams;
  buildingOrientationDeg: number;
  onChangeHour: (hour: number) => void;
}

/**
 * Interactive polar stereographic sun-path diagram.
 * Users can drag or click the solar hemisphere to set time-of-day directly.
 */
export const SunPathWidget: React.FC<SunPathWidgetProps> = ({
  solar,
  buildingOrientationDeg,
  onChangeHour,
}) => {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const cx = 110;
  const cy = 110;
  const maxR = 86;

  const projectPolar = (altDeg: number, azDeg: number) => {
    const r = maxR * (1 - Math.max(0, altDeg) / 90);
    const rad = ((azDeg - 90) * Math.PI) / 180;
    return {
      x: cx + r * Math.cos(rad),
      y: cy + r * Math.sin(rad),
    };
  };

  const buildSeasonArc = (month: number, day: number) => {
    const pts: string[] = [];
    for (let h = 4; h <= 21; h += 0.5) {
      const p = calculateSolarPosition(solar.latitude, solar.longitude, month, day, h);
      if (p.altitudeDeg > 0) {
        const pt = projectPolar(p.altitudeDeg, p.azimuthDeg);
        pts.push(`${pts.length === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`);
      }
    }
    return pts.join(' ');
  };

  const summerPath = buildSeasonArc(6, 21);
  const equinoxPath = buildSeasonArc(3, 21);
  const winterPath = buildSeasonArc(12, 21);
  const activeDayPath = buildSeasonArc(solar.month, solar.day);

  const curPos = calculateSolarPosition(
    solar.latitude,
    solar.longitude,
    solar.month,
    solar.day,
    solar.hourDecimal
  );
  const sunPt = projectPolar(Math.max(0, curPos.altitudeDeg), curPos.azimuthDeg);

  // Find closest hour along current day's solar curve when user clicks/drags on diagram
  const handlePointer = (e: React.PointerEvent<SVGSVGElement>) => {
    if (e.buttons !== 1 && e.type !== 'pointerdown') return;
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * 220;
    const py = ((e.clientY - rect.top) / rect.height) * 220;

    let bestHour = solar.hourDecimal;
    let bestDist = Infinity;
    for (let h = 5; h <= 20; h += 0.25) {
      const p = calculateSolarPosition(solar.latitude, solar.longitude, solar.month, solar.day, h);
      if (p.altitudeDeg <= 0) continue;
      const pt = projectPolar(p.altitudeDeg, p.azimuthDeg);
      const d = Math.hypot(px - pt.x, py - pt.y);
      if (d < bestDist) {
        bestDist = d;
        bestHour = h;
      }
    }
    onChangeHour(bestHour);
  };

  return (
    <div className="border border-[var(--arch-border)] bg-[var(--arch-bg)] p-2.5">
      <div className="mb-1.5 flex items-center justify-between">
        <span className="text-[11px] font-medium text-[var(--arch-text)]">
          Interactive Sun-Path Diagram
        </span>
        <span className="font-mono text-[10px] text-[var(--arch-text-secondary)]">
          Drag sun
        </span>
      </div>
      <svg
        ref={svgRef}
        viewBox="0 0 220 220"
        className="mx-auto block w-full max-w-[205px] cursor-crosshair select-none touch-none"
        onPointerDown={handlePointer}
        onPointerMove={handlePointer}
        role="img"
        aria-label="Interactive polar sun-path diagram"
      >
        {/* Horizon & altitude rings */}
        <circle cx={cx} cy={cy} r={maxR} fill="none" stroke="var(--arch-border)" strokeWidth="1" />
        <circle cx={cx} cy={cy} r={maxR * (2 / 3)} fill="none" stroke="var(--arch-grid)" strokeWidth="1" strokeDasharray="2 2" />
        <circle cx={cx} cy={cy} r={maxR * (1 / 3)} fill="none" stroke="var(--arch-grid)" strokeWidth="1" strokeDasharray="2 2" />
        <line x1={cx - maxR - 6} y1={cy} x2={cx + maxR + 6} y2={cy} stroke="var(--arch-grid)" strokeWidth="1" />
        <line x1={cx} y1={cy - maxR - 6} x2={cx} y2={cy + maxR + 6} stroke="var(--arch-grid)" strokeWidth="1" />

        {/* Building orientation footprint in center */}
        <g transform={`translate(${cx}, ${cy}) rotate(${buildingOrientationDeg})`}>
          <rect
            x={-11}
            y={-8}
            width={22}
            height={16}
            fill="var(--arch-surface)"
            stroke="var(--arch-text)"
            strokeWidth="1.2"
          />
          <line x1={-6} y1={8} x2={6} y2={8} stroke="#F59E0B" strokeWidth="2.5" />
        </g>

        {/* Solstice & Equinox arcs */}
        {summerPath && <path d={summerPath} fill="none" stroke="var(--arch-text-secondary)" strokeWidth="0.9" strokeDasharray="3 2" opacity={0.55} />}
        {equinoxPath && <path d={equinoxPath} fill="none" stroke="var(--arch-text-secondary)" strokeWidth="0.9" strokeDasharray="2 2" opacity={0.45} />}
        {winterPath && <path d={winterPath} fill="none" stroke="var(--arch-text-secondary)" strokeWidth="0.9" strokeDasharray="3 2" opacity={0.55} />}

        {/* Active date arc */}
        {activeDayPath && (
          <path d={activeDayPath} fill="none" stroke="#F59E0B" strokeWidth="1.8" />
        )}

        {/* Ray from sun to building */}
        {curPos.isDaylight && (
          <line
            x1={sunPt.x}
            y1={sunPt.y}
            x2={cx}
            y2={cy}
            stroke="#F59E0B"
            strokeWidth="1.2"
            strokeDasharray="3 2"
          />
        )}

        {/* Sun handle */}
        <circle
          cx={sunPt.x}
          cy={sunPt.y}
          r={6}
          fill={curPos.isDaylight ? '#F59E0B' : '#777C82'}
          stroke="var(--arch-surface)"
          strokeWidth="1.5"
        />

        {/* Cardinal labels */}
        <text x={cx} y={14} textAnchor="middle" className="fill-[var(--arch-text-secondary)] font-mono text-[9px]">N</text>
        <text x={cx} y={214} textAnchor="middle" className="fill-[var(--arch-text-secondary)] font-mono text-[9px]">S</text>
        <text x={208} y={cy + 3} textAnchor="middle" className="fill-[var(--arch-text-secondary)] font-mono text-[9px]">E</text>
        <text x={12} y={cy + 3} textAnchor="middle" className="fill-[var(--arch-text-secondary)] font-mono text-[9px]">W</text>
      </svg>
      <div className="mt-1.5 flex items-center justify-between font-mono text-[10px] text-[var(--arch-text-secondary)] tabular-nums">
        <span>Alt: {curPos.altitudeDeg.toFixed(1)}°</span>
        <span>Az: {curPos.azimuthDeg.toFixed(1)}°</span>
      </div>
    </div>
  );
};
