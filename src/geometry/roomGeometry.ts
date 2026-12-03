import type {
  DoorElement,
  ElevationSide,
  PartitionWallElement,
  RoomGeometry,
  SectionCutConfig,
  WallSide,
  WindowElement,
} from '../types/archlab';

/**
 * Computes the true compass azimuth (degrees clockwise from North: N=0, E=90, S=180, W=270)
 * of each wall's outward normal, given the building's clockwise orientation offset.
 */
export function getWallOutwardAzimuthDeg(side: WallSide, orientationDeg: number): number {
  const base: Record<WallSide, number> = {
    north: 0,
    east: 90,
    south: 180,
    west: 270,
  };
  return ((base[side] + orientationDeg) % 360 + 360) % 360;
}

export function getWallLengthMm(room: RoomGeometry, side: WallSide): number {
  return side === 'north' || side === 'south' ? room.lengthMm : room.widthMm;
}

/**
 * Returns local 2D room coordinates (mm) for a wall segment's center line.
 * Origin (0, 0) is the North-West corner of the room interior.
 * +X goes East (lengthMm), +Y goes South (widthMm).
 */
export function getWallEndpointsMm(
  room: RoomGeometry,
  side: WallSide
): {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  lengthMm: number;
} {
  const L = room.lengthMm;
  const W = room.widthMm;
  switch (side) {
    case 'north':
      return { x1: 0, y1: 0, x2: L, y2: 0, lengthMm: L };
    case 'south':
      return { x1: 0, y1: W, x2: L, y2: W, lengthMm: L };
    case 'west':
      return { x1: 0, y1: 0, x2: 0, y2: W, lengthMm: W };
    case 'east':
      return { x1: L, y1: 0, x2: L, y2: W, lengthMm: W };
  }
}

/**
 * Maps a window or door's along-wall offset & width to local 2D room coordinates (mm).
 */
export function getOpeningSpanMm(
  room: RoomGeometry,
  opening: Pick<WindowElement | DoorElement, 'wall' | 'offsetMm' | 'widthMm'>
): {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  cx: number;
  cy: number;
  startMm: number;
  endMm: number;
} {
  const wallLen = getWallLengthMm(room, opening.wall);
  const start = Math.max(100, Math.min(opening.offsetMm, wallLen - opening.widthMm - 100));
  const end = Math.min(wallLen - 100, start + opening.widthMm);
  const L = room.lengthMm;
  const W = room.widthMm;

  switch (opening.wall) {
    case 'north':
      return { x1: start, y1: 0, x2: end, y2: 0, cx: (start + end) / 2, cy: 0, startMm: start, endMm: end };
    case 'south':
      return { x1: start, y1: W, x2: end, y2: W, cx: (start + end) / 2, cy: W, startMm: start, endMm: end };
    case 'west':
      return { x1: 0, y1: start, x2: 0, y2: end, cx: 0, cy: (start + end) / 2, startMm: start, endMm: end };
    case 'east':
      return { x1: L, y1: start, x2: L, y2: end, cx: L, cy: (start + end) / 2, startMm: start, endMm: end };
  }
}

export interface SectionBackgroundOpening {
  kind: 'window' | 'door';
  id: string;
  name: string;
  posStartMm: number; // along section horizontal axis
  widthMm: number;
  sillHeightMm: number;
  heightMm: number;
}

export interface SectionCutGeometry {
  axis: 'ns' | 'ew';
  flipped: boolean;
  cutCoordMm: number; // X coordinate if ns, Y coordinate if ew
  spanLengthMm: number; // widthMm if ns, lengthMm if ew
  leftLabel: string;
  rightLabel: string;
  startWallSide: WallSide;
  endWallSide: WallSide;
  cutLine: { x1: number; y1: number; x2: number; y2: number };
  cutWindowsStart: WindowElement[];
  cutWindowsEnd: WindowElement[];
  cutDoorsStart: DoorElement[];
  cutDoorsEnd: DoorElement[];
  cutPartitions: Array<{
    partition: PartitionWallElement;
    intersectPosMm: number; // along section horizontal axis
    heightMm: number;
    thicknessMm: number;
  }>;
  backgroundOpenings: SectionBackgroundOpening[];
  backgroundPartitions: Array<{
    id: string;
    name: string;
    posStartMm: number;
    posEndMm: number;
    heightMm: number;
  }>;
}

