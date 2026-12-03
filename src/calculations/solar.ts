import { getOpeningSpanMm, getWallOutwardAzimuthDeg } from '../geometry/roomGeometry';
import type { MaterialSpec, RoomGeometry, SolarParams, WallSide, WindowElement } from '../types/archlab';

export interface SolarPosition {
  altitudeDeg: number; // -90 to +90
  azimuthDeg: number; // 0 = North, 90 = East, 180 = South, 270 = West
  declinationDeg: number;
  hourAngleDeg: number;
  dayOfYear: number;
  directNormalIrradianceWm2: number;
  diffuseHorizontalIrradianceWm2: number;
  isDaylight: boolean;
}

export interface WindowSunPatch {
  windowId: string;
  windowName: string;
  wallAzimuthDeg: number;
  incidenceAngleDeg: number; // angle between sun vector and wall outward normal
  receivesDirectSun: boolean;
  shadedByOverhangFraction: number; // 0 (unshaded) to 1 (fully shaded)
  floorPolygonMm: Array<{ x: number; y: number }>; // clipped inside room [0..lengthMm, 0..widthMm]
  penetrationDepthMm: number; // max interior distance reached on floor
  sunlitFloorAreaM2: number;
  estimatedSolarGainW: number;
}

export interface SolarSimulationResult {
  position: SolarPosition;
  sunriseHour: number;
  sunsetHour: number;
  dayLengthHours: number;
  hourlyPath: Array<{ hour: number; altitudeDeg: number; azimuthDeg: number }>;
  windowPatches: WindowSunPatch[];
  wallIrradianceWm2: Record<WallSide, number>;
  totalSunlitFloorAreaM2: number;
  sunlitFloorPct: number;
  totalSolarGainW: number;
  directSunlightHoursOnPrimaryWindow: number;
  shadingPerformancePct: number;
  warnings: string[];
  assumptionNote: string;
}

const DEG2RAD = Math.PI / 180;
const RAD2DEG = 180 / Math.PI;

export function getDayOfYear(month: number, day: number): number {
  const daysInMonth = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  const m = Math.max(1, Math.min(12, Math.floor(month)));
  const d = Math.max(1, Math.min(daysInMonth[m - 1], Math.floor(day)));
  let doy = d;
  for (let i = 0; i < m - 1; i++) {
    doy += daysInMonth[i];
  }
  return doy;
}

/**
 * Calculates solar altitude and azimuth using Spencer's solar declination
 * and equation of time formulation (standard simplified astronomical model).
 */
export function calculateSolarPosition(
  latitudeDeg: number,
  longitudeDeg: number,
  month: number,
  day: number,
  hourDecimal: number,
  timezoneOffsetHours?: number
): SolarPosition {
  const dayOfYear = getDayOfYear(month, day);
  // Fractional year gamma (radians)
  const gamma = ((2 * Math.PI) / 365) * (dayOfYear - 1 + (hourDecimal - 12) / 24);

  // Equation of time (minutes)
  const eqTime =
    229.18 *
    (0.000075 +
      0.001868 * Math.cos(gamma) -
      0.032077 * Math.sin(gamma) -
      0.014615 * Math.cos(2 * gamma) -
      0.040849 * Math.sin(2 * gamma));

  // Solar declination (radians)
  const declRad =
    0.006918 -
    0.399912 * Math.cos(gamma) +
    0.070257 * Math.sin(gamma) -
    0.006758 * Math.cos(2 * gamma) +
    0.000907 * Math.sin(2 * gamma) -
    0.002697 * Math.cos(3 * gamma) +
    0.00148 * Math.sin(3 * gamma);

  const stdMeridianDeg =
    typeof timezoneOffsetHours === 'number'
      ? timezoneOffsetHours * 15
      : Math.round(longitudeDeg / 15) * 15;
  const timeOffsetMin = eqTime + 4 * (longitudeDeg - stdMeridianDeg);
  const trueSolarTimeMin = ((hourDecimal * 60 + timeOffsetMin) % 1440 + 1440) % 1440;
  const hourAngleDeg = trueSolarTimeMin / 4 - 180;
  const haRad = hourAngleDeg * DEG2RAD;
  const latRad = Math.max(-89.9, Math.min(89.9, latitudeDeg)) * DEG2RAD;

  // Solar zenith cos(z)
  const cosZenith = Math.max(
    -1,
    Math.min(
      1,
      Math.sin(latRad) * Math.sin(declRad) + Math.cos(latRad) * Math.cos(declRad) * Math.cos(haRad)
    )
  );
  const zenithRad = Math.acos(cosZenith);
  const altitudeDeg = 90 - zenithRad * RAD2DEG;

  // Solar azimuth clockwise from North (0=N, 90=E, 180=S, 270=W)
  const denom = Math.cos(latRad) * Math.sin(zenithRad);
  let azimuthDeg = 180;
  if (Math.abs(denom) > 1e-6) {
    const cosAz = Math.max(
      -1,
      Math.min(1, (Math.sin(latRad) * cosZenith - Math.sin(declRad)) / denom)
    );
    const azOffset = Math.acos(cosAz) * RAD2DEG;
    azimuthDeg = hourAngleDeg > 0 ? (azOffset + 180) % 360 : (540 - azOffset) % 360;
  }

  const isDaylight = altitudeDeg > 0.5;

  // Clear-sky Hottel / Bird simplified irradiance model
  let directNormalIrradianceWm2 = 0;
  let diffuseHorizontalIrradianceWm2 = 0;
  if (isDaylight) {
    const sinAlt = Math.sin(altitudeDeg * DEG2RAD);
    const airMass = 1 / (sinAlt + 0.50572 * Math.pow(altitudeDeg + 6.07995, -1.6364));
    const extraterrestrial = 1367 * (1 + 0.033 * Math.cos(((2 * Math.PI) / 365) * dayOfYear));
    const atmosphericTransmittance = Math.pow(0.7, Math.pow(airMass, 0.678));
    directNormalIrradianceWm2 = Math.round(extraterrestrial * atmosphericTransmittance);
    diffuseHorizontalIrradianceWm2 = Math.round(0.14 * extraterrestrial * sinAlt);
  }

  return {
    altitudeDeg,
    azimuthDeg,
    declinationDeg: declRad * RAD2DEG,
    hourAngleDeg,
    dayOfYear,
    directNormalIrradianceWm2,
    diffuseHorizontalIrradianceWm2,
    isDaylight,
  };
}

