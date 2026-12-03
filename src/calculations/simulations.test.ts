import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialDemoProject } from '../data/sampleProject';
import { MATERIAL_LIBRARY, buildMaterialMap } from '../data/materials';
import {
  computeRoomMetrics,
  getElevationGeometry,
  getSectionCutGeometry,
  getWallOutwardAzimuthDeg,
  segmentIntersectsSegment2D,
} from '../geometry/roomGeometry';
import {
  calculateSolarPosition,
  getProjectedSolarProfileAngleDeg,
  runSolarSimulation,
} from './solar';
import { runWindSimulation } from './ventilation';
import { runThermalSimulation } from './thermal';
import { runDaylightSimulation } from './daylight';
import { runAcousticSimulation } from './acoustics';
import { applyDiagramToProject } from './diagramTransfer';

test('room geometry computes area, volume, WWR, rotated wall azimuths, section cuts, and elevations', () => {
  const proj = createInitialDemoProject();
  const metrics = computeRoomMetrics(proj.room);
  assert.equal(metrics.floorAreaM2, 27);
  assert.equal(metrics.volumeM3, 81);
  assert.ok(metrics.windowAreaM2 > 5 && metrics.windowAreaM2 < 5.5);
  assert.equal(getWallOutwardAzimuthDeg('south', 0), 180);
  assert.equal(getWallOutwardAzimuthDeg('south', 90), 270);
  assert.equal(getWallOutwardAzimuthDeg('north', 45), 45);

  // Section cut N-S at 50% (X=3000 mm) slices both north door and south window
  const secNS = getSectionCutGeometry(proj.room, { axis: 'ns', positionPct: 50, enableIn3D: false });
  assert.equal(secNS.leftLabel, 'NORTH');
  assert.equal(secNS.rightLabel, 'SOUTH');
  assert.equal(secNS.cutDoorsStart.length, 1);
  assert.equal(secNS.cutWindowsEnd.length, 1);

  // Section cut E-W at 50% (Y=2250 mm) does not slice N/S openings
  const secEW = getSectionCutGeometry(proj.room, { axis: 'ew', positionPct: 50, enableIn3D: false });
  assert.equal(secEW.leftLabel, 'WEST');
  assert.equal(secEW.rightLabel, 'EAST');
  assert.equal(secEW.cutWindowsStart.length, 0);
  assert.equal(secEW.cutWindowsEnd.length, 0);

  // 4-facade elevation mapping
  const southEl = getElevationGeometry(proj.room, 'south');
  const northEl = getElevationGeometry(proj.room, 'north');
  const eastEl = getElevationGeometry(proj.room, 'east');
  const westEl = getElevationGeometry(proj.room, 'west');
  assert.equal(southEl.wallLengthMm, 6000);
  assert.equal(eastEl.wallLengthMm, 4500);
  assert.equal(westEl.outwardAzimuthDeg, 270);
  assert.ok(southEl.openings.some((o) => o.id === 'win_south_01'));
  assert.ok(northEl.openings.some((o) => o.id === 'door_north_01'));

  // Partition intersection helper
  assert.equal(segmentIntersectsSegment2D(0, 0, 1000, 1000, 1000, 0, 0, 1000), true);
  assert.equal(segmentIntersectsSegment2D(0, 0, 1000, 0, 0, 500, 1000, 500), false);
});

