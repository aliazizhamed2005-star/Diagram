import React from 'react';
import { calculateSolarPosition } from '../../calculations/solar';
import { runWindSimulation } from '../../calculations/ventilation';
import { runAcousticSimulation } from '../../calculations/acoustics';
import { createInitialDemoProject } from '../../data/sampleProject';
import { MATERIAL_LIBRARY, buildMaterialMap } from '../../data/materials';
import type { DiagramEntry } from '../../types/archlab';

interface InteractiveDiagramRendererProps {
  diagram: DiagramEntry;
  params: Record<string, number>;
  observeAnimate?: boolean;
}

const DEFAULT_MATS = buildMaterialMap(MATERIAL_LIBRARY);

export const InteractiveDiagramRenderer: React.FC<InteractiveDiagramRendererProps> = ({
  diagram,
  params,
  observeAnimate = false,
}) => {
  const id = diagram.id;

  // 1. Solar Penetration & Overhang Cutoff (Section)
  if (id === 'diag_solar_penetration' || id === 'diag_louver_shading') {
    const month = params.month ?? 6;
    const lat = params.latitude ?? 47;
    const alt =
      id === 'diag_louver_shading'
        ? params.solarAltitudeDeg ?? 50
        : Math.max(8, calculateSolarPosition(lat, 8.5, month, 21, 12, 1).altitudeDeg);
    const overhang =
      id === 'diag_louver_shading'
        ? Math.round(
            (params.bladeDepthMm ?? 220) *
              Math.max(1, 320 / Math.max(80, params.spacingMm ?? 180)) *
              Math.cos(((params.louverAngleDeg ?? 20) * Math.PI) / 180)
          )
        : params.overhangDepthMm ?? 750;
    const winH = params.windowHeightMm ?? 1600;
    const tanA = Math.tan((alt * Math.PI) / 180);

    const pxPerMm = 0.065;
    const floorY = 220;
    const wallX = 310;
    const sillY = floorY - 850 * pxPerMm;
    const headY = sillY - winH * pxPerMm;
    const ohLenPx = Math.min(120, overhang * pxPerMm);
    const rayTopEnd = Math.max(70, wallX + ohLenPx - (floorY - headY) / tanA);
    const rayBotEnd = Math.max(70, wallX - (floorY - sillY) / tanA);

    const shadedDropMm = Math.min(winH, Math.round(overhang * tanA));
    const shadedPct = Math.round((shadedDropMm / winH) * 100);

    return (
      <div className="space-y-2">
        <svg viewBox="0 0 440 260" className="w-full border border-[var(--arch-border)] bg-[var(--arch-bg)]">
          <line x1="40" y1={floorY} x2="400" y2={floorY} stroke="var(--arch-text)" strokeWidth="2" />
          <rect x="65" y={headY - 22} width="250" height="16" fill="var(--arch-surface-subtle)" stroke="var(--arch-text)" strokeWidth="1.5" />
          <rect x="65" y={headY - 6} width="10" height={floorY - headY + 6} fill="var(--arch-text)" />
          <rect x={wallX - 8} y={sillY} width="10" height={floorY - sillY} fill="var(--arch-text)" />
          <line x1={wallX - 3} y1={headY} x2={wallX - 3} y2={sillY} stroke="#0284C7" strokeWidth="3" />
          <rect x={wallX} y={headY - 6} width={ohLenPx} height="7" fill="var(--arch-text)" />

          {rayBotEnd > rayTopEnd && (
            <polygon
              points={`${wallX - 3},${headY} ${rayTopEnd},${floorY} ${rayBotEnd},${floorY} ${wallX - 3},${sillY}`}
              fill="rgba(245, 158, 11, 0.28)"
            />
          )}
          <line
            x1={wallX + ohLenPx + 45}
            y1={Math.max(46, headY - 45 * tanA)}
            x2={rayTopEnd}
            y2={floorY}
            stroke="#F59E0B"
            strokeWidth="1.5"
            strokeDasharray="4 3"
          />
          <line
            x1={wallX + 45}
            y1={Math.max(46, sillY - 45 * tanA)}
            x2={rayBotEnd}
            y2={floorY}
            stroke="#F59E0B"
            strokeWidth="1.5"
          />
          <circle cx={wallX + 85} cy={Math.max(36, headY - 45 * tanA)} r="8" fill="#F59E0B">
            {observeAnimate && (
              <animate attributeName="r" values="7;9.5;7" dur="2.6s" repeatCount="indefinite" />
            )}
          </circle>

          <text x="20" y="24" className="fill-[var(--arch-text)] font-mono text-[11px]">
            Solar Altitude: {alt.toFixed(1)}° · Cutoff: {shadedPct}%
          </text>
        </svg>
        <div className="flex justify-between font-mono text-[11px] text-[var(--arch-text-secondary)]">
          <span>Floor Penetration: {Math.max(0, Math.round((rayBotEnd - rayTopEnd) / pxPerMm))} mm</span>
          <span>Window Shading: {shadedPct}%</span>
        </div>
      </div>
    );
  }

  // 2. Cross Ventilation & Stack Cooling (Powered by real runWindSimulation)
  if (id === 'diag_cross_ventilation' || id === 'diag_stack_cooling') {
    const base = createInitialDemoProject();
    const speed = params.windSpeedMs ?? 4.5;
    const angle = params.windAngleDeg ?? 15;
    const inlet = params.inletOpenPct ?? 80;
    const outlet = params.outletOpenPct ?? 80;

    if (id === 'diag_cross_ventilation') {
      base.wind.speedMs = speed;
      base.wind.directionDeg = (180 + angle) % 360;
      if (base.room.windows[0]) base.room.windows[0].openPercentage = inlet;
      if (base.room.windows[1]) base.room.windows[1].openPercentage = outlet;
    }

    const windRes = runWindSimulation(base.room, base.wind);
    const windwardCp = Math.max(...windRes.pressureZones.map((z) => z.cp));
    const leewardCp = Math.min(...windRes.pressureZones.map((z) => z.cp));

    const stackAch =
      ((params.stackHeightM ?? 3.4) *
        Math.sqrt(params.deltaTempC ?? 6) *
        (params.outletAreaM2 ?? 1.2) *
        0.78).toFixed(1);

    const estAch =
      id === 'diag_stack_cooling' ? stackAch : windRes.estimatedAch.toFixed(1);
    const deltaCp = (windwardCp - leewardCp).toFixed(2);
    const activeLines = Math.min(4, Math.max(1, windRes.streamlines.length));
    const animDur = Math.max(0.6, 3.0 / Math.max(0.5, speed));

    return (
      <div className="space-y-2">
        <svg viewBox="0 0 440 260" className="w-full border border-[var(--arch-border)] bg-[var(--arch-bg)]">
          <defs>
            <marker id="diag-wind-arr" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="5" markerHeight="5" orient="auto">
              <path d="M 0 1 L 10 5 L 0 9 z" fill="#06B6D4" />
            </marker>
          </defs>
          <rect x="115" y="55" width="210" height="150" fill="var(--arch-surface)" stroke="var(--arch-text)" strokeWidth="4" />
          <rect x="85" y="65" width="24" height="130" fill="rgba(6, 182, 212, 0.25)" stroke="#06B6D4" strokeWidth="1" strokeDasharray="3 2" />
          <rect x="331" y="65" width="24" height="130" fill="rgba(59, 130, 246, 0.16)" stroke="#3B82F6" strokeWidth="1" strokeDasharray="3 2" />

          <rect x="111" y="105" width="8" height={Math.max(6, 50 * (inlet / 100))} fill="var(--arch-surface)" stroke="#0284C7" strokeWidth="2" />
          <rect x="321" y="105" width="8" height={Math.max(6, 50 * (outlet / 100))} fill="var(--arch-surface)" stroke="#0284C7" strokeWidth="2" />

          {(inlet > 0 && (outlet > 0 || id === 'diag_stack_cooling')) &&
            [-20, 0, 20].slice(0, activeLines).map((dy, i) => (
              <path
                key={i}
                d={`M 35 ${130 + dy - Math.sin((angle * Math.PI) / 180) * 28} C 155 ${130 + dy * 0.5}, 275 ${130 - dy * 0.4}, 400 ${130 + dy}`}
                fill="none"
                stroke="#06B6D4"
                strokeWidth={1.2 + speed * 0.18}
                strokeDasharray="8 5"
                markerEnd="url(#diag-wind-arr)"
              >
                <animate
                  attributeName="stroke-dashoffset"
                  from="26"
                  to="0"
                  dur={`${animDur.toFixed(2)}s`}
                  repeatCount="indefinite"
                />
              </path>
            ))}

          <text x="115" y="34" className="fill-[var(--arch-text)] font-mono text-[11px]">
            +Cp Windward ({windwardCp.toFixed(2)}) → -Cp Leeward ({leewardCp.toFixed(2)})
          </text>
        </svg>
        <div className="flex justify-between font-mono text-[11px] text-[var(--arch-text-secondary)]">
          <span>Orifice Solver: {estAch} ACH ({windRes.estimatedAirflowM3H.toFixed(0)} m³/h)</span>
          <span>ΔCp: {deltaCp}</span>
        </div>
      </div>
    );
  }

  // 3. Thermal Envelope Gradient / Mass / Direct Gain / Bioclimatic
  if (
    id === 'diag_envelope_gradient' ||
    id === 'diag_thermal_mass' ||
    id === 'diag_direct_gain' ||
    id === 'diag_bioclimatic_balance'
  ) {
    const tOut = params.outdoorTempC ?? 0;
    const tIn = 21;
    const insMm = params.insulationMm ?? 100;
    const coreK = params.wallConductivity ?? 0.72;
    const rCore = 0.25 / coreK;
    const rIns = insMm / 1000 / 0.036;
    const totalR = 0.13 + rCore + rIns + 0.04;
    const uVal = 1 / totalR;

    const tSurfIn = tIn + ((tOut - tIn) * 0.13) / totalR;
    const tAfterCore = tSurfIn + ((tOut - tIn) * rCore) / totalR;
    const tAfterIns = tAfterCore + ((tOut - tIn) * rIns) / totalR;

    const mapY = (t: number) => 205 - ((t + 15) / 55) * 150;

    return (
      <div className="space-y-2">
        <svg viewBox="0 0 440 260" className="w-full border border-[var(--arch-border)] bg-[var(--arch-bg)]">
          <rect x="110" y="45" width="90" height="175" fill="rgba(184, 110, 88, 0.25)" stroke="var(--arch-text)" strokeWidth="1.5" />
          <rect x="200" y="45" width={Math.max(12, insMm * 0.45)} height="175" fill="rgba(217, 119, 6, 0.28)" stroke="#D97706" strokeWidth="1.5" />

          <polyline
            points={`50,${mapY(tIn)} 110,${mapY(tSurfIn)} 200,${mapY(tAfterCore)} ${200 + Math.max(12, insMm * 0.45)},${mapY(tAfterIns)} 380,${mapY(tOut)}`}
            fill="none"
            stroke="#EF4444"
            strokeWidth="2.5"
          />
          <circle cx="110" cy={mapY(tSurfIn)} r="4" fill="#EF4444" />
          <circle cx="200" cy={mapY(tAfterCore)} r="4" fill="#F97316" />
          <circle cx={200 + Math.max(12, insMm * 0.45)} cy={mapY(tAfterIns)} r="4" fill="#3B82F6" />

          <text x="48" y="32" className="fill-[var(--arch-text)] font-mono text-[11px]">
            Interior ({tIn}°C) → Core ({tAfterCore.toFixed(1)}°C) → Exterior ({tOut}°C)
          </text>
        </svg>
        <div className="flex justify-between font-mono text-[11px] text-[var(--arch-text-secondary)]">
          <span>Wall U-Value: {uVal.toFixed(2)} W/(m²·K)</span>
          <span>Interior Surface: {tSurfIn.toFixed(1)} °C</span>
        </div>
      </div>
    );
  }

  // 4. Acoustic RT60 (Powered by runAcousticSimulation)
  if (id === 'diag_acoustic_rt60') {
    const base = createInitialDemoProject();
    const vol = params.roomVolumeM3 ?? 81;
    const scale = Math.cbrt(vol / ((base.room.lengthMm / 1000) * (base.room.widthMm / 1000) * (base.room.ceilingHeightMm / 1000)));
    base.room.lengthMm = Math.round(base.room.lengthMm * scale);
    base.room.widthMm = Math.round(base.room.widthMm * scale);
    const cAlpha = params.ceilingAlpha ?? 0.12;
    const wAlpha = params.wallAlpha ?? 0.05;
    base.room.ceilingMaterialId = cAlpha >= 0.45 ? 'mat_acoustic_mineral' : cAlpha >= 0.15 ? 'mat_wood_fiber_panel' : 'mat_concrete_reinforced';
    base.room.wallMaterialId = wAlpha >= 0.3 ? 'mat_acoustic_fabric_baffle' : wAlpha >= 0.12 ? 'mat_timber_clt' : 'mat_brick_clay';
    const acRes = runAcousticSimulation(base.room, base.acoustics, DEFAULT_MATS);

    return (
      <div className="space-y-2">
        <svg viewBox="0 0 440 260" className="w-full border border-[var(--arch-border)] bg-[var(--arch-bg)]">
          <rect x="65" y="45" width="310" height="170" fill="var(--arch-surface)" stroke="var(--arch-text)" strokeWidth="2.5" />
          <rect x="67" y="47" width="306" height={6 + cAlpha * 14} fill="rgba(139, 92, 246, 0.35)" />
          <polyline points="125,155 220,55 315,155" fill="none" stroke="#8B5CF6" strokeWidth="1.8" strokeDasharray="5 3" />
          <polyline points="125,155 67,115 315,155" fill="none" stroke="#8B5CF6" strokeWidth="1.4" strokeDasharray="4 4" />
          <line x1="125" y1="155" x2="315" y2="155" stroke="#8B5CF6" strokeWidth="2.2" />
          <circle cx="125" cy="155" r="7" fill="#8B5CF6" />
          <circle cx="315" cy="155" r="7" fill="var(--arch-surface)" stroke="#8B5CF6" strokeWidth="2.5" />
          <text x="72" y="32" className="fill-[var(--arch-text)] font-mono text-[11px]">
            Sabine RT60: {acRes.rt60SabineSec.toFixed(2)} s · Eyring: {acRes.rt60EyringSec.toFixed(2)} s
          </text>
        </svg>
        <div className="flex justify-between font-mono text-[11px] text-[var(--arch-text-secondary)]">
          <span>Equivalent Absorption: {acRes.equivalentAbsorptionAreaM2.toFixed(1)} m² Sabins</span>
          <span>Clarity: {acRes.speechClarityRating}</span>
        </div>
      </div>
    );
  }

  // 5. Rainwater Harvesting
  if (id === 'diag_rainwater_harvest') {
    const area = params.roofAreaM2 ?? 65;
    const rain = params.rainfallMm ?? 45;
    const c = params.runoffCoeff ?? 0.85;
    const cistern = params.cisternLiters ?? 2500;
    const runoffL = Math.round(area * rain * c);
    const fillPct = Math.min(100, Math.round((runoffL / cistern) * 100));
    return (
      <div className="space-y-2">
        <svg viewBox="0 0 440 260" className="w-full border border-[var(--arch-border)] bg-[var(--arch-bg)]">
          <polygon points="80,85 260,55 260,95 80,95" fill="var(--arch-surface-subtle)" stroke="var(--arch-text)" strokeWidth="2" />
          <rect x="85" y="95" width="170" height="120" fill="var(--arch-surface)" stroke="var(--arch-text)" strokeWidth="2" />
          <rect x="290" y="120" width="75" height="95" fill="var(--arch-surface)" stroke="var(--arch-text)" strokeWidth="2" />
          <rect x="292" y={215 - fillPct * 0.9} width="71" height={fillPct * 0.9} fill="rgba(2, 132, 199, 0.45)" />
          <polyline points="260,92 276,92 276,125 290,125" fill="none" stroke="#0284C7" strokeWidth="2.5" />
          <text x="80" y="34" className="fill-[var(--arch-text)] font-mono text-[11px]">
            Runoff: {runoffL} L · Cistern Fill: {fillPct}%
          </text>
        </svg>
        <div className="flex justify-between font-mono text-[11px] text-[var(--arch-text-secondary)]">
          <span>Total Storm Runoff: {runoffL} L</span>
          <span>Overflow: {Math.max(0, runoffL - cistern)} L</span>
        </div>
      </div>
    );
  }

  // 6. Solar & Wind Orientation Polar Matrix
  if (id === 'diag_orientation_compass') {
    const rot = params.orientationDeg ?? 0;
    const windDir = params.windDirDeg ?? 210;
    return (
      <div className="space-y-2">
        <svg viewBox="0 0 440 260" className="w-full border border-[var(--arch-border)] bg-[var(--arch-bg)]">
          <circle cx="220" cy="130" r="85" fill="none" stroke="var(--arch-border)" strokeWidth="1.5" />
          <g transform={`translate(220, 130) rotate(${rot})`}>
            <rect x="-34" y="-22" width="68" height="44" fill="var(--arch-surface)" stroke="var(--arch-text)" strokeWidth="2" />
            <line x1="-22" y1="22" x2="22" y2="22" stroke="#F59E0B" strokeWidth="4" />
          </g>
          <g transform={`translate(220, 130) rotate(${windDir})`}>
            <line x1="0" y1="-102" x2="0" y2="-62" stroke="#06B6D4" strokeWidth="3" />
            <polygon points="0,-56 -5,-66 5,-66" fill="#06B6D4" />
          </g>
          <text x="220" y="26" textAnchor="middle" className="fill-[var(--arch-text-secondary)] font-mono text-[10px]">N (0°)</text>
          <text x="220" y="242" textAnchor="middle" className="fill-[var(--arch-text-secondary)] font-mono text-[10px]">S (180°)</text>
        </svg>
        <div className="flex justify-between font-mono text-[11px] text-[var(--arch-text-secondary)]">
          <span>Primary Glazing Azimuth: {(180 + rot) % 360}°</span>
          <span>Wind Incidence: {windDir}°</span>
        </div>
      </div>
    );
  }

  // 7. Daylight Penetration Depth
  const headMm = params.headHeightMm ?? 2450;
  const depthMm = params.roomDepthMm ?? 6000;
  const ceilRefl = (params.ceilingReflectancePct ?? 78) / 100;
  const usefulDepthMm = Math.min(depthMm, Math.round(headMm * (1.8 + ceilRefl * 0.9)));
  const pxScale = 290 / depthMm;

  return (
    <div className="space-y-2">
      <svg viewBox="0 0 440 260" className="w-full border border-[var(--arch-border)] bg-[var(--arch-bg)]">
        <rect x="75" y="60" width="290" height="145" fill="var(--arch-surface)" stroke="var(--arch-text)" strokeWidth="2" />
        <polygon
          points={`75,${205 - headMm * 0.042} ${75 + usefulDepthMm * pxScale},205 75,205`}
          fill="rgba(234, 179, 8, 0.34)"
        />
        <line x1="75" y1={205 - headMm * 0.042} x2="75" y2="170" stroke="#0284C7" strokeWidth="4" />
        <text x="75" y="36" className="fill-[var(--arch-text)] font-mono text-[11px]">
          Daylight Zone: {(usefulDepthMm / 1000).toFixed(2)} m ({Math.round((usefulDepthMm / depthMm) * 100)}% depth)
        </text>
      </svg>
      <div className="flex justify-between font-mono text-[11px] text-[var(--arch-text-secondary)]">
        <span>Effective Sidelit Depth: {(usefulDepthMm / 1000).toFixed(2)} m</span>
        <span>Ceiling Reflectance: {Math.round(ceilRefl * 100)}%</span>
      </div>
    </div>
  );
};
