import { computeRoomMetrics } from '../geometry/roomGeometry';
import type { MaterialSpec, RoomGeometry, ThermalParams, WallSide } from '../types/archlab';

export interface WallLayerTemperature {
  label: string;
  role?: string;
  materialId?: string;
  thicknessMm: number;
  conductivityWmK: number;
  rValueM2KW: number;
  tempStartC: number;
  tempEndC: number;
}

export interface ThermalSimulationResult {
  opaqueWallUValueWm2K: number;
  opaqueWallRValueM2KW: number;
  glazingUValueWm2K: number;
  roofUValueWm2K: number;
  floorUValueWm2K: number;
  overallEnvelopeUValueWm2K: number;
  deltaTC: number;
  conductiveHeatFlowW: number; // positive = heat gain into room, negative = heat loss from room
  conductiveFloorW: number;
  ventilationHeatFlowW: number; // positive = warm outside air heats room, negative = cool ventilation removes heat
  solarHeatGainW: number;
  netThermalBalanceW: number;
  solAirTempExteriorC: number;
  indoorAirTempC: number; // estimated equilibrium indoor air temp under current gains/losses
  setpointTempC: number;
  glazingSurfaceTempInteriorC: number;
  wallSurfaceTempInteriorC: number;
  wallSurfaceTempExteriorC: number;
  meanRadiantTempC: number;
  operativeTempC: number;
  thermalMassCapacityKjK: number;
  estimatedTimeLagHours: number;
  estimatedDecrementFactor: number;
  wallLayers: WallLayerTemperature[];
  insulationPerformanceRating: 'High Performance' | 'Moderate' | 'Low Resistance';
  warnings: string[];
  assumptionNote: string;
}

const RSI_WALL = 0.13; // Interior surface thermal resistance m^2K/W (EN ISO 6946)
const RSE_WALL = 0.04; // Exterior surface thermal resistance m^2K/W
const RSI_ROOF = 0.10;
const RSE_ROOF = 0.04;
const RSI_FLOOR = 0.17;
const RSE_GROUND = 0.04;
const AIR_VOL_HEAT_CAP_J_M3K = 1.204 * 1005; // rho * cp

function getGlazingUValue(mat: MaterialSpec | undefined): number {
  if (!mat) return 1.6;
  if (mat.id.includes('triple')) return 0.85;
  if (mat.id.includes('double')) return 1.55;
  if (mat.id.includes('single')) return 5.2;
  return Math.min(5.7, Math.max(0.8, mat.thermalConductivity * 4.2));
}