/**
 * Projects true 3D solar altitude onto a 2D architectural section cut plane
 * (N-S cut looks along Y axis; E-W cut looks along X axis).
 */
export function getProjectedSolarProfileAngleDeg(
  altitudeDeg: number,
  azimuthDeg: number,
  orientationDeg: number,
  sectionAxis: 'ns' | 'ew'
): number {
  if (altitudeDeg <= 0.5) return 0;
  const relAzDeg = ((azimuthDeg - orientationDeg) % 360 + 360) % 360;
  const relAzRad = relAzDeg * DEG2RAD;
  const tanAlt = Math.tan(altitudeDeg * DEG2RAD);
  // Component along section horizontal axis:
  // For N-S cut, horizontal axis is South-North (cos(relAz)); for E-W cut, East-West (sin(relAz))
  const cosAlongSection =
    sectionAxis === 'ns' ? Math.abs(Math.cos(relAzRad)) : Math.abs(Math.sin(relAzRad));
  if (cosAlongSection < 0.04) return 88;
  return Math.atan(tanAlt / cosAlongSection) * RAD2DEG;
}

/**
 * Clips a convex/simple 2D polygon against the room rectangle [0, L] x [0, W]
 * using Sutherland-Hodgman clipping.
 */
function clipPolygonToRoom(
  poly: Array<{ x: number; y: number }>,
  L: number,
  W: number
): Array<{ x: number; y: number }> {
  if (poly.length < 3) return [];

  const clipEdge = (
    pts: Array<{ x: number; y: number }>,
    inside: (p: { x: number; y: number }) => boolean,
    intersect: (a: { x: number; y: number }, b: { x: number; y: number }) => { x: number; y: number }
  ) => {
    const out: Array<{ x: number; y: number }> = [];
    for (let i = 0; i < pts.length; i++) {
      const curr = pts[i];
      const prev = pts[(i + pts.length - 1) % pts.length];
      const currIn = inside(curr);
      const prevIn = inside(prev);
      if (currIn) {
        if (!prevIn) out.push(intersect(prev, curr));
        out.push(curr);
      } else if (prevIn) {
        out.push(intersect(prev, curr));
      }
    }
    return out;
  };

  let res = poly;
  res = clipEdge(res, (p) => p.x >= 0, (a, b) => {
    const t = (0 - a.x) / (b.x - a.x || 1e-9);
    return { x: 0, y: a.y + t * (b.y - a.y) };
  });
  res = clipEdge(res, (p) => p.x <= L, (a, b) => {
    const t = (L - a.x) / (b.x - a.x || 1e-9);
    return { x: L, y: a.y + t * (b.y - a.y) };
  });
  res = clipEdge(res, (p) => p.y >= 0, (a, b) => {
    const t = (0 - a.y) / (b.y - a.y || 1e-9);
    return { x: a.x + t * (b.x - a.x), y: 0 };
  });
  res = clipEdge(res, (p) => p.y <= W, (a, b) => {
    const t = (W - a.y) / (b.y - a.y || 1e-9);
    return { x: a.x + t * (b.x - a.x), y: W };
  });

  return res;
}