test('solar solver responds to latitude, date, hour, timezone offset, overhang, rotation, and glazing SHGC', () => {
  const summerNoon = calculateSolarPosition(47.37, 8.54, 6, 21, 12.5, 1);
  const winterNoon = calculateSolarPosition(47.37, 8.54, 12, 21, 12.5, 1);
  assert.ok(summerNoon.altitudeDeg > 60 && summerNoon.altitudeDeg < 68);
  assert.ok(winterNoon.altitudeDeg > 16 && winterNoon.altitudeDeg < 23);
  assert.ok(summerNoon.isDaylight);

  // Changing timezone offset shifts true solar hour & azimuth/altitude
  const utcZero = calculateSolarPosition(47.37, 8.54, 6, 21, 10.0, 0);
  const utcPlusTwo = calculateSolarPosition(47.37, 8.54, 6, 21, 10.0, 2);
  assert.notEqual(Math.round(utcZero.azimuthDeg), Math.round(utcPlusTwo.azimuthDeg));

  const proj = createInitialDemoProject();
  const matMap = buildMaterialMap(MATERIAL_LIBRARY);

  const simWinter = runSolarSimulation(proj.room, { ...proj.solar, month: 12, day: 21, hourDecimal: 12 }, matMap);
  assert.ok(simWinter.windowPatches[0].receivesDirectSun);
  assert.ok(simWinter.windowPatches[0].penetrationDepthMm > 2000);

  // Larger overhang reduces sunlit floor area & solar gain in summer
  const unshadedSummer = runSolarSimulation(
    { ...proj.room, windows: proj.room.windows.map((w) => ({ ...w, overhangDepthMm: 0 })) },
    { ...proj.solar, month: 6, day: 21, hourDecimal: 12 },
    matMap
  );
  const deepOverhangSummer = runSolarSimulation(
    { ...proj.room, windows: proj.room.windows.map((w) => ({ ...w, overhangDepthMm: 1600 })) },
    { ...proj.solar, month: 6, day: 21, hourDecimal: 12 },
    matMap
  );
  assert.ok(deepOverhangSummer.totalSunlitFloorAreaM2 < unshadedSummer.totalSunlitFloorAreaM2);
  assert.ok(deepOverhangSummer.totalSolarGainW < unshadedSummer.totalSolarGainW);

  // Triple solar-control glass reduces transmitted solar gain compared to single clear glazing
  const highShgc = runSolarSimulation(
    {
      ...proj.room,
      windows: proj.room.windows.map((w) => ({ ...w, materialId: 'mat_glass_single_clear' })),
    },
    { ...proj.solar, month: 12, day: 21, hourDecimal: 12 },
    matMap
  );
  const lowShgc = runSolarSimulation(
    {
      ...proj.room,
      windows: proj.room.windows.map((w) => ({ ...w, materialId: 'mat_glass_triple_solar' })),
    },
    { ...proj.solar, month: 12, day: 21, hourDecimal: 12 },
    matMap
  );
  assert.ok(lowShgc.totalSolarGainW < highShgc.totalSolarGainW);

  // Projected solar profile angle matches altitude at direct South solar noon
  const profileAngle = getProjectedSolarProfileAngleDeg(45, 180, 0, 'ns');
  assert.ok(Math.abs(profileAngle - 45) < 0.1);
});

test('ventilation solver couples orifice geometry, Cd, rho, custom Cp, direction, orientation, and volume', () => {
  const proj = createInitialDemoProject();
  const base = runWindSimulation(proj.room, proj.wind);
  assert.equal(base.ventilationMode, 'cross_ventilation');
  assert.ok(base.estimatedAch > 1);
  assert.ok(base.effectiveAreaM2 > 0);
  assert.ok(base.streamlines.length >= 2);

  // 2x window open percentage increases effective area and ACH
  const doubleOpen = runWindSimulation(
    {
      ...proj.room,
      windows: proj.room.windows.map((w) => ({
        ...w,
        openPercentage: Math.min(100, w.openPercentage * 2),
      })),
    },
    proj.wind
  );
  assert.ok(doubleOpen.effectiveAreaM2 > base.effectiveAreaM2);
  assert.ok(doubleOpen.estimatedAch > base.estimatedAch);

  // Doubling Cd increases airflow proportionally
  const lowCd = runWindSimulation(proj.room, { ...proj.wind, dischargeCoeffCd: 0.4 });
  const highCd = runWindSimulation(proj.room, { ...proj.wind, dischargeCoeffCd: 0.8 });
  assert.ok(Math.abs(highCd.estimatedAirflowM3S / lowCd.estimatedAirflowM3S - 2) < 0.01);

  // Doubling room ceiling height (2x volume) halves ACH while keeping volumetric Q constant
  const tall = runWindSimulation({ ...proj.room, ceilingHeightMm: proj.room.ceilingHeightMm * 2 }, proj.wind);
  assert.ok(Math.abs(tall.estimatedAirflowM3S - base.estimatedAirflowM3S) < 1e-4);
  assert.ok(Math.abs(tall.estimatedAch - base.estimatedAch / 2) < 0.05);

  // Custom Cp mode drives ΔP directly
  const customCpHigh = runWindSimulation(proj.room, {
    ...proj.wind,
    cpMode: 'custom',
    windwardCp: 0.9,
    leewardCp: -0.6,
  });
  const customCpLow = runWindSimulation(proj.room, {
    ...proj.wind,
    cpMode: 'custom',
    windwardCp: 0.2,
    leewardCp: -0.1,
  });
  assert.ok(customCpHigh.pressureDifferencePa > customCpLow.pressureDifferencePa);
  assert.ok(customCpHigh.estimatedAch > customCpLow.estimatedAch);

  // Closed openings -> sealed and 0 ACH
  const closedRoom = {
    ...proj.room,
    windows: proj.room.windows.map((w) => ({ ...w, openPercentage: 0 })),
    doors: proj.room.doors.map((d) => ({ ...d, openPercentage: 0 })),
  };
  const sealed = runWindSimulation(closedRoom, proj.wind);
  assert.equal(sealed.ventilationMode, 'sealed');
  assert.equal(sealed.estimatedAch, 0);
  assert.equal(sealed.streamlines.length, 0);
});