export function runThermalSimulation(
  room: RoomGeometry,
  thermal: ThermalParams,
  materialsById: Record<string, MaterialSpec>,
  solarGainW = 0,
  ventilationAirflowM3S = 0,
  wallIrradianceWm2?: Partial<Record<WallSide, number>>
): ThermalSimulationResult {
  const warnings: string[] = [];

  const wallMat = materialsById[room.wallMaterialId];
  const insMat = materialsById[room.insulationMaterialId];
  const roofMat = materialsById[room.roofMaterialId];
  const floorMat = materialsById[room.floorMaterialId];

  if (!wallMat) warnings.push(`Missing wall material "${room.wallMaterialId}"; fallback properties applied.`);
  if (!roofMat) warnings.push(`Missing roof material "${room.roofMaterialId}"; fallback properties applied.`);
  if (!floorMat) warnings.push(`Missing floor material "${room.floorMaterialId}"; fallback properties applied.`);

  const roofK = Math.max(0.02, roofMat?.thermalConductivity ?? 0.14);
  const floorK = Math.max(0.02, floorMat?.thermalConductivity ?? 0.72);
  const roofThickM = Math.max(0.05, (room.roofThicknessMm ?? 220) / 1000);
  const floorThickM = Math.max(0.05, (room.floorThicknessMm ?? 200) / 1000);

  // Build ordered opaque wall layer stack (interior -> exterior)
  const effectiveLayers =
    room.wallLayers && room.wallLayers.length > 0
      ? room.wallLayers
      : [
          {
            id: 'core',
            name: wallMat?.name ?? 'Wall Core',
            materialId: room.wallMaterialId,
            thicknessMm: room.wallThicknessMm,
            role: 'core' as const,
          },
          ...(room.insulationThicknessMm > 0
            ? [
                {
                  id: 'insulation',
                  name: insMat?.name ?? 'Insulation',
                  materialId: room.insulationMaterialId,
                  thicknessMm: room.insulationThicknessMm,
                  role: 'insulation' as const,
                },
              ]
            : []),
        ];

  let rOpaqueSum = 0;
  let totalWallHeatCapJPerM2K = 0;

  const computedMaterialLayers = effectiveLayers
    .filter((l) => l.thicknessMm > 0)
    .map((l) => {
      const mat = materialsById[l.materialId];
      if (!mat) {
        warnings.push(`Layer "${l.name}" references unknown material "${l.materialId}"; using fallback λ=0.5 W/(m·K).`);
      }
      const k = Math.max(0.015, mat?.thermalConductivity ?? 0.5);
      const thickM = l.thicknessMm / 1000;
      const r = thickM / k;
      const density = mat?.density ?? 1200;
      const cp = mat?.specificHeat ?? 900;
      rOpaqueSum += r;
      totalWallHeatCapJPerM2K += thickM * density * cp;
      return {
        label: mat?.name ?? l.name,
        role: l.role,
        materialId: l.materialId,
        thicknessMm: l.thicknessMm,
        conductivityWmK: k,
        rValueM2KW: r,
      };
    });

  const opaqueWallRValueM2KW = RSI_WALL + rOpaqueSum + RSE_WALL;
  const opaqueWallUValueWm2K = 1 / opaqueWallRValueM2KW;

  const roofR = RSI_ROOF + roofThickM / roofK + RSE_ROOF;
  const roofUValueWm2K = 1 / roofR;

  const floorR = RSI_FLOOR + floorThickM / floorK + RSE_GROUND;
  const floorUValueWm2K = 1 / floorR;

  const metrics = computeRoomMetrics(room);

  // Multi-window UA sum across every window in the model
  let uaWindows = 0;
  for (const w of room.windows) {
    const areaM2 = (w.widthMm / 1000) * (w.heightMm / 1000);
    const gMat = materialsById[w.materialId];
    if (!gMat) warnings.push(`Window "${w.name}" glazing material not found; using U=1.6 W/m²K.`);
    const uWin = getGlazingUValue(gMat);
    uaWindows += areaM2 * uWin;
  }
  if (room.windows.length === 0) {
    warnings.push('No windows defined; glazing thermal transmission is zero.');
  }
  const glazingUValueWm2K = metrics.windowAreaM2 > 0 ? uaWindows / metrics.windowAreaM2 : 1.6;

  const totalEnvelopeArea =
    metrics.netOpaqueWallAreaM2 + metrics.windowAreaM2 + metrics.floorAreaM2 * 2;

  const uaOpaque = metrics.netOpaqueWallAreaM2 * opaqueWallUValueWm2K;
  const uaRoof = metrics.floorAreaM2 * roofUValueWm2K;
  const uaFloor = metrics.floorAreaM2 * floorUValueWm2K;
  const totalUA = uaOpaque + uaWindows + uaRoof + uaFloor;
  const overallEnvelopeUValueWm2K = totalEnvelopeArea > 0 ? totalUA / totalEnvelopeArea : 0;

  // Sol-air temperature contribution on exterior walls when solar gain & facade irradiance are active
  const extLayerMat =
    effectiveLayers.length > 0
      ? materialsById[effectiveLayers[effectiveLayers.length - 1].materialId]
      : wallMat;
  const extAbsorptance = extLayerMat?.solarAbsorptance ?? wallMat?.solarAbsorptance ?? 0.65;
  const irradianceValues = wallIrradianceWm2 ? Object.values(wallIrradianceWm2) : [];
  const meanWallIrrWm2 =
    irradianceValues.length > 0
      ? irradianceValues.reduce((s, v) => s + (v ?? 0), 0) / irradianceValues.length
      : 0;
  const solAirOffsetC = thermal.includeSolarGain ? extAbsorptance * meanWallIrrWm2 * RSE_WALL : 0;
  const solAirTempExteriorC = thermal.externalTempC + solAirOffsetC;

  // Positive deltaT = outside warmer than inside (heat flows IN)
  const deltaTC = thermal.externalTempC - thermal.internalTempC;
  const wallDeltaT = solAirTempExteriorC - thermal.internalTempC;
  const groundDeltaT = (thermal.groundTempC ?? 11) - thermal.internalTempC;
  const conductiveAirToAirW = uaOpaque * wallDeltaT + (uaWindows + uaRoof) * deltaTC;
  const conductiveFloorW = uaFloor * groundDeltaT;
  const conductiveHeatFlowW = conductiveAirToAirW + conductiveFloorW;

  const safeFlowM3S = Math.max(0, ventilationAirflowM3S);
  const ventConductanceWK = AIR_VOL_HEAT_CAP_J_M3K * safeFlowM3S;
  const ventilationHeatFlowW = ventConductanceWK * deltaTC;

  const appliedSolarGainW = thermal.includeSolarGain ? solarGainW : 0;
  const netThermalBalanceW = conductiveHeatFlowW + ventilationHeatFlowW + appliedSolarGainW;

  // Free-running steady-state indoor air temperature equilibrium (without mechanical HVAC)
  const totalConductanceWK = totalUA + ventConductanceWK;
  const indoorAirTempC =
    totalConductanceWK > 0.01
      ? (uaOpaque * solAirTempExteriorC +
          (uaWindows + uaRoof + ventConductanceWK) * thermal.externalTempC +
          uaFloor * (thermal.groundTempC ?? 11) +
          appliedSolarGainW) /
        totalConductanceWK
      : thermal.internalTempC;

  // Temperature profile across wall layers (from interior setpoint -> exterior sol-air)
  const tIn = thermal.internalTempC;
  const tOutWall = solAirTempExteriorC;
  const stepTemp = (r: number) => ((tOutWall - tIn) * r) / opaqueWallRValueM2KW;

  let cursorTemp = tIn;
  const tSurfIn = cursorTemp + stepTemp(RSI_WALL);
  const wallLayers: WallLayerTemperature[] = [
    {
      label: 'Interior Air Film',
      thicknessMm: 0,
      conductivityWmK: 0,
      rValueM2KW: RSI_WALL,
      tempStartC: cursorTemp,
      tempEndC: tSurfIn,
    },
  ];
  cursorTemp = tSurfIn;

  for (const l of computedMaterialLayers) {
    const nextTemp = cursorTemp + stepTemp(l.rValueM2KW);
    wallLayers.push({
      ...l,
      tempStartC: cursorTemp,
      tempEndC: nextTemp,
    });
    cursorTemp = nextTemp;
  }

  const wallSurfaceTempExteriorC = cursorTemp;
  wallLayers.push({
    label: 'Exterior Air Film',
    thicknessMm: 0,
    conductivityWmK: 0,
    rValueM2KW: RSE_WALL,
    tempStartC: cursorTemp,
    tempEndC: tOutWall,
  });

  // Interior glazing, roof & floor surface temperatures + area-weighted MRT & operative temperature
  const glazingSurfaceTempInteriorC =
    tIn + (thermal.externalTempC - tIn) * Math.min(0.9, RSI_WALL * glazingUValueWm2K);
  const roofSurfaceTempInteriorC =
    tIn + (thermal.externalTempC - tIn) * Math.min(0.9, RSI_ROOF * roofUValueWm2K);
  const floorSurfaceTempInteriorC =
    tIn + ((thermal.groundTempC ?? 11) - tIn) * Math.min(0.9, RSI_FLOOR * floorUValueWm2K);

  const areaSum = Math.max(
    1,
    metrics.netOpaqueWallAreaM2 + metrics.windowAreaM2 + metrics.floorAreaM2 * 2
  );
  const meanRadiantTempC =
    (metrics.netOpaqueWallAreaM2 * tSurfIn +
      metrics.windowAreaM2 * glazingSurfaceTempInteriorC +
      metrics.floorAreaM2 * roofSurfaceTempInteriorC +
      metrics.floorAreaM2 * floorSurfaceTempInteriorC) /
    areaSum;
  const operativeTempC = 0.5 * indoorAirTempC + 0.5 * meanRadiantTempC;

  // Thermal mass capacity & simplified 24h periodic thermal lag estimate
  const thermalMassCapacityKjK = (metrics.netOpaqueWallAreaM2 * totalWallHeatCapJPerM2K) / 1000;
  const totalWallThickM = Math.max(
    0.05,
    computedMaterialLayers.reduce((s, l) => s + l.thicknessMm / 1000, 0)
  );
  const timeConstHours = (totalWallHeatCapJPerM2K * Math.max(0.1, rOpaqueSum)) / 3600;
  const estimatedTimeLagHours = Math.min(
    14,
    Math.max(0.4, 0.85 * Math.sqrt(timeConstHours * 2.5) + totalWallThickM * 4)
  );
  const estimatedDecrementFactor = Math.max(
    0.08,
    Math.min(0.95, Math.exp(-0.22 * estimatedTimeLagHours))
  );

  const insulationPerformanceRating =
    opaqueWallUValueWm2K <= 0.35
      ? 'High Performance'
      : opaqueWallUValueWm2K <= 0.9
        ? 'Moderate'
        : 'Low Resistance';

  return {
    opaqueWallUValueWm2K,
    opaqueWallRValueM2KW,
    glazingUValueWm2K,
    roofUValueWm2K,
    floorUValueWm2K,
    overallEnvelopeUValueWm2K,
    deltaTC,
    conductiveHeatFlowW,
    conductiveFloorW,
    ventilationHeatFlowW,
    solarHeatGainW: appliedSolarGainW,
    netThermalBalanceW,
    solAirTempExteriorC,
    indoorAirTempC,
    setpointTempC: thermal.internalTempC,
    glazingSurfaceTempInteriorC,
    wallSurfaceTempInteriorC: tSurfIn,
    wallSurfaceTempExteriorC,
    meanRadiantTempC,
    operativeTempC,
    thermalMassCapacityKjK,
    estimatedTimeLagHours,
    estimatedDecrementFactor,
    wallLayers,
    insulationPerformanceRating,
    warnings,
    assumptionNote:
      'Steady-state 1D multi-layer Fourier conduction (EN ISO 6946), sol-air exterior irradiance offset, ventilation advection (ρ·cp·Q·ΔT), glazing surface temp, and EN ISO 7730 operative temperature. Excludes 2D thermal bridges and transient dynamic CFD.',
  };
}
