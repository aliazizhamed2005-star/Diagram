import type { AcousticParams, MaterialSpec, RoomGeometry } from '../types/archlab';

export interface AcousticReflectionRay {
  surface: string;
  bounceXMm: number;
  bounceYMm: number;
  totalPathM: number;
  delayMs: number;
  attenuatedDb: number;
}

export interface AcousticSimulationResult {
  volumeM3: number;
  totalSurfaceAreaM2: number;
  partitionAreaM2: number;
  meanAbsorptionCoeff: number;
  equivalentAbsorptionAreaM2: number;
  rt60SabineSec: number;
  rt60EyringSec: number;
  octaveBandRt60: {
    hz125: number;
    hz500: number;
    hz2000: number;
  };
  directSoundDb: number;
  reverberantSoundDb: number;
  totalSplAtReceiverDb: number;
  axialModesHz: Array<{ axis: 'Length (X)' | 'Width (Y)' | 'Height (Z)'; freqHz: number }>;
  reflectionPaths: AcousticReflectionRay[];
  speechClarityRating: 'Crisp / Dry' | 'Balanced' | 'Live / Reverberant';
  warnings: string[];
  assumptionNote: string;
}

const SPEED_OF_SOUND = 343; // m/s at 20°C

function getMaterialAlpha(
  mat: MaterialSpec | undefined,
  freq: 125 | 500 | 2000,
  fallback = 0.05
): number {
  if (!mat) return fallback;
  if (freq === 125) return mat.acousticAbsorption.hz125;
  if (freq === 500) return mat.acousticAbsorption.hz500;
  return mat.acousticAbsorption.hz2000;
}

