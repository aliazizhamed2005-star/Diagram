import {
  getOpeningSpanMm,
  getWallLengthMm,
  getWallOutwardAzimuthDeg,
} from '../geometry/roomGeometry';
import type { RoomGeometry, ThermalParams, WallSide, WindParams } from '../types/archlab';

export interface OpeningAirflow {
  id: string;
  name: string;
  kind: 'window' | 'door';
  wall: WallSide;
  openAreaM2: number;
  centroidHeightM: number;
  windIncidenceDeg: number;
  pressureCoeffCp: number;
  externalPressurePa: number;
  stackPressurePa: number;
  flowDirection: 'inlet' | 'outlet' | 'neutral';
  flowRateM3S: number; // magnitude in m³/s
  cxMm: number;
  cyMm: number;
}

export interface AirflowStreamline {
  points: Array<{ x: number; y: number }>;
  velocityMs: number;
  flowRateM3S: number;
  type: 'cross' | 'stack' | 'single_sided' | 'eddy';
}

export interface WindSimulationResult {
  effectiveWindSpeedMs: number;
  windDirectionDeg: number;
  ventilationMode: 'cross_ventilation' | 'stack_ventilation' | 'single_sided' | 'sealed';
  inletAreaM2: number;
  outletAreaM2: number;
  effectiveAreaM2: number;
  inletCount: number;
  outletCount: number;
  airDensityKgM3: number;
  dischargeCoeffCd: number;
  internalPressurePa: number;
  internalCp: number;
  stackPressurePa: number;
  pressureDifferencePa: number;
  partitionConstrictionFactor: number;
  estimatedAirflowM3S: number;
  estimatedAirflowM3H: number;
  estimatedAch: number; // Air changes per hour
  openingFlows: OpeningAirflow[];
  streamlines: AirflowStreamline[];
  pressureZones: Array<{
    wall: WallSide;
    cp: number;
    zone: 'positive' | 'negative' | 'neutral';
  }>;
  warnings: string[];
  assumptionNote: string;
}

const DEFAULT_AIR_DENSITY = 1.204; // kg/m^3 at 20°C
const DEFAULT_DISCHARGE_COEFF = 0.62; // standard sharp-edged window orifice Cd
const GRAVITY = 9.81;

/**
 * Simplified wind pressure coefficient Cp on a vertical facade as a function of
 * wind incidence angle theta (0° = perpendicular windward, 180° = leeward).
 */
export function computeFacadeCp(incidenceDeg: number): number {
  const rad = (incidenceDeg * Math.PI) / 180;
  const c = Math.cos(rad);
  if (c >= 0) {
    return 0.7 * Math.pow(c, 1.3) - 0.1 * (1 - c);
  }
  return -0.35 - 0.15 * (1 + c);
}

/**
 * Evaluates interior partition flow constriction factor (0..1) and emits
 * warnings if interior partitions nearly isolate inlets from outlets.
 */
function computePartitionConstriction(
  room: RoomGeometry,
  warnings: string[]
): number {
  const partitions = room.partitions || [];
  if (partitions.length === 0) return 1.0;

  const L = Math.max(500, room.lengthMm);
  const W = Math.max(500, room.widthMm);
  const H = Math.max(1000, room.ceilingHeightMm);

  let worstFactor = 1.0;
  for (const p of partitions) {
    const pLen = Math.hypot(p.x2Mm - p.x1Mm, p.y2Mm - p.y1Mm);
    const pH = Math.max(0, Math.min(H, p.heightMm));
    const roomCrossSectionM2 = (Math.min(L, W) / 1000) * (H / 1000);
    const partitionAreaM2 = (pLen / 1000) * (pH / 1000);
    const blockageRatio = Math.min(0.99, partitionAreaM2 / Math.max(0.5, roomCrossSectionM2));

    // Remaining bypass clearance around + above partition
    const bypassRatio = Math.max(0.01, 1 - blockageRatio);
    const factor = Math.max(0.08, Math.min(1, Math.sqrt(bypassRatio / (0.35 + bypassRatio))));
    if (factor < worstFactor) worstFactor = factor;

    if (blockageRatio > 0.9) {
      warnings.push(
        `Partition "${p.name}" blocks ${Math.round(blockageRatio * 100)}% of cross-section; internal airflow is heavily constricted.`
      );
    }
  }
  return worstFactor;
}

