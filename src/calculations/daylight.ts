import { getOpeningSpanMm, segmentIntersectsSegment2D } from '../geometry/roomGeometry';
import type { DaylightParams, MaterialSpec, RoomGeometry } from '../types/archlab';
import type { SolarPosition } from './solar';

export interface DaylightGridCell {
  ix: number;
  iy: number;
  xMm: number;
  yMm: number;
  lux: number;
  daylightFactorPct: number;
  glareRisk: boolean;
}

export interface DaylightSimulationResult {
  cols: number;
  rows: number;
  cells: DaylightGridCell[];
  minLux: number;
  meanLux: number;
  maxLux: number;
  meanDaylightFactorPct: number;
  uniformityRatio: number; // min / mean
  glareZonePct: number;
  exteriorIlluminanceLux: number;
  obstructionAttenuationPct: number;
  warnings: string[];
  assumptionNote: string;
}

export function runDaylightSimulation(
  room: RoomGeometry,
  daylight: DaylightParams,
  solarPos: SolarPosition,
  materialsById: Record<string, MaterialSpec>
): DaylightSimulationResult {
  const warnings: string[] = [];
  const cols = 12;
  const rows = 9;
  const L = Math.max(500, room.lengthMm);
  const W = Math.max(500, room.widthMm);
  const H = Math.max(1000, room.ceilingHeightMm);
  if (L !== room.lengthMm || W !== room.widthMm || H !== room.ceilingHeightMm) {
    warnings.push('Invalid room dimensions clamped for daylight grid computation.');
  }
  if (room.windows.length === 0) {
    warnings.push('No windows present; interior daylight illuminance is zero.');
  }
  if (!solarPos.isDaylight) {
    warnings.push('Sun is below the horizon; daylight levels reflect twilight ambient floor only.');
  }

  const wallRefl = materialsById[room.wallMaterialId]?.reflectance ?? 0.55;
  const floorRefl = materialsById[room.floorMaterialId]?.reflectance ?? 0.3;
  const ceilingRefl = materialsById[room.ceilingMaterialId]?.reflectance ?? 0.75;
  const meanRoomReflectance = Math.max(
    0.1,
    Math.min(0.85, (wallRefl * 2 + floorRefl + ceilingRefl) / 4)
  );

  // Horizon obstruction (0..60 deg) attenuates sky view dome
  const obstructionDeg = Math.max(0, Math.min(75, daylight.obstructionAngleDeg ?? 10));
  const obstructionFactor = Math.max(
    0.15,
    1 - Math.sin((obstructionDeg * Math.PI) / 180) * 0.78
  );

  // Exterior horizontal illuminance based on solar altitude & sky condition
  const altFactor = solarPos.isDaylight
    ? Math.sin((Math.max(2, solarPos.altitudeDeg) * Math.PI) / 180)
    : 0.02;
  const skyMultiplier =
    daylight.skyCondition === 'clear'
      ? 68000
      : daylight.skyCondition === 'partly_cloudy'
        ? 42000
        : 18000;
  const exteriorIlluminanceLux = Math.round(skyMultiplier * altFactor);

  // Total room surface area for IRC (Internally Reflected Component, BRE Split-Flux)
  const lm = L / 1000;
  const wm = W / 1000;
  const hm = H / 1000;
  const totalRoomAreaM2 = 2 * (lm * wm + lm * hm + wm * hm);

  const windowData = room.windows.map((w) => {
    const span = getOpeningSpanMm(room, w);
    const glassMat = materialsById[w.materialId];
    if (!glassMat) {
      warnings.push(`Window "${w.name}" glazing material not found; assuming VLT = 0.78.`);
    }
    const vt = glassMat?.visibleTransmittance ?? 0.78;
    const areaM2 = (w.widthMm / 1000) * (w.heightMm / 1000);
    // Overhang reduces effective sky view angle
    const overhangPenalty = Math.max(
      0.45,
      1 - w.overhangDepthMm / Math.max(800, w.heightMm * 1.4)
    );
    return { win: w, span, vt, areaM2, overhangPenalty };
  });

  // Base IRC across room (reduced moderately by horizon obstruction)
  const totalWindowWeightedArea = windowData.reduce(
    (s, d) => s + d.areaM2 * d.vt * d.overhangPenalty * (0.35 + 0.65 * obstructionFactor),
    0
  );
  const ircPct =
    totalRoomAreaM2 > 0
      ? (0.85 * totalWindowWeightedArea * 100 * 0.45) / (totalRoomAreaM2 * (1 - meanRoomReflectance))
      : 0;

  const activePartitions = (room.partitions || []).filter(
    (p) => p.heightMm > daylight.workplaneHeightMm + 150
  );

  const cells: DaylightGridCell[] = [];
  let sumLux = 0;
  let sumDf = 0;
  let minLux = Infinity;
  let maxLux = 0;
  let glareCount = 0;

  for (let iy = 0; iy < rows; iy++) {
    for (let ix = 0; ix < cols; ix++) {
      const xMm = ((ix + 0.5) / cols) * L;
      const yMm = ((iy + 0.5) / rows) * W;

      let skyComponentPct = 0;
      for (const wd of windowData) {
        const dxM = (xMm - wd.span.cx) / 1000;
        const dyM = (yMm - wd.span.cy) / 1000;
        const distM = Math.max(0.35, Math.hypot(dxM, dyM));

        let wallNormalX = 0;
        let wallNormalY = 0;
        if (wd.win.wall === 'north') wallNormalY = 1;
        else if (wd.win.wall === 'south') wallNormalY = -1;
        else if (wd.win.wall === 'west') wallNormalX = 1;
        else wallNormalX = -1;

        const cosView = Math.max(0.1, (dxM * wallNormalX + dyM * wallNormalY) / distM);
        const headAboveWorkplaneM = Math.max(
          0.2,
          (wd.win.sillHeightMm + wd.win.heightMm - daylight.workplaneHeightMm) / 1000
        );
        const solidAngleFactor =
          (wd.areaM2 * cosView * headAboveWorkplaneM) /
          Math.pow(distM * distM + headAboveWorkplaneM * headAboveWorkplaneM * 0.35, 1.35);

        // Check line-of-sight blocking by opaque interior partition walls
        let partitionFactor = 1.0;
        for (const p of activePartitions) {
          if (
            segmentIntersectsSegment2D(
              wd.span.cx,
              wd.span.cy,
              xMm,
              yMm,
              p.x1Mm,
              p.y1Mm,
              p.x2Mm,
              p.y2Mm
            )
          ) {
            // Full-height partition blocks almost all direct sky view; lower partition lets upper clerestory light over
            const heightBlockRatio = Math.min(
              1,
              Math.max(0.2, (p.heightMm - daylight.workplaneHeightMm) / Math.max(600, room.ceilingHeightMm - daylight.workplaneHeightMm))
            );
            partitionFactor *= 1 - 0.85 * heightBlockRatio;
          }
        }

        skyComponentPct +=
          18 *
          solidAngleFactor *
          wd.vt *
          wd.overhangPenalty *
          obstructionFactor *
          partitionFactor;
      }

      const dfPct = Math.min(18, skyComponentPct + ircPct);
      const lux = Math.round((dfPct / 100) * exteriorIlluminanceLux);
      const glareRisk = lux >= daylight.glareThresholdLux;

      if (lux < minLux) minLux = lux;
      if (lux > maxLux) maxLux = lux;
      sumLux += lux;
      sumDf += dfPct;
      if (glareRisk) glareCount++;

      cells.push({ ix, iy, xMm, yMm, lux, daylightFactorPct: dfPct, glareRisk });
    }
  }

  const totalCells = cols * rows;
  const meanLux = totalCells > 0 ? Math.round(sumLux / totalCells) : 0;
  const meanDaylightFactorPct = totalCells > 0 ? sumDf / totalCells : 0;
  const uniformityRatio = meanLux > 0 ? minLux / meanLux : 0;
  const glareZonePct = totalCells > 0 ? (glareCount / totalCells) * 100 : 0;

  return {
    cols,
    rows,
    cells,
    minLux: minLux === Infinity ? 0 : minLux,
    meanLux,
    maxLux,
    meanDaylightFactorPct,
    uniformityRatio,
    glareZonePct,
    exteriorIlluminanceLux,
    obstructionAttenuationPct: Math.round((1 - obstructionFactor) * 100),
    warnings,
    assumptionNote:
      'Simplified BRE split-flux Daylight Factor model (Sky Component + IRC + Horizon Obstruction + Partition Ray Occlusion). Does not perform multi-bounce Monte Carlo radiosity.',
  };
}