test('thermal solver handles multi-layer wall assemblies, ground conduction, thermal lag, and solar gains', () => {
  const proj = createInitialDemoProject();
  const matMap = buildMaterialMap(MATERIAL_LIBRARY);

  const thin = runThermalSimulation(
    {
      ...proj.room,
      insulationThicknessMm: 20,
      wallLayers: [
        { id: 'c1', name: 'Brick', materialId: 'mat_brick_clay', thicknessMm: 240, role: 'core' },
        { id: 'i1', name: 'Mineral Wool', materialId: 'mat_mineral_wool', thicknessMm: 20, role: 'insulation' },
      ],
    },
    proj.thermal,
    matMap,
    0
  );
  const thick = runThermalSimulation(
    {
      ...proj.room,
      insulationThicknessMm: 200,
      wallLayers: [
        { id: 'c1', name: 'Brick', materialId: 'mat_brick_clay', thicknessMm: 240, role: 'core' },
        { id: 'i1', name: 'Mineral Wool', materialId: 'mat_mineral_wool', thicknessMm: 200, role: 'insulation' },
        { id: 'e1', name: 'Timber', materialId: 'mat_timber_clt', thicknessMm: 40, role: 'cladding_ext' },
      ],
    },
    proj.thermal,
    matMap,
    0
  );

  assert.ok(thick.opaqueWallUValueWm2K < thin.opaqueWallUValueWm2K);
  assert.ok(Math.abs(thick.conductiveHeatFlowW) < Math.abs(thin.conductiveHeatFlowW));
  assert.equal(thick.wallLayers.length, 5); // 2 air films + 3 material layers

  // Higher ground temperature reduces winter floor heat loss
  const coldGround = runThermalSimulation(proj.room, { ...proj.thermal, groundTempC: 4 }, matMap, 0);
  const warmGround = runThermalSimulation(proj.room, { ...proj.thermal, groundTempC: 16 }, matMap, 0);
  assert.ok(warmGround.conductiveFloorW > coldGround.conductiveFloorW);

  // Heavy concrete masonry exhibits longer thermal phase lag than lightweight timber
  const lightTimber = runThermalSimulation(
    {
      ...proj.room,
      wallMaterialId: 'mat_timber_clt',
      wallLayers: [{ id: 'c1', name: 'CLT', materialId: 'mat_timber_clt', thicknessMm: 140, role: 'core' }],
    },
    proj.thermal,
    matMap,
    0
  );
  const heavyConcrete = runThermalSimulation(
    {
      ...proj.room,
      wallMaterialId: 'mat_concrete_reinforced',
      wallLayers: [
        { id: 'c1', name: 'Concrete', materialId: 'mat_concrete_reinforced', thicknessMm: 350, role: 'core' },
      ],
    },
    proj.thermal,
    matMap,
    0
  );
  assert.ok(heavyConcrete.estimatedTimeLagHours > lightTimber.estimatedTimeLagHours);
  assert.ok(heavyConcrete.estimatedDecrementFactor < lightTimber.estimatedDecrementFactor);
});