export function getSectionCutGeometry(
  room: RoomGeometry,
  sectionCut: SectionCutConfig
): SectionCutGeometry {
  const pct = Math.max(5, Math.min(95, sectionCut.positionPct)) / 100;
  const flipped = Boolean(sectionCut.flipDirection);

  if (sectionCut.axis === 'ns') {
    const cutX = Math.round(room.lengthMm * pct);
    const cutWindowsStart = room.windows.filter((w) => {
      if (w.wall !== 'north') return false;
      const sp = getOpeningSpanMm(room, w);
      return cutX >= sp.startMm && cutX <= sp.endMm;
    });
    const cutWindowsEnd = room.windows.filter((w) => {
      if (w.wall !== 'south') return false;
      const sp = getOpeningSpanMm(room, w);
      return cutX >= sp.startMm && cutX <= sp.endMm;
    });
    const cutDoorsStart = room.doors.filter((d) => {
      if (d.wall !== 'north') return false;
      const sp = getOpeningSpanMm(room, d);
      return cutX >= sp.startMm && cutX <= sp.endMm;
    });
    const cutDoorsEnd = room.doors.filter((d) => {
      if (d.wall !== 'south') return false;
      const sp = getOpeningSpanMm(room, d);
      return cutX >= sp.startMm && cutX <= sp.endMm;
    });

    const cutPartitions: SectionCutGeometry['cutPartitions'] = [];
    const backgroundPartitions: SectionCutGeometry['backgroundPartitions'] = [];
    for (const p of room.partitions || []) {
      const minX = Math.min(p.x1Mm, p.x2Mm);
      const maxX = Math.max(p.x1Mm, p.x2Mm);
      const isCut = cutX >= minX - p.thicknessMm / 2 && cutX <= maxX + p.thicknessMm / 2;
      if (isCut) {
        const dx = p.x2Mm - p.x1Mm;
        const t = Math.abs(dx) > 1 ? Math.max(0, Math.min(1, (cutX - p.x1Mm) / dx)) : 0.5;
        const yAtCut = p.y1Mm + t * (p.y2Mm - p.y1Mm);
        cutPartitions.push({
          partition: p,
          intersectPosMm: yAtCut,
          heightMm: p.heightMm,
          thicknessMm: p.thicknessMm,
        });
      } else {
        const inFront = flipped ? maxX < cutX : minX > cutX;
        if (inFront) {
          backgroundPartitions.push({
            id: p.id,
            name: p.name,
            posStartMm: Math.min(p.y1Mm, p.y2Mm),
            posEndMm: Math.max(p.y1Mm, p.y2Mm),
            heightMm: p.heightMm,
          });
        }
      }
    }

    // Background elevation openings on the far perpendicular wall (east if looking east, west if flipped)
    const backWall: WallSide = flipped ? 'west' : 'east';
    const backgroundOpenings: SectionBackgroundOpening[] = [
      ...room.windows
        .filter((w) => w.wall === backWall)
        .map((w) => {
          const sp = getOpeningSpanMm(room, w);
          return {
            kind: 'window' as const,
            id: w.id,
            name: w.name,
            posStartMm: sp.startMm,
            widthMm: w.widthMm,
            sillHeightMm: w.sillHeightMm,
            heightMm: w.heightMm,
          };
        }),
      ...room.doors
        .filter((d) => d.wall === backWall)
        .map((d) => {
          const sp = getOpeningSpanMm(room, d);
          return {
            kind: 'door' as const,
            id: d.id,
            name: d.name,
            posStartMm: sp.startMm,
            widthMm: d.widthMm,
            sillHeightMm: 0,
            heightMm: d.heightMm,
          };
        }),
    ];

    return {
      axis: 'ns',
      flipped,
      cutCoordMm: cutX,
      spanLengthMm: room.widthMm,
      leftLabel: flipped ? 'SOUTH' : 'NORTH',
      rightLabel: flipped ? 'NORTH' : 'SOUTH',
      startWallSide: flipped ? 'south' : 'north',
      endWallSide: flipped ? 'north' : 'south',
      cutLine: { x1: cutX, y1: -1080, x2: cutX, y2: room.widthMm + 1080 },
      cutWindowsStart: flipped ? cutWindowsEnd : cutWindowsStart,
      cutWindowsEnd: flipped ? cutWindowsStart : cutWindowsEnd,
      cutDoorsStart: flipped ? cutDoorsEnd : cutDoorsStart,
      cutDoorsEnd: flipped ? cutDoorsStart : cutDoorsEnd,
      cutPartitions: flipped
        ? cutPartitions.map((cp) => ({ ...cp, intersectPosMm: room.widthMm - cp.intersectPosMm }))
        : cutPartitions,
      backgroundOpenings: flipped
        ? backgroundOpenings.map((o) => ({
            ...o,
            posStartMm: room.widthMm - (o.posStartMm + o.widthMm),
          }))
        : backgroundOpenings,
      backgroundPartitions: flipped
        ? backgroundPartitions.map((bp) => ({
            ...bp,
            posStartMm: room.widthMm - bp.posEndMm,
            posEndMm: room.widthMm - bp.posStartMm,
          }))
        : backgroundPartitions,
    };
  }

  // East-West cut (cutting horizontally at y = cutY; normal looks North: West left, East right; flipped looks South: East left, West right)
  const cutY = Math.round(room.widthMm * pct);
  const cutWindowsStart = room.windows.filter((w) => {
    if (w.wall !== 'west') return false;
    const sp = getOpeningSpanMm(room, w);
    return cutY >= sp.startMm && cutY <= sp.endMm;
  });
  const cutWindowsEnd = room.windows.filter((w) => {
    if (w.wall !== 'east') return false;
    const sp = getOpeningSpanMm(room, w);
    return cutY >= sp.startMm && cutY <= sp.endMm;
  });
  const cutDoorsStart = room.doors.filter((d) => {
    if (d.wall !== 'west') return false;
    const sp = getOpeningSpanMm(room, d);
    return cutY >= sp.startMm && cutY <= sp.endMm;
  });
  const cutDoorsEnd = room.doors.filter((d) => {
    if (d.wall !== 'east') return false;
    const sp = getOpeningSpanMm(room, d);
    return cutY >= sp.startMm && cutY <= sp.endMm;
  });

  const cutPartitions: SectionCutGeometry['cutPartitions'] = [];
  const backgroundPartitions: SectionCutGeometry['backgroundPartitions'] = [];
  for (const p of room.partitions || []) {
    const minY = Math.min(p.y1Mm, p.y2Mm);
    const maxY = Math.max(p.y1Mm, p.y2Mm);
    const isCut = cutY >= minY - p.thicknessMm / 2 && cutY <= maxY + p.thicknessMm / 2;
    if (isCut) {
      const dy = p.y2Mm - p.y1Mm;
      const t = Math.abs(dy) > 1 ? Math.max(0, Math.min(1, (cutY - p.y1Mm) / dy)) : 0.5;
      const xAtCut = p.x1Mm + t * (p.x2Mm - p.x1Mm);
      cutPartitions.push({
        partition: p,
        intersectPosMm: xAtCut,
        heightMm: p.heightMm,
        thicknessMm: p.thicknessMm,
      });
    } else {
      const inFront = flipped ? minY > cutY : maxY < cutY;
      if (inFront) {
        backgroundPartitions.push({
          id: p.id,
          name: p.name,
          posStartMm: Math.min(p.x1Mm, p.x2Mm),
          posEndMm: Math.max(p.x1Mm, p.x2Mm),
          heightMm: p.heightMm,
        });
      }
    }
  }

  const backWall: WallSide = flipped ? 'south' : 'north';
  const backgroundOpenings: SectionBackgroundOpening[] = [
    ...room.windows
      .filter((w) => w.wall === backWall)
      .map((w) => {
        const sp = getOpeningSpanMm(room, w);
        return {
          kind: 'window' as const,
          id: w.id,
          name: w.name,
          posStartMm: sp.startMm,
          widthMm: w.widthMm,
          sillHeightMm: w.sillHeightMm,
          heightMm: w.heightMm,
        };
      }),
    ...room.doors
      .filter((d) => d.wall === backWall)
      .map((d) => {
        const sp = getOpeningSpanMm(room, d);
        return {
          kind: 'door' as const,
          id: d.id,
          name: d.name,
          posStartMm: sp.startMm,
          widthMm: d.widthMm,
          sillHeightMm: 0,
          heightMm: d.heightMm,
        };
      }),
  ];

  return {
    axis: 'ew',
    flipped,
    cutCoordMm: cutY,
    spanLengthMm: room.lengthMm,
    leftLabel: flipped ? 'EAST' : 'WEST',
    rightLabel: flipped ? 'WEST' : 'EAST',
    startWallSide: flipped ? 'east' : 'west',
    endWallSide: flipped ? 'west' : 'east',
    cutLine: { x1: -1080, y1: cutY, x2: room.lengthMm + 1080, y2: cutY },
    cutWindowsStart: flipped ? cutWindowsEnd : cutWindowsStart,
    cutWindowsEnd: flipped ? cutWindowsStart : cutWindowsEnd,
    cutDoorsStart: flipped ? cutDoorsEnd : cutDoorsStart,
    cutDoorsEnd: flipped ? cutDoorsStart : cutDoorsEnd,
    cutPartitions: flipped
      ? cutPartitions.map((cp) => ({ ...cp, intersectPosMm: room.lengthMm - cp.intersectPosMm }))
      : cutPartitions,
    backgroundOpenings: flipped
      ? backgroundOpenings.map((o) => ({
          ...o,
          posStartMm: room.lengthMm - (o.posStartMm + o.widthMm),
        }))
      : backgroundOpenings,
    backgroundPartitions: flipped
      ? backgroundPartitions.map((bp) => ({
          ...bp,
          posStartMm: room.lengthMm - bp.posEndMm,
          posEndMm: room.lengthMm - bp.posStartMm,
        }))
      : backgroundPartitions,
  };
}