/**
 * Runs an explicitly simplified steady-state natural ventilation network solver
 * coupling wind facade Cp, local horizontal edge Cp variation, vertical thermal
 * stack buoyancy (EN 15242 / ASHRAE Ch. 16), mass-conserving internal pressure P_i,
 * and interior partition hydraulic constriction.
 */
export function runWindSimulation(
  room: RoomGeometry,
  wind: WindParams,
  thermal?: Pick<ThermalParams, 'internalTempC' | 'externalTempC'>
): WindSimulationResult {
  const warnings: string[] = [];

  const safeL = Number.isFinite(room.lengthMm) && room.lengthMm > 500 ? room.lengthMm : 6000;
  const safeW = Number.isFinite(room.widthMm) && room.widthMm > 500 ? room.widthMm : 4500;
  const safeH = Number.isFinite(room.ceilingHeightMm) && room.ceilingHeightMm > 1000 ? room.ceilingHeightMm : 3000;
  if (safeL !== room.lengthMm || safeW !== room.widthMm || safeH !== room.ceilingHeightMm) {
    warnings.push('Invalid room dimensions detected and clamped for ventilation stability.');
  }

  const terrainFactor =
    wind.terrainRoughness === 'open' ? 1.0 : wind.terrainRoughness === 'suburban' ? 0.76 : 0.56;
  const effectiveWindSpeedMs = Math.max(0, Number.isFinite(wind.speedMs) ? wind.speedMs : 0) * terrainFactor;
  const rho = Math.max(0.9, Math.min(1.5, wind.airDensityKgM3 ?? DEFAULT_AIR_DENSITY));
  const cd = Math.max(0.25, Math.min(0.95, wind.dischargeCoeffCd ?? DEFAULT_DISCHARGE_COEFF));
  const cpMode = wind.cpMode ?? 'auto';
  const customWindwardCp = wind.windwardCp ?? 0.7;
  const customLeewardCp = wind.leewardCp ?? -0.35;

  const sides: WallSide[] = ['north', 'east', 'south', 'west'];
  const rawSideIncidences = sides.map((wall) => {
    const wallAz = getWallOutwardAzimuthDeg(wall, room.orientationDeg);
    const diff = Math.abs((((wind.directionDeg - wallAz) % 360) + 540) % 360 - 180);
    return { wall, diff };
  });

  const pressureZones = rawSideIncidences.map(({ wall, diff }) => {
    let cp = computeFacadeCp(diff);
    if (cpMode === 'custom') {
      const t = (Math.cos((diff * Math.PI) / 180) + 1) / 2;
      cp = customLeewardCp + t * (customWindwardCp - customLeewardCp);
    }
    const zone: 'positive' | 'negative' | 'neutral' =
      cp > 0.12 ? 'positive' : cp < -0.12 ? 'negative' : 'neutral';
    return { wall, cp, zone };
  });

  const cpByWall = Object.fromEntries(pressureZones.map((z) => [z.wall, z.cp])) as Record<
    WallSide,
    number
  >;

  const dynamicPressurePa = 0.5 * rho * effectiveWindSpeedMs * effectiveWindSpeedMs;
  const tInK = 273.15 + (thermal?.internalTempC ?? 20);
  const tOutK = 273.15 + (thermal?.externalTempC ?? 20);
  const deltaTK = tInK - tOutK; // positive = warmer inside (warm air rises out of upper openings)
  const tAvgK = Math.max(220, (tInK + tOutK) / 2);
  const zRefM = (safeH / 1000) * 0.5;

  const buildOpeningEntry = (
    item: {
      id: string;
      name: string;
      wall: WallSide;
      offsetMm: number;
      widthMm: number;
      heightMm: number;
      sillHeightMm: number;
      openPercentage: number;
    },
    kind: 'window' | 'door'
  ) => {
    const openAreaM2 =
      (Math.max(0, item.widthMm) / 1000) *
      (Math.max(0, item.heightMm) / 1000) *
      (Math.max(0, Math.min(100, item.openPercentage)) / 100);
    const span = getOpeningSpanMm(room, item);
    const wallLen = getWallLengthMm(room, item.wall);
    const alongCenterMm = (span.startMm + span.endMm) / 2;
    // 0 at wall center, 1 near wall corners — bluff-body pressure drops toward windward corners / deepens suction on leeward corners
    const cornerNorm = Math.min(1, Math.abs(alongCenterMm / Math.max(1, wallLen) - 0.5) * 2);
    const baseCp = cpByWall[item.wall];
    const localCp =
      cpMode === 'custom'
        ? baseCp
        : baseCp >= 0
          ? baseCp * (1.03 - 0.14 * cornerNorm)
          : baseCp * (0.96 + 0.1 * cornerNorm);

    const centroidHeightM = Math.max(
      0.1,
      Math.min(safeH / 1000 - 0.05, (item.sillHeightMm + item.heightMm * 0.5) / 1000)
    );
    const windPressurePa = localCp * dynamicPressurePa;
    const stackPressurePa = -rho * GRAVITY * (deltaTK / tAvgK) * (centroidHeightM - zRefM);
    const wallAz = getWallOutwardAzimuthDeg(item.wall, room.orientationDeg);
    const windIncidenceDeg = Math.abs((((wind.directionDeg - wallAz) % 360) + 540) % 360 - 180);

    return {
      id: item.id,
      name: item.name,
      kind,
      wall: item.wall,
      openAreaM2,
      centroidHeightM,
      windIncidenceDeg,
      pressureCoeffCp: localCp,
      externalPressurePa: windPressurePa + stackPressurePa,
      stackPressurePa,
      cxMm: span.cx,
      cyMm: span.cy,
      openHeightM: item.heightMm / 1000,
    };
  };

  const rawOpenings = [
    ...room.windows.map((w) => buildOpeningEntry(w, 'window')),
    ...room.doors.map((d) => buildOpeningEntry({ ...d, sillHeightMm: 0 }, 'door')),
  ];

  const activeOpenings = rawOpenings.filter((o) => o.openAreaM2 > 0.005);
  const partitionConstrictionFactor = computePartitionConstriction(room, warnings);

  if (activeOpenings.length === 0) {
    warnings.push('All windows and doors are closed; natural ventilation airflow is zero.');
    return {
      effectiveWindSpeedMs,
      windDirectionDeg: wind.directionDeg,
      ventilationMode: 'sealed',
      inletAreaM2: 0,
      outletAreaM2: 0,
      effectiveAreaM2: 0,
      inletCount: 0,
      outletCount: 0,
      airDensityKgM3: rho,
      dischargeCoeffCd: cd,
      internalPressurePa: 0,
      internalCp: 0,
      stackPressurePa: 0,
      pressureDifferencePa: 0,
      partitionConstrictionFactor,
      estimatedAirflowM3S: 0,
      estimatedAirflowM3H: 0,
      estimatedAch: 0,
      openingFlows: rawOpenings.map(({ openHeightM: _h, ...o }) => ({
        ...o,
        flowDirection: 'neutral',
        flowRateM3S: 0,
      })),
      streamlines: [],
      pressureZones,
      warnings,
      assumptionNote:
        'Simplified steady-state mass-conserving Bernoulli orifice network + thermal stack buoyancy (not full Navier-Stokes CFD).',
    };
  }

  const maxP = Math.max(...activeOpenings.map((o) => o.externalPressurePa));
  const minP = Math.min(...activeOpenings.map((o) => o.externalPressurePa));
  const maxZ = Math.max(...activeOpenings.map((o) => o.centroidHeightM));
  const minZ = Math.min(...activeOpenings.map((o) => o.centroidHeightM));
  const stackPressurePa = Math.abs(
    rho * GRAVITY * (deltaTK / tAvgK) * Math.max(0, maxZ - minZ)
  );
  const netEnvelopeSpreadPa = Math.max(0, maxP - minP);

  let ventilationMode: WindSimulationResult['ventilationMode'] = 'single_sided';
  let internalPressurePa = (maxP + minP) / 2;
  let estimatedAirflowM3S = 0;
  let pressureDifferencePa = netEnvelopeSpreadPa;
  let inletAreaM2 = 0;
  let outletAreaM2 = 0;
  let effectiveAreaM2 = 0;
  let openingFlows: OpeningAirflow[] = [];

  const hasMultiPath = activeOpenings.length >= 2 && netEnvelopeSpreadPa > 0.015;
  const distinctWalls = new Set(activeOpenings.map((o) => o.wall));

  if (hasMultiPath) {
    // Solve internal pressure P_i by bisection so sum of signed flows == 0
    let lo = minP;
    let hi = maxP;
    const netFlowAt = (pInt: number) => {
      let sum = 0;
      for (const o of activeOpenings) {
        const dp = o.externalPressurePa - pInt;
        if (Math.abs(dp) < 1e-9) continue;
        const q = Math.sign(dp) * cd * o.openAreaM2 * Math.sqrt((2 * Math.abs(dp)) / rho);
        sum += q;
      }
      return sum;
    };

    for (let iter = 0; iter < 48; iter++) {
      const mid = (lo + hi) / 2;
      if (netFlowAt(mid) > 0) lo = mid;
      else hi = mid;
    }
    internalPressurePa = (lo + hi) / 2;

    if (effectiveWindSpeedMs <= 0.15 && stackPressurePa > 0.02) {
      ventilationMode = 'stack_ventilation';
    } else if (distinctWalls.size >= 2 || stackPressurePa > 0.05) {
      ventilationMode = 'cross_ventilation';
    } else {
      ventilationMode = 'single_sided';
    }

    let rawInflowM3S = 0;
    openingFlows = rawOpenings.map(({ openHeightM: _h, ...o }) => {
      if (o.openAreaM2 <= 0.005) {
        return { ...o, flowDirection: 'neutral', flowRateM3S: 0 };
      }
      const dp = o.externalPressurePa - internalPressurePa;
      const qMag =
        cd * o.openAreaM2 * Math.sqrt((2 * Math.abs(dp)) / rho) * partitionConstrictionFactor;
      if (dp > 1e-4) {
        inletAreaM2 += o.openAreaM2;
        rawInflowM3S += qMag;
        return { ...o, flowDirection: 'inlet', flowRateM3S: qMag };
      }
      if (dp < -1e-4) {
        outletAreaM2 += o.openAreaM2;
        return { ...o, flowDirection: 'outlet', flowRateM3S: qMag };
      }
      return { ...o, flowDirection: 'neutral', flowRateM3S: 0 };
    });

    estimatedAirflowM3S = rawInflowM3S;
    effectiveAreaM2 =
      inletAreaM2 > 0 && outletAreaM2 > 0
        ? (1 / Math.sqrt(1 / (inletAreaM2 * inletAreaM2) + 1 / (outletAreaM2 * outletAreaM2))) *
          partitionConstrictionFactor
        : 0;
  } else {
    // Single-opening or zero cross-pressure differential: Warren & Parkins wind + single-sided buoyancy
    ventilationMode = 'single_sided';
    if (activeOpenings.length === 1) {
      warnings.push(
        'Only one opening is active; modeling single-sided wind + thermal buoyancy exchange (lower efficiency than cross ventilation).'
      );
    } else if (netEnvelopeSpreadPa <= 0.015) {
      warnings.push(
        'Near-zero pressure differential across openings (calm wind and/or equal facade Cp); only single-sided turbulent/thermal mixing occurs.'
      );
    }
    const totalArea = activeOpenings.reduce((s, o) => s + o.openAreaM2, 0);
    inletAreaM2 = totalArea * 0.5;
    outletAreaM2 = totalArea * 0.5;
    effectiveAreaM2 = totalArea * 0.35;
    pressureDifferencePa = Math.max(dynamicPressurePa * 0.12, stackPressurePa);

    const qWindSS = 0.025 * totalArea * effectiveWindSpeedMs;
    const meanOpenHeightM =
      activeOpenings.reduce((s, o) => s + o.openHeightM * o.openAreaM2, 0) /
      Math.max(0.01, totalArea);
    const qStackSS =
      (cd / 3) *
      totalArea *
      Math.sqrt(GRAVITY * Math.max(0.1, meanOpenHeightM) * (Math.abs(deltaTK) / tAvgK));

    estimatedAirflowM3S = Math.hypot(qWindSS, qStackSS);
    internalPressurePa = activeOpenings[0].externalPressurePa;

    openingFlows = rawOpenings.map(({ openHeightM: _h, ...o }) => {
      if (o.openAreaM2 <= 0.005) {
        return { ...o, flowDirection: 'neutral', flowRateM3S: 0 };
      }
      return {
        ...o,
        flowDirection: 'inlet',
        flowRateM3S: estimatedAirflowM3S * (o.openAreaM2 / totalArea),
      };
    });
  }

  const volumeM3 = (safeL / 1000) * (safeW / 1000) * (safeH / 1000);
  const estimatedAirflowM3H = estimatedAirflowM3S * 3600;
  const estimatedAch = volumeM3 > 0 ? estimatedAirflowM3H / volumeM3 : 0;
  const internalCp = dynamicPressurePa > 0.01 ? internalPressurePa / dynamicPressurePa : 0;

  const inletList = openingFlows.filter((o) => o.flowDirection === 'inlet');
  const outletList = openingFlows.filter((o) => o.flowDirection === 'outlet');
  const streamlines: AirflowStreamline[] = [];

  if (inletList.length > 0 && outletList.length > 0 && hasMultiPath) {
    const lineCount = estimatedAirflowM3S > 1.8 ? 4 : estimatedAirflowM3S > 0.7 ? 3 : 2;
    const offsets =
      lineCount === 4
        ? [-0.15, -0.05, 0.05, 0.15]
        : lineCount === 3
          ? [-0.12, 0, 0.12]
          : [-0.07, 0.07];

    for (const inlet of inletList) {
      for (const outlet of outletList) {
        const midX = (inlet.cxMm + outlet.cxMm) / 2;
        const midY = (inlet.cyMm + outlet.cyMm) / 2;
        const orificeVel = Math.min(
          Math.max(effectiveWindSpeedMs * 1.4, 2.5),
          inlet.flowRateM3S / Math.max(0.08, inlet.openAreaM2)
        );
        for (const offset of offsets) {
          const bendX = midX + offset * safeL * 0.55;
          const bendY = midY - offset * safeW * 0.55;
          streamlines.push({
            type: ventilationMode === 'stack_ventilation' ? 'stack' : 'cross',
            velocityMs: orificeVel,
            flowRateM3S: inlet.flowRateM3S / offsets.length,
            points: [
              { x: inlet.cxMm, y: inlet.cyMm },
              {
                x: Math.max(220, Math.min(safeL - 220, (inlet.cxMm + bendX) / 2)),
                y: Math.max(220, Math.min(safeW - 220, (inlet.cyMm + bendY) / 2)),
              },
              {
                x: Math.max(220, Math.min(safeL - 220, (outlet.cxMm + bendX) / 2)),
                y: Math.max(220, Math.min(safeW - 220, (outlet.cyMm + bendY) / 2)),
              },
              { x: outlet.cxMm, y: outlet.cyMm },
            ],
          });
        }
      }
    }
  } else {
    for (const op of inletList) {
      const cx = safeL / 2;
      const cy = safeW / 2;
      const dx = (cx - op.cxMm) * 0.45;
      const dy = (cy - op.cyMm) * 0.45;
      streamlines.push({
        type: 'single_sided',
        velocityMs: Math.max(0.15, effectiveWindSpeedMs * 0.18),
        flowRateM3S: op.flowRateM3S,
        points: [
          { x: op.cxMm, y: op.cyMm },
          { x: op.cxMm + dx - dy * 0.35, y: op.cyMm + dy + dx * 0.35 },
          { x: op.cxMm + dx + dy * 0.35, y: op.cyMm + dy - dx * 0.35 },
          { x: op.cxMm, y: op.cyMm },
        ],
      });
    }
  }

  return {
    effectiveWindSpeedMs,
    windDirectionDeg: wind.directionDeg,
    ventilationMode,
    inletAreaM2,
    outletAreaM2,
    effectiveAreaM2,
    inletCount: inletList.length,
    outletCount: outletList.length,
    airDensityKgM3: rho,
    dischargeCoeffCd: cd,
    internalPressurePa,
    internalCp,
    stackPressurePa,
    pressureDifferencePa,
    partitionConstrictionFactor,
    estimatedAirflowM3S,
    estimatedAirflowM3H,
    estimatedAch,
    openingFlows,
    streamlines,
    pressureZones,
    warnings,
    assumptionNote:
      'Simplified steady-state mass-conserving Bernoulli orifice network (solved Cpi) + thermal stack buoyancy + Warren-Parkins single-sided model. Not a full transient CFD solver.',
  };
}