test('daylight solver responds to sky condition, horizon obstruction, window resize, and interior partitions', () => {
  const proj = createInitialDemoProject();
  const matMap = buildMaterialMap(MATERIAL_LIBRARY);
  const pos = calculateSolarPosition(47.37, 8.54, 6, 21, 12, 1);

  const clear = runDaylightSimulation(proj.room, { ...proj.daylight, skyCondition: 'clear', obstructionAngleDeg: 5 }, pos, matMap);
  const overcast = runDaylightSimulation(proj.room, { ...proj.daylight, skyCondition: 'overcast', obstructionAngleDeg: 5 }, pos, matMap);
  assert.ok(clear.meanLux > overcast.meanLux);
  assert.equal(clear.cells.length, 108);

  // Steep horizon obstruction reduces daylight lux
  const obstructed = runDaylightSimulation(proj.room, { ...proj.daylight, skyCondition: 'clear', obstructionAngleDeg: 55 }, pos, matMap);
  assert.ok(obstructed.meanLux < clear.meanLux);
  assert.ok(obstructed.obstructionAttenuationPct > clear.obstructionAttenuationPct);

  // Adding a full-height opaque interior partition across the room reduces back-of-room and mean lux
  const withPartition = runDaylightSimulation(
    {
      ...proj.room,
      partitions: [
        {
          id: 'part_test',
          name: 'Mid Partition',
          x1Mm: 800,
          y1Mm: 2250,
          x2Mm: 5200,
          y2Mm: 2250,
          heightMm: 2900,
          thicknessMm: 120,
          materialId: 'mat_brick_clay',
        },
      ],
    },
    { ...proj.daylight, skyCondition: 'clear', obstructionAngleDeg: 5 },
    pos,
    matMap
  );
  assert.ok(withPartition.meanLux < clear.meanLux);
});

test('acoustic solver computes octave-band RT60, surface absorption, volume scaling, and interior partitions', () => {
  const proj = createInitialDemoProject();
  const matMap = buildMaterialMap(MATERIAL_LIBRARY);

  const hardCeiling = runAcousticSimulation(proj.room, proj.acoustics, matMap);
  const acousticCeiling = runAcousticSimulation(
    { ...proj.room, ceilingMaterialId: 'mat_acoustic_felt_baffle' },
    proj.acoustics,
    matMap
  );
  assert.ok(acousticCeiling.rt60SabineSec < hardCeiling.rt60SabineSec);
  assert.equal(acousticCeiling.reflectionPaths.length, 4);
  assert.ok(hardCeiling.octaveBandRt60.hz125 > 0 && hardCeiling.octaveBandRt60.hz500 > 0 && hardCeiling.octaveBandRt60.hz2000 > 0);

  // Adding an acoustic interior partition increases surface absorption area and lowers RT60
  const withBafflePartition = runAcousticSimulation(
    {
      ...proj.room,
      partitions: [
        {
          id: 'part_ac',
          name: 'Acoustic Partition',
          x1Mm: 1500,
          y1Mm: 2200,
          x2Mm: 4500,
          y2Mm: 2200,
          heightMm: 2600,
          thicknessMm: 120,
          materialId: 'mat_acoustic_felt_baffle',
        },
      ],
    },
    proj.acoustics,
    matMap
  );
  assert.ok(withBafflePartition.partitionAreaM2 > 0);
  assert.ok(withBafflePartition.rt60SabineSec < hardCeiling.rt60SabineSec);
});

test('diagram transfer helper updates real studio geometry and environmental controls', () => {
  const base = createInitialDemoProject();
  const windTransfer = applyDiagramToProject(base, 'diag_cross_ventilation', {
    windSpeedMs: 7.5,
    windAngleDeg: 15,
    inletOpenPct: 90,
    outletOpenPct: 85,
  });
  assert.equal(windTransfer.module, 'wind');
  assert.equal(windTransfer.project.wind.speedMs, 7.5);
  assert.equal(windTransfer.project.room.windows[0].openPercentage, 90);
  assert.equal(windTransfer.project.room.doors[0].openPercentage, 85);

  const solarTransfer = applyDiagramToProject(base, 'diag_solar_penetration', {
    month: 12,
    latitude: 52,
    hour: 11,
    windowHeightMm: 1800,
    overhangDepthMm: 300,
  });
  assert.equal(solarTransfer.module, 'solar');
  assert.equal(solarTransfer.viewport, 'section');
  assert.equal(solarTransfer.project.solar.month, 12);
  assert.equal(solarTransfer.project.room.windows[0].overhangDepthMm, 300);
});