function polygonAreaM2(polyMm: Array<{ x: number; y: number }>): number {
  if (polyMm.length < 3) return 0;
  let area = 0;
  for (let i = 0; i < polyMm.length; i++) {
    const j = (i + 1) % polyMm.length;
    area += polyMm[i].x * polyMm[j].y - polyMm[j].x * polyMm[i].y;
  }
  return Math.abs(area) / 2 / 1_000_000;
}

/**
 * Projects a single window's sunlight patch onto the interior floor (z = 0),
 * accounting for wall azimuth, building orientation, sill height, head height,
 * wall reveal thickness, and exterior overhang shading.
 */
function computeWindowSunPatch(
  room: RoomGeometry,
  win: WindowElement,
  pos: SolarPosition,
  shgc = 0.65
): WindowSunPatch {
  const wallAz = getWallOutwardAzimuthDeg(win.wall, room.orientationDeg);
  const diffDeg = Math.abs((((pos.azimuthDeg - wallAz) % 360) + 540) % 360 - 180);
  const incidenceAngleDeg = diffDeg;
  const cosIncidence = Math.cos(diffDeg * DEG2RAD);
  const receivesDirectSun = pos.isDaylight && cosIncidence > 0.03;

  if (!receivesDirectSun) {
    return {
      windowId: win.id,
      windowName: win.name,
      wallAzimuthDeg: wallAz,
      incidenceAngleDeg,
      receivesDirectSun: false,
      shadedByOverhangFraction: 0,
      floorPolygonMm: [],
      penetrationDepthMm: 0,
      sunlitFloorAreaM2: 0,
      estimatedSolarGainW: Math.round(
        (win.widthMm / 1000) * (win.heightMm / 1000) * pos.diffuseHorizontalIrradianceWm2 * 0.5 * shgc
      ),
    };
  }

  // Relative sun azimuth wrt room North (0° = room North (-Y), 90° = room East (+X), 180° = room South (+Y), 270° = room West (-X))
  const relSunAzDeg = ((pos.azimuthDeg - room.orientationDeg) % 360 + 360) % 360;
  const relSunAzRad = relSunAzDeg * DEG2RAD;
  const rayDirX = -Math.sin(relSunAzRad);
  const rayDirY = Math.cos(relSunAzRad);

  const tanAlt = Math.tan(Math.max(1, pos.altitudeDeg) * DEG2RAD);
  const span = getOpeningSpanMm(room, win);

  // Account for exterior overhang (depth, vertical height offset, lateral offset, width extension) and wall thickness reveal
  const windowBottomZ = win.sillHeightMm;
  const windowTopZ = Math.min(room.ceilingHeightMm, win.sillHeightMm + win.heightMm);

  const revealProjectionMm = room.wallThicknessMm * 0.5;
  const revealDropMm = revealProjectionMm * (tanAlt / Math.max(0.05, cosIncidence));
  const revealEffectiveTopZ = windowTopZ - revealDropMm;

  const ohDepthMm = Math.max(0, win.overhangDepthMm || 0);
  const ohHeightOffsetMm = win.overhangHeightOffsetMm ?? 30;
  const ohExtMm = win.overhangWidthExtensionMm ?? 0;
  const ohOffsetMm = win.overhangOffsetMm ?? 0;

  // Lateral coverage ratio along the window width (accounts for overhangWidthExtensionMm + overhangOffsetMm)
  const winStartAlong = span.startMm;
  const winEndAlong = span.endMm;
  const ohStartAlong = winStartAlong - ohExtMm + ohOffsetMm;
  const ohEndAlong = winEndAlong + ohExtMm + ohOffsetMm;
  const overlapWidthMm = Math.max(0, Math.min(winEndAlong, ohEndAlong) - Math.max(winStartAlong, ohStartAlong));
  const lateralCoverageRatio = ohDepthMm > 5 ? Math.min(1, overlapWidthMm / Math.max(1, win.widthMm)) : 0;

  // Sun drop from the exterior underside edge of the overhang (projection = overhangDepth + outer wall face)
  const ohProjectionMm = ohDepthMm + room.wallThicknessMm * 0.5;
  const ohRawDropMm = ohProjectionMm * (tanAlt / Math.max(0.05, cosIncidence));
  const ohDropPastHeadMm = Math.max(0, ohRawDropMm - ohHeightOffsetMm);
  const overhangEffectiveTopZ = Math.min(revealEffectiveTopZ, windowTopZ - ohDropPastHeadMm);

  // Weighted effective top edge across covered vs uncovered window width
  const effectiveTopZ =
    lateralCoverageRatio * overhangEffectiveTopZ + (1 - lateralCoverageRatio) * revealEffectiveTopZ;

  const shadedByOverhangFraction = Math.max(
    0,
    Math.min(1, (windowTopZ - effectiveTopZ) / Math.max(1, win.heightMm))
  );

  if (effectiveTopZ <= windowBottomZ) {
    return {
      windowId: win.id,
      windowName: win.name,
      wallAzimuthDeg: wallAz,
      incidenceAngleDeg,
      receivesDirectSun: true,
      shadedByOverhangFraction: 1,
      floorPolygonMm: [],
      penetrationDepthMm: 0,
      sunlitFloorAreaM2: 0,
      estimatedSolarGainW: Math.round(
        (win.widthMm / 1000) * (win.heightMm / 1000) * pos.diffuseHorizontalIrradianceWm2 * 0.5 * shgc
      ),
    };
  }

  const distBottom = windowBottomZ / tanAlt;
  const distTop = effectiveTopZ / tanAlt;

  const p1 = { x: span.x1 + rayDirX * distBottom, y: span.y1 + rayDirY * distBottom };
  const p2 = { x: span.x2 + rayDirX * distBottom, y: span.y2 + rayDirY * distBottom };
  const p3 = { x: span.x2 + rayDirX * distTop, y: span.y2 + rayDirY * distTop };
  const p4 = { x: span.x1 + rayDirX * distTop, y: span.y1 + rayDirY * distTop };

  const clipped = clipPolygonToRoom([p1, p2, p3, p4], room.lengthMm, room.widthMm);
  const sunlitFloorAreaM2 = polygonAreaM2(clipped);

  let penetrationDepthMm = 0;
  for (const pt of clipped) {
    let d = 0;
    if (win.wall === 'south') d = room.widthMm - pt.y;
    else if (win.wall === 'north') d = pt.y;
    else if (win.wall === 'west') d = pt.x;
    else if (win.wall === 'east') d = room.lengthMm - pt.x;
    if (d > penetrationDepthMm) penetrationDepthMm = d;
  }

  const windowAreaM2 = (win.widthMm / 1000) * (win.heightMm / 1000);
  const unshadedRatio = 1 - shadedByOverhangFraction;
  const directOnWall =
    pos.directNormalIrradianceWm2 * Math.cos(pos.altitudeDeg * DEG2RAD) * cosIncidence;
  const estimatedSolarGainW = Math.round(
    windowAreaM2 *
      shgc *
      (directOnWall * unshadedRatio + pos.diffuseHorizontalIrradianceWm2 * 0.5)
  );

  return {
    windowId: win.id,
    windowName: win.name,
    wallAzimuthDeg: wallAz,
    incidenceAngleDeg,
    receivesDirectSun: true,
    shadedByOverhangFraction,
    floorPolygonMm: clipped,
    penetrationDepthMm: Math.round(penetrationDepthMm),
    sunlitFloorAreaM2,
    estimatedSolarGainW,
  };
}