export interface ElevationMappedOpening {
  kind: 'window' | 'door';
  id: string;
  name: string;
  leftMm: number;
  widthMm: number;
  sillHeightMm: number;
  heightMm: number;
  openPercentage: number;
  overhangDepthMm: number;
  overhangWidthExtensionMm?: number;
  overhangThicknessMm?: number;
  overhangHeightOffsetMm?: number;
  overhangOffsetMm?: number;
  materialId: string;
}

export interface ElevationGeometry {
  side: ElevationSide;
  wallLengthMm: number;
  outwardAzimuthDeg: number;
  leftCornerLabel: string;
  rightCornerLabel: string;
  openings: ElevationMappedOpening[];
}

export function getElevationGeometry(
  room: RoomGeometry,
  side: ElevationSide
): ElevationGeometry {
  const wallLengthMm = getWallLengthMm(room, side);
  const outwardAzimuthDeg = getWallOutwardAzimuthDeg(side, room.orientationDeg);

  // Looking at facade from exterior:
  // South: West(0) on left -> East(L) on right
  // North: East(L) on left -> West(0) on right (mirrored from local X)
  // East: South(W) on left -> North(0) on right (mirrored from local Y)
  // West: North(0) on left -> South(W) on right
  const mirrorHorizontal = side === 'north' || side === 'east';

  const mapOffset = (offsetMm: number, widthMm: number) =>
    mirrorHorizontal ? wallLengthMm - (offsetMm + widthMm) : offsetMm;

  const openings: ElevationMappedOpening[] = [
    ...room.windows
      .filter((w) => w.wall === side)
      .map((w) => ({
        kind: 'window' as const,
        id: w.id,
        name: w.name,
        leftMm: mapOffset(w.offsetMm, w.widthMm),
        widthMm: w.widthMm,
        sillHeightMm: w.sillHeightMm,
        heightMm: w.heightMm,
        openPercentage: w.openPercentage,
        overhangDepthMm: w.overhangDepthMm,
        overhangWidthExtensionMm: w.overhangWidthExtensionMm ?? 0,
        overhangThicknessMm: w.overhangThicknessMm ?? 80,
        overhangHeightOffsetMm: w.overhangHeightOffsetMm ?? 30,
        overhangOffsetMm: mirrorHorizontal ? -(w.overhangOffsetMm ?? 0) : (w.overhangOffsetMm ?? 0),
        materialId: w.materialId,
      })),
    ...room.doors
      .filter((d) => d.wall === side)
      .map((d) => ({
        kind: 'door' as const,
        id: d.id,
        name: d.name,
        leftMm: mapOffset(d.offsetMm, d.widthMm),
        widthMm: d.widthMm,
        sillHeightMm: 0,
        heightMm: d.heightMm,
        openPercentage: d.openPercentage,
        overhangDepthMm: 0,
        materialId: d.materialId,
      })),
  ];

  const cornerLabels: Record<ElevationSide, [string, string]> = {
    south: ['WEST', 'EAST'],
    north: ['EAST', 'WEST'],
    east: ['SOUTH', 'NORTH'],
    west: ['NORTH', 'SOUTH'],
  };

  return {
    side,
    wallLengthMm,
    outwardAzimuthDeg,
    leftCornerLabel: cornerLabels[side][0],
    rightCornerLabel: cornerLabels[side][1],
    openings,
  };
}