test('ventilation solver balances multi-aperture mass conservation, stack buoyancy, facade edge Cp, and partition blockage', () => {
  const proj = createInitialDemoProject();

  // 1. Mass conservation: sum of all inlet flow rates equals sum of all outlet flow rates
  const cross = runWindSimulation(proj.room, proj.wind, proj.thermal);
  const sumInlet = cross.openingFlows
    .filter((o) => o.flowDirection === 'inlet')
    .reduce((acc, o) => acc + o.flowRateM3S, 0);
  const sumOutlet = cross.openingFlows
    .filter((o) => o.flowDirection === 'outlet')
    .reduce((acc, o) => acc + o.flowRateM3S, 0);
  assert.ok(Math.abs(sumInlet - sumOutlet) < 0.01, `Inlet ${sumInlet} vs outlet ${sumOutlet}`);
  assert.ok(Number.isFinite(cross.internalPressurePa));
  assert.ok(Number.isFinite(cross.internalCp));

  // 2. Calm wind (0 m/s) with vertical window separation + ΔT drives thermal stack ventilation
  const stackRoom = {
    ...proj.room,
    ceilingHeightMm: 4500,
    windows: [
      {
        ...proj.room.windows[0],
        id: 'w_low',
        wall: 'south' as const,
        sillHeightMm: 300,
        heightMm: 1000,
        openPercentage: 100,
      },
      {
        ...proj.room.windows[0],
        id: 'w_high',
        wall: 'north' as const,
        sillHeightMm: 3100,
        heightMm: 1000,
        openPercentage: 100,
      },
    ],
    doors: [],
  };
  const stackResult = runWindSimulation(
    stackRoom,
    { ...proj.wind, speedMs: 0 },
    { ...proj.thermal, externalTempC: 5, internalTempC: 22 }
  );
  assert.equal(stackResult.ventilationMode, 'stack_ventilation');
  assert.ok(stackResult.stackPressurePa > 0.5);
  assert.ok(stackResult.estimatedAch > 0.2);

  // 3. Reversing wind direction 180° flips inlet & outlet walls
  const reverseWind = runWindSimulation(proj.room, {
    ...proj.wind,
    directionDeg: (proj.wind.directionDeg + 180) % 360,
  });
  const baseFirst = cross.openingFlows[0];
  const revFirst = reverseWind.openingFlows.find((f) => f.id === baseFirst.id)!;
  assert.notEqual(baseFirst.flowDirection, revFirst.flowDirection);

  // 4. Corner window offset vs centered window offset affects facade Cp
  const centerWin = runWindSimulation(
    {
      ...proj.room,
      windows: [{ ...proj.room.windows[0], widthMm: 1000, offsetMm: 2500 }],
    },
    proj.wind
  );
  const cornerWin = runWindSimulation(
    {
      ...proj.room,
      windows: [{ ...proj.room.windows[0], widthMm: 1000, offsetMm: 100 }],
    },
    proj.wind
  );
  assert.notEqual(
    centerWin.openingFlows[0].pressureCoeffCp.toFixed(4),
    cornerWin.openingFlows[0].pressureCoeffCp.toFixed(4)
  );

  // 5. Full-span full-height interior partition constricts flow & triggers warning
  const blocked = runWindSimulation(
    {
      ...proj.room,
      partitions: [
        {
          id: 'p_block',
          name: 'Blocking Partition',
          x1Mm: 100,
          y1Mm: 2250,
          x2Mm: 5900,
          y2Mm: 2250,
          heightMm: 2950,
          thicknessMm: 150,
          materialId: 'mat_brick_clay',
        },
      ],
    },
    proj.wind
  );
  assert.ok(blocked.partitionConstrictionFactor < 0.5);
  assert.ok(blocked.estimatedAch < cross.estimatedAch);
  assert.ok(blocked.warnings.length > 0);
});