export function runSolarSimulation(
  room: RoomGeometry,
  solar: SolarParams,
  materialsOrShgc: Record<string, MaterialSpec> | number = 0.65
): SolarSimulationResult {
  const warnings: string[] = [];
  const position = calculateSolarPosition(
    solar.latitude,
    solar.longitude,
    solar.month,
    solar.day,
    solar.hourDecimal,
    solar.timezoneOffsetHours
  );

  if (!position.isDaylight) {
    warnings.push('Sun is below the horizon at this local time; direct solar gain is zero.');
  }
  if (room.windows.length === 0) {
    warnings.push('No glazed windows present; solar interior penetration is zero.');
  }

  const hourlyPath: Array<{ hour: number; altitudeDeg: number; azimuthDeg: number }> = [];
  let sunriseHour = 6;
  let sunsetHour = 18;
  let foundSunrise = false;
  let directSunlightHoursOnPrimaryWindow = 0;

  const primaryWin = room.windows[0];
  const primaryWallAz = primaryWin
    ? getWallOutwardAzimuthDeg(primaryWin.wall, room.orientationDeg)
    : 180;

  for (let h = 0; h <= 24; h += 0.5) {
    const p = calculateSolarPosition(
      solar.latitude,
      solar.longitude,
      solar.month,
      solar.day,
      h,
      solar.timezoneOffsetHours
    );
    hourlyPath.push({ hour: h, altitudeDeg: p.altitudeDeg, azimuthDeg: p.azimuthDeg });
    if (p.altitudeDeg > 0 && !foundSunrise) {
      sunriseHour = h;
      foundSunrise = true;
    }
    if (p.altitudeDeg > 0) {
      sunsetHour = h;
      const diff = Math.abs((((p.azimuthDeg - primaryWallAz) % 360) + 540) % 360 - 180);
      if (diff < 88) {
        directSunlightHoursOnPrimaryWindow += 0.5;
      }
    }
  }

  const dayLengthHours = foundSunrise ? Math.max(0, sunsetHour - sunriseHour) : 0;
  const windowPatches = room.windows.map((w) => {
    const matEntry =
      typeof materialsOrShgc === 'number' ? undefined : materialsOrShgc[w.materialId];
    if (typeof materialsOrShgc !== 'number' && !matEntry) {
      warnings.push(`Window "${w.name}" glazing material "${w.materialId}" missing; using fallback SHGC 0.56.`);
    }
    const shgc = typeof materialsOrShgc === 'number' ? materialsOrShgc : matEntry?.shgc ?? 0.56;
    return computeWindowSunPatch(room, w, position, shgc);
  });

  // Incident irradiance on each exterior facade wall (W/m²) for thermal sol-air coupling
  const walls: WallSide[] = ['north', 'east', 'south', 'west'];
  const wallIrradianceWm2 = {} as Record<WallSide, number>;
  const sinAlt = Math.max(0, Math.sin(position.altitudeDeg * DEG2RAD));
  const cosAlt = Math.max(0, Math.cos(position.altitudeDeg * DEG2RAD));
  const ghi = position.directNormalIrradianceWm2 * sinAlt + position.diffuseHorizontalIrradianceWm2;

  for (const wall of walls) {
    if (!position.isDaylight) {
      wallIrradianceWm2[wall] = 0;
      continue;
    }
    const wallAz = getWallOutwardAzimuthDeg(wall, room.orientationDeg);
    const diffDeg = Math.abs((((position.azimuthDeg - wallAz) % 360) + 540) % 360 - 180);
    const cosInc = Math.max(0, Math.cos(diffDeg * DEG2RAD));
    const directWall = position.directNormalIrradianceWm2 * cosAlt * cosInc;
    const diffuseSky = 0.5 * position.diffuseHorizontalIrradianceWm2;
    const groundReflected = 0.5 * 0.2 * ghi;
    wallIrradianceWm2[wall] = Math.round(directWall + diffuseSky + groundReflected);
  }

  const floorAreaM2 = Math.max(0.25, (room.lengthMm / 1000) * (room.widthMm / 1000));
  const totalSunlitFloorAreaM2 = Math.min(
    floorAreaM2,
    windowPatches.reduce((s, p) => s + p.sunlitFloorAreaM2, 0)
  );
  const sunlitFloorPct = floorAreaM2 > 0 ? (totalSunlitFloorAreaM2 / floorAreaM2) * 100 : 0;
  const totalSolarGainW = windowPatches.reduce((s, p) => s + p.estimatedSolarGainW, 0);

  const activeSunlitWindows = windowPatches.filter((p) => p.receivesDirectSun);
  const shadingPerformancePct =
    activeSunlitWindows.length > 0
      ? (activeSunlitWindows.reduce((s, p) => s + p.shadedByOverhangFraction, 0) /
          activeSunlitWindows.length) *
        100
      : 0;

  return {
    position,
    sunriseHour,
    sunsetHour,
    dayLengthHours,
    hourlyPath,
    windowPatches,
    wallIrradianceWm2,
    totalSunlitFloorAreaM2,
    sunlitFloorPct,
    totalSolarGainW,
    directSunlightHoursOnPrimaryWindow,
    shadingPerformancePct,
    warnings,
    assumptionNote:
      'Simplified clear-sky astronomical solar model (Spencer declination + UTC offset) with geometric floor projection, facade irradiance, and per-window SHGC. Excludes urban neighbor obstructions and cloud cover.',
  };
}