export function segmentIntersectsSegment2D(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  cx: number,
  cy: number,
  dx: number,
  dy: number
): boolean {
  const denom = (bx - ax) * (dy - cy) - (by - ay) * (dx - cx);
  if (Math.abs(denom) < 1e-6) return false;
  const ua = ((dx - cx) * (ay - cy) - (dy - cy) * (ax - cx)) / denom;
  const ub = ((bx - ax) * (ay - cy) - (by - ay) * (ax - cx)) / denom;
  return ua > 0.02 && ua < 0.98 && ub > 0.02 && ub < 0.98;
}

export function computeRoomMetrics(room: RoomGeometry): {
  floorAreaM2: number;
  volumeM3: number;
  grossWallAreaM2: number;
  windowAreaM2: number;
  doorAreaM2: number;
  netOpaqueWallAreaM2: number;
  partitionAreaM2: number;
  windowToWallRatioPct: number;
} {
  const L = room.lengthMm / 1000;
  const W = room.widthMm / 1000;
  const H = room.ceilingHeightMm / 1000;
  const floorAreaM2 = L * W;
  const volumeM3 = floorAreaM2 * H;
  const grossWallAreaM2 = 2 * (L + W) * H;
  const windowAreaM2 = room.windows.reduce(
    (sum, w) => sum + (w.widthMm / 1000) * (w.heightMm / 1000),
    0
  );
  const doorAreaM2 = room.doors.reduce(
    (sum, d) => sum + (d.widthMm / 1000) * (d.heightMm / 1000),
    0
  );
  const partitionAreaM2 = (room.partitions || []).reduce((sum, p) => {
    const lenM = Math.hypot(p.x2Mm - p.x1Mm, p.y2Mm - p.y1Mm) / 1000;
    const hM = p.heightMm / 1000;
    return sum + lenM * hM * 2; // two faces
  }, 0);
  const netOpaqueWallAreaM2 = Math.max(0.5, grossWallAreaM2 - windowAreaM2 - doorAreaM2);
  const windowToWallRatioPct = grossWallAreaM2 > 0 ? (windowAreaM2 / grossWallAreaM2) * 100 : 0;

  return {
    floorAreaM2,
    volumeM3,
    grossWallAreaM2,
    windowAreaM2,
    doorAreaM2,
    netOpaqueWallAreaM2,
    partitionAreaM2,
    windowToWallRatioPct,
  };
}

export function rotatePoint2D(
  x: number,
  y: number,
  cx: number,
  cy: number,
  angleDeg: number
): { x: number; y: number } {
  const rad = (angleDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const dx = x - cx;
  const dy = y - cy;
  return {
    x: cx + dx * cos - dy * sin,
    y: cy + dx * sin + dy * cos,
  };
}

export function formatCompassLabel(azimuthDeg: number): string {
  const dirs = [
    'N',
    'NNE',
    'NE',
    'ENE',
    'E',
    'ESE',
    'SE',
    'SSE',
    'S',
    'SSW',
    'SW',
    'WSW',
    'W',
    'WNW',
    'NW',
    'NNW',
  ];
  const idx = Math.round((((azimuthDeg % 360) + 360) % 360) / 22.5) % 16;
  return dirs[idx];
}