test('thermal solver separates indoorAirTempC, surface temps, operativeTempC, sol-air offset, and advection', () => {
  const proj = createInitialDemoProject();
  const matMap = buildMaterialMap(MATERIAL_LIBRARY);

  // Single-clear vs triple glazing -> interior glazing surface temperature is colder for single clear in winter
  const singleGlaze = runThermalSimulation(
    {
      ...proj.room,
      windows: [{ ...proj.room.windows[0], materialId: 'mat_glass_single_clear' }],
    },
    { ...proj.thermal, externalTempC: -5, internalTempC: 21 },
    matMap,
    0,
    0
  );
  const tripleGlaze = runThermalSimulation(
    {
      ...proj.room,
      windows: [{ ...proj.room.windows[0], materialId: 'mat_glass_triple_solar' }],
    },
    { ...proj.thermal, externalTempC: -5, internalTempC: 21 },
    matMap,
    0,
    0
  );
  assert.ok(singleGlaze.glazingSurfaceTempInteriorC < tripleGlaze.glazingSurfaceTempInteriorC);
  assert.ok(singleGlaze.operativeTempC < tripleGlaze.operativeTempC);

  // High exterior solar irradiance elevates sol-air temperature & reduces winter conductive loss
  const darkNoSun = runThermalSimulation(proj.room, proj.thermal, matMap, 0, 0, {
    north: 0,
    south: 0,
    east: 0,
    west: 0,
  });
  const sunnyFacade = runThermalSimulation(proj.room, proj.thermal, matMap, 0, 0, {
    north: 80,
    south: 720,
    east: 150,
    west: 120,
  });
  assert.ok(sunnyFacade.solAirTempExteriorC > darkNoSun.solAirTempExteriorC);
  assert.ok(sunnyFacade.indoorAirTempC > darkNoSun.indoorAirTempC);

  // Increasing cool ventilation airflow removes heat from a sunlit room
  const sealedWarm = runThermalSimulation(proj.room, { ...proj.thermal, externalTempC: 10 }, matMap, 2500, 0);
  const ventilated = runThermalSimulation(proj.room, { ...proj.thermal, externalTempC: 10 }, matMap, 2500, 0.25);
  assert.ok(ventilated.ventilationHeatFlowW < sealedWarm.ventilationHeatFlowW);
  assert.ok(ventilated.indoorAirTempC < sealedWarm.indoorAirTempC);

  // Missing material triggers non-empty warnings array
  const missingMat = runThermalSimulation(
    { ...proj.room, wallMaterialId: 'nonexistent_id' },
    proj.thermal,
    matMap,
    0,
    0
  );
  assert.ok(missingMat.warnings.some((w) => w.includes('nonexistent_id')));
});

test('section cut geometry supports flipped viewing direction and background projections', () => {
  const proj = createInitialDemoProject();
  const normalEW = getSectionCutGeometry(proj.room, {
    axis: 'ew',
    positionPct: 50,
    enableIn3D: false,
    flipDirection: false,
  });
  const flippedEW = getSectionCutGeometry(proj.room, {
    axis: 'ew',
    positionPct: 50,
    enableIn3D: false,
    flipDirection: true,
  });
  // Looking North shows North Door in background; looking South shows South Window in background
  assert.equal(normalEW.leftLabel, 'WEST');
  assert.equal(flippedEW.leftLabel, 'EAST');
  assert.ok(normalEW.backgroundOpenings.some((o) => o.id === 'door_north_01'));
  assert.ok(flippedEW.backgroundOpenings.some((o) => o.id === 'win_south_01'));
});

test('solar solver responds to overhang height offset, lateral offset, and width extension', () => {
  const proj = createInitialDemoProject();
  const matMap = buildMaterialMap(MATERIAL_LIBRARY);
  const summer = { ...proj.solar, month: 6, day: 21, hourDecimal: 12 };

  const lowOverhang = runSolarSimulation(
    {
      ...proj.room,
      windows: proj.room.windows.map((w) => ({
        ...w,
        overhangDepthMm: 450,
        overhangHeightOffsetMm: 20,
        overhangOffsetMm: 0,
        overhangWidthExtensionMm: 250,
      })),
    },
    summer,
    matMap
  );
  const raisedOverhang = runSolarSimulation(
    {
      ...proj.room,
      windows: proj.room.windows.map((w) => ({
        ...w,
        overhangDepthMm: 450,
        overhangHeightOffsetMm: 500,
        overhangOffsetMm: 0,
        overhangWidthExtensionMm: 250,
      })),
    },
    summer,
    matMap
  );
  assert.ok(
    raisedOverhang.windowPatches[0].shadedByOverhangFraction <
      lowOverhang.windowPatches[0].shadedByOverhangFraction
  );
  assert.ok(raisedOverhang.totalSolarGainW > lowOverhang.totalSolarGainW);

  const shiftedOverhang = runSolarSimulation(
    {
      ...proj.room,
      windows: proj.room.windows.map((w) => ({
        ...w,
        overhangDepthMm: 450,
        overhangHeightOffsetMm: 20,
        overhangOffsetMm: 1400,
        overhangWidthExtensionMm: 0,
      })),
    },
    summer,
    matMap
  );
  assert.ok(
    shiftedOverhang.windowPatches[0].shadedByOverhangFraction <
      lowOverhang.windowPatches[0].shadedByOverhangFraction
  );
  assert.ok(shiftedOverhang.totalSunlitFloorAreaM2 > lowOverhang.totalSunlitFloorAreaM2);
});