export function runAcousticSimulation(
  room: RoomGeometry,
  acoustics: AcousticParams,
  materialsById: Record<string, MaterialSpec>
): AcousticSimulationResult {
  const warnings: string[] = [];
  const safeLMm = Math.max(500, room.lengthMm);
  const safeWMm = Math.max(500, room.widthMm);
  const safeHMm = Math.max(1000, room.ceilingHeightMm);
  if (safeLMm !== room.lengthMm || safeWMm !== room.widthMm || safeHMm !== room.ceilingHeightMm) {
    warnings.push('Invalid room dimensions clamped for acoustic stability.');
  }

  const L = safeLMm / 1000;
  const W = safeWMm / 1000;
  const H = safeHMm / 1000;

  const volumeM3 = L * W * H;
  const floorArea = L * W;
  const ceilingArea = L * W;
  const windowArea = room.windows.reduce(
    (s, w) => s + (w.widthMm / 1000) * (w.heightMm / 1000),
    0
  );
  const doorArea = room.doors.reduce(
    (s, d) => s + (d.widthMm / 1000) * (d.heightMm / 1000),
    0
  );

  // Double-sided surface area of interior partition walls inside the room
  const partitionAreaM2 = (room.partitions || []).reduce((s, p) => {
    const lenM = Math.hypot(p.x2Mm - p.x1Mm, p.y2Mm - p.y1Mm) / 1000;
    const hM = p.heightMm / 1000;
    return s + lenM * hM * 2;
  }, 0);

  const netWallArea = Math.max(0.5, 2 * (L + W) * H - windowArea - doorArea);
  const totalSurfaceAreaM2 =
    floorArea + ceilingArea + netWallArea + windowArea + doorArea + partitionAreaM2;

  const wallMat = materialsById[room.wallMaterialId];
  const floorMat = materialsById[room.floorMaterialId];
  const ceilingMat = materialsById[room.ceilingMaterialId];
  if (!wallMat) warnings.push('Missing wall material; using fallback acoustic absorption.');
  if (!ceilingMat) warnings.push('Missing ceiling material; using fallback acoustic absorption.');

  const calcSabineForFreq = (freq: 125 | 500 | 2000) => {
    const aWall = getMaterialAlpha(wallMat, freq, 0.04) * netWallArea;
    const aFloor = getMaterialAlpha(floorMat, freq, 0.08) * floorArea;
    const aCeiling = getMaterialAlpha(ceilingMat, freq, 0.12) * ceilingArea;

    let aGlass = 0;
    for (const w of room.windows) {
      const wArea = (w.widthMm / 1000) * (w.heightMm / 1000);
      aGlass += getMaterialAlpha(materialsById[w.materialId], freq, 0.1) * wArea;
    }

    let aDoor = 0;
    for (const d of room.doors) {
      const dArea = (d.widthMm / 1000) * (d.heightMm / 1000);
      aDoor += getMaterialAlpha(materialsById[d.materialId], freq, 0.12) * dArea;
    }

    let aPartitions = 0;
    for (const p of room.partitions || []) {
      const lenM = Math.hypot(p.x2Mm - p.x1Mm, p.y2Mm - p.y1Mm) / 1000;
      const pArea = lenM * (p.heightMm / 1000) * 2;
      aPartitions += getMaterialAlpha(materialsById[p.materialId], freq, 0.08) * pArea;
    }

    const eqArea = Math.max(0.2, aWall + aFloor + aCeiling + aGlass + aDoor + aPartitions);
    const rt60 = (0.161 * volumeM3) / eqArea;
    return { eqArea, rt60 };
  };

  const f125 = calcSabineForFreq(125);
  const f500 = calcSabineForFreq(500);
  const f2000 = calcSabineForFreq(2000);
  const active = calcSabineForFreq(acoustics.frequencyHz);

  const meanAbsorptionCoeff = Math.min(0.95, active.eqArea / Math.max(1, totalSurfaceAreaM2));
  const rt60SabineSec = active.rt60;
  const rt60EyringSec =
    (-0.161 * volumeM3) /
    (totalSurfaceAreaM2 * Math.log(Math.max(0.05, 1 - meanAbsorptionCoeff)));

  // Sound level at receiver (direct + reverberant field)
  const distM = Math.max(
    0.5,
    Math.hypot(
      (acoustics.receiverXMm - acoustics.sourceXMm) / 1000,
      (acoustics.receiverYMm - acoustics.sourceYMm) / 1000
    )
  );
  const roomConstant =
    (totalSurfaceAreaM2 * meanAbsorptionCoeff) / Math.max(0.05, 1 - meanAbsorptionCoeff);
  const directTerm = 1 / (4 * Math.PI * distM * distM);
  const reverbTerm = 4 / Math.max(0.2, roomConstant);

  const directSoundDb = acoustics.sourcePowerDb + 10 * Math.log10(directTerm);
  const reverberantSoundDb = acoustics.sourcePowerDb + 10 * Math.log10(reverbTerm);
  const totalSplAtReceiverDb = acoustics.sourcePowerDb + 10 * Math.log10(directTerm + reverbTerm);

  // Fundamental axial room modes
  const axialModesHz: Array<{ axis: 'Length (X)' | 'Width (Y)' | 'Height (Z)'; freqHz: number }> = [
    { axis: 'Length (X)', freqHz: Math.round(SPEED_OF_SOUND / (2 * L)) },
    { axis: 'Width (Y)', freqHz: Math.round(SPEED_OF_SOUND / (2 * W)) },
    { axis: 'Height (Z)', freqHz: Math.round(SPEED_OF_SOUND / (2 * H)) },
  ];

  // Illustrative 1st-order image-source reflections against 4 perimeter walls
  const sx = acoustics.sourceXMm;
  const sy = acoustics.sourceYMm;
  const rx = acoustics.receiverXMm;
  const ry = acoustics.receiverYMm;
  const wallAlpha = getMaterialAlpha(wallMat, acoustics.frequencyHz, 0.05);
  const reflLossDb = -10 * Math.log10(Math.max(0.05, 1 - wallAlpha));

  const makeWallBounce = (
    surface: string,
    imgX: number,
    imgY: number,
    wallCoord: number,
    isHorizontal: boolean
  ): AcousticReflectionRay => {
    let bounceXMm = 0;
    let bounceYMm = 0;
    if (isHorizontal) {
      bounceYMm = wallCoord;
      const t = (wallCoord - imgY) / (ry - imgY || 1e-6);
      bounceXMm = Math.max(0, Math.min(room.lengthMm, imgX + t * (rx - imgX)));
    } else {
      bounceXMm = wallCoord;
      const t = (wallCoord - imgX) / (rx - imgX || 1e-6);
      bounceYMm = Math.max(0, Math.min(room.widthMm, imgY + t * (ry - imgY)));
    }
    const totalPathM =
      (Math.hypot(bounceXMm - sx, bounceYMm - sy) + Math.hypot(rx - bounceXMm, ry - bounceYMm)) /
      1000;
    const delayMs = ((totalPathM - distM) / SPEED_OF_SOUND) * 1000;
    const attenuatedDb =
      acoustics.sourcePowerDb +
      10 * Math.log10(1 / (4 * Math.PI * Math.max(0.25, totalPathM * totalPathM))) -
      reflLossDb;
    return { surface, bounceXMm, bounceYMm, totalPathM, delayMs, attenuatedDb };
  };

  const reflectionPaths: AcousticReflectionRay[] = [
    makeWallBounce('North Wall', sx, -sy, 0, true),
    makeWallBounce('South Wall', sx, 2 * room.widthMm - sy, room.widthMm, true),
    makeWallBounce('West Wall', -sx, sy, 0, false),
    makeWallBounce('East Wall', 2 * room.lengthMm - sx, sy, room.lengthMm, false),
  ];

  const speechClarityRating =
    rt60SabineSec < 0.5
      ? 'Crisp / Dry'
      : rt60SabineSec <= 1.0
        ? 'Balanced'
        : 'Live / Reverberant';

  return {
    volumeM3,
    totalSurfaceAreaM2,
    partitionAreaM2,
    meanAbsorptionCoeff,
    equivalentAbsorptionAreaM2: active.eqArea,
    rt60SabineSec,
    rt60EyringSec,
    octaveBandRt60: {
      hz125: f125.rt60,
      hz500: f500.rt60,
      hz2000: f2000.rt60,
    },
    directSoundDb,
    reverberantSoundDb,
    totalSplAtReceiverDb,
    axialModesHz,
    reflectionPaths,
    speechClarityRating,
    warnings,
    assumptionNote:
      'Diffuse-field Sabine & Eyring equations including per-element glazing, doors, and double-sided interior partitions. Ray lines illustrate 1st-order specular wall reflections.',
  };
}
