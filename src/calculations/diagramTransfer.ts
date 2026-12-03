import type { ArchProject, SimulationModule, ViewportMode } from '../types/archlab';

export interface DiagramTransferResult {
  project: ArchProject;
  module: SimulationModule;
  viewport: ViewportMode;
  label: string;
}

/**
 * Pure transformation that transfers parameters from any Interactive Diagram
 * into the live Studio ArchProject model so users can continue experimenting in 2D/3D.
 */
export function applyDiagramToProject(
  baseProject: ArchProject,
  diagramId: string,
  params: Record<string, number>
): DiagramTransferResult {
  const next: ArchProject = JSON.parse(JSON.stringify(baseProject));
  let module: SimulationModule = 'model';
  let viewport: ViewportMode = 'plan';
  let label = 'Transferred diagram configuration';

  switch (diagramId) {
    case 'diag_solar_penetration': {
      module = 'solar';
      viewport = 'section';
      next.solar.month = Math.round(params.month ?? 6);
      next.solar.latitude = params.latitude ?? 47;
      next.solar.hourDecimal = params.hour ?? 12;
      next.layers.solarRays = true;
      const win = next.room.windows[0];
      if (win) {
        win.heightMm = params.windowHeightMm ?? win.heightMm;
        win.overhangDepthMm = params.overhangDepthMm ?? win.overhangDepthMm;
      }
      label = `Solar Cutoff (Month ${next.solar.month}, ${next.solar.latitude}°N, Overhang ${next.room.windows[0]?.overhangDepthMm ?? 0} mm)`;
      break;
    }

    case 'diag_cross_ventilation': {
      module = 'wind';
      viewport = 'plan';
      next.wind.speedMs = params.windSpeedMs ?? next.wind.speedMs;
      // Align wind angle relative to primary south wall + orientation so incidence angle matches
      next.wind.directionDeg = ((180 + next.room.orientationDeg + (params.windAngleDeg ?? 0)) % 360 + 360) % 360;
      next.layers.airflowVectors = true;
      const wInlet = next.room.windows.find((w) => w.wall === 'south') || next.room.windows[0];
      const wOutlet =
        next.room.windows.find((w) => w.wall !== wInlet?.wall) ||
        next.room.doors.find((d) => d.wall !== wInlet?.wall) ||
        next.room.windows[1] ||
        next.room.doors[0];
      if (wInlet) wInlet.openPercentage = params.inletOpenPct ?? 80;
      if (wOutlet) wOutlet.openPercentage = params.outletOpenPct ?? 80;
      label = `Cross Ventilation (${next.wind.speedMs} m/s, Inlet ${wInlet?.openPercentage ?? 0}%, Outlet ${wOutlet?.openPercentage ?? 0}%)`;
      break;
    }

    case 'diag_stack_cooling': {
      module = 'wind';
      viewport = 'section';
      next.room.ceilingHeightMm = Math.round(Math.max(2400, Math.min(6000, (params.stackHeightM ?? 3.4) * 1000)));
      next.thermal.internalTempC = Math.round(next.thermal.externalTempC + (params.deltaTempC ?? 6));
      next.layers.airflowVectors = true;
      const outAreaMm2 = (params.outletAreaM2 ?? 1.2) * 1_000_000;
      const stackOutlet = next.room.windows[1] || next.room.doors[0];
      if (stackOutlet) {
        stackOutlet.openPercentage = 100;
        stackOutlet.widthMm = Math.min(2600, Math.max(600, Math.round(outAreaMm2 / stackOutlet.heightMm)));
      }
      label = `Stack Cooling Geometry (H=${(next.room.ceilingHeightMm / 1000).toFixed(1)} m, ΔT=${params.deltaTempC ?? 6}°C)`;
      break;
    }

    case 'diag_direct_gain': {
      module = 'thermal';
      viewport = 'section';
      const targetAreaM2 = params.windowAreaM2 ?? 5.0;
      const win = next.room.windows.find((w) => w.wall === 'south') || next.room.windows[0];
      if (win) {
        const wMm = Math.min(next.room.lengthMm - 400, Math.max(800, Math.round((targetAreaM2 * 1_000_000) / win.heightMm)));
        win.widthMm = wMm;
        const shgc = params.shgc ?? 0.65;
        win.materialId = shgc >= 0.7 ? 'mat_glass_single_clear' : shgc >= 0.5 ? 'mat_glass_double_lowe' : 'mat_glass_triple_solar';
      }
      const insMm = Math.round(params.insulationMm ?? 120);
      next.room.insulationThicknessMm = insMm;
      next.room.wallLayers = next.room.wallLayers.map((l) =>
        l.role === 'insulation' ? { ...l, thicknessMm: insMm } : l
      );
      next.thermal.externalTempC = params.outdoorTempC ?? 4;
      next.thermal.includeSolarGain = true;
      next.layers.thermalOverlay = true;
      next.layers.solarRays = true;
      label = `Direct Gain (${targetAreaM2.toFixed(1)} m² glazing, ${insMm} mm insulation, ${next.thermal.externalTempC}°C ext)`;
      break;
    }

    case 'diag_thermal_mass': {
      module = 'thermal';
      viewport = 'section';
      const density = params.wallDensity ?? 2100;
      const thickMm = Math.round(params.wallThicknessMm ?? 280);
      const wallMatId =
        density >= 2000 ? 'mat_concrete_reinforced' : density >= 1400 ? 'mat_brick_clay' : 'mat_timber_clt';
      next.room.wallMaterialId = wallMatId;
      next.room.wallThicknessMm = thickMm;
      next.room.wallLayers = next.room.wallLayers.map((l) =>
        l.role === 'core' ? { ...l, materialId: wallMatId, thicknessMm: thickMm } : l
      );
      next.layers.thermalOverlay = true;
      label = `Thermal Mass (${thickMm} mm wall core, ${wallMatId.replace('mat_', '')})`;
      break;
    }

    case 'diag_orientation_compass': {
      module = 'solar';
      viewport = 'plan';
      next.room.orientationDeg = params.orientationDeg ?? 0;
      next.solar.latitude = params.latitude ?? 45;
      next.wind.directionDeg = params.windDirDeg ?? 210;
      next.layers.solarRays = true;
      next.layers.airflowVectors = true;
      label = `Orientation Matrix (${next.room.orientationDeg}° rotation, Wind ${next.wind.directionDeg}°)`;
      break;
    }

    case 'diag_louver_shading': {
      module = 'solar';
      viewport = 'section';
      const projDepthMm = Math.round((params.bladeDepthMm ?? 220) * Math.max(1, 320 / Math.max(80, params.spacingMm ?? 180)) * Math.cos(((params.louverAngleDeg ?? 20) * Math.PI) / 180));
      if (next.room.windows[0]) {
        next.room.windows[0].overhangDepthMm = Math.min(2000, Math.max(150, projDepthMm));
      }
      next.layers.solarRays = true;
      label = `Exterior Shading (Equivalent overhang ${next.room.windows[0]?.overhangDepthMm ?? 0} mm)`;
      break;
    }

    case 'diag_daylight_depth': {
      module = 'daylight';
      viewport = 'plan';
      const headMm = params.headHeightMm ?? 2450;
      const depthMm = Math.min(14000, Math.max(3000, params.roomDepthMm ?? 6000));
      next.room.widthMm = depthMm;
      next.room.ceilingHeightMm = Math.max(next.room.ceilingHeightMm, headMm + 250);
      if (next.room.windows[0]) {
        next.room.windows[0].heightMm = Math.max(900, headMm - next.room.windows[0].sillHeightMm);
      }
      const refl = params.ceilingReflectancePct ?? 78;
      next.room.ceilingMaterialId = refl >= 70 ? 'mat_plaster_gypsum' : refl >= 45 ? 'mat_timber_clt' : 'mat_acoustic_mineral';
      next.layers.daylightHeatmap = true;
      label = `Daylight Depth (Head ${headMm} mm, Depth ${depthMm} mm)`;
      break;
    }

    case 'diag_acoustic_rt60': {
      module = 'acoustics';
      viewport = 'plan';
      const vol = params.roomVolumeM3 ?? 81;
      const sideM = Math.cbrt(vol * 2.5);
      next.room.lengthMm = Math.round(Math.max(4000, Math.min(12000, sideM * 1300)));
      next.room.widthMm = Math.round(Math.max(3000, Math.min(10000, sideM * 950)));
      const ceilAlpha = params.ceilingAlpha ?? 0.12;
      const wallAlpha = params.wallAlpha ?? 0.05;
      next.room.ceilingMaterialId = ceilAlpha >= 0.45 ? 'mat_acoustic_mineral' : ceilAlpha >= 0.15 ? 'mat_wood_fiber_panel' : 'mat_concrete_reinforced';
      next.room.wallMaterialId = wallAlpha >= 0.3 ? 'mat_acoustic_fabric_baffle' : wallAlpha >= 0.12 ? 'mat_timber_clt' : 'mat_brick_clay';
      next.layers.acousticRays = true;
      label = `Acoustic Calibration (Ceiling α≈${ceilAlpha.toFixed(2)}, Wall α≈${wallAlpha.toFixed(2)})`;
      break;
    }

    case 'diag_envelope_gradient': {
      module = 'thermal';
      viewport = 'section';
      next.thermal.externalTempC = params.outdoorTempC ?? 0;
      const insMm = Math.round(params.insulationMm ?? 100);
      next.room.insulationThicknessMm = insMm;
      const coreK = params.wallConductivity ?? 0.72;
      const coreMatId =
        coreK >= 1.2 ? 'mat_concrete_reinforced' : coreK >= 0.5 ? 'mat_brick_clay' : 'mat_timber_clt';
      next.room.wallMaterialId = coreMatId;
      next.room.wallLayers = next.room.wallLayers.map((l) => {
        if (l.role === 'insulation') return { ...l, thicknessMm: insMm };
        if (l.role === 'core') return { ...l, materialId: coreMatId };
        return l;
      });
      next.layers.thermalOverlay = true;
      label = `Envelope Thermal Gradient (${insMm} mm insulation, ${next.thermal.externalTempC}°C outside)`;
      break;
    }

    case 'diag_rainwater_harvest': {
      module = 'model';
      viewport = '3d';
      const roofM2 = params.roofAreaM2 ?? 65;
      const ratio = next.room.lengthMm / Math.max(1, next.room.widthMm);
      const wM = Math.sqrt(roofM2 / ratio);
      const lM = roofM2 / Math.max(2, wM);
      next.room.lengthMm = Math.round(Math.max(3000, Math.min(14000, lM * 1000)));
      next.room.widthMm = Math.round(Math.max(3000, Math.min(12000, wM * 1000)));
      next.layers.roofVisible = true;
      label = `Roof Footprint (${roofM2.toFixed(0)} m² catchment)`;
      break;
    }

    case 'diag_bioclimatic_balance': {
      module = 'thermal';
      viewport = '3d';
      const wwr = (params.wwrPct ?? 30) / 100;
      const grossWallM2 =
        2 * ((next.room.lengthMm + next.room.widthMm) / 1000) * (next.room.ceilingHeightMm / 1000);
      const targetWinM2 = grossWallM2 * wwr;
      if (next.room.windows[0]) {
        const w0Area = Math.min(targetWinM2 * 0.68, 8.5);
        next.room.windows[0].widthMm = Math.min(
          next.room.lengthMm - 400,
          Math.max(800, Math.round((w0Area * 1_000_000) / next.room.windows[0].heightMm))
        );
        next.room.windows[0].overhangDepthMm = Math.round(params.overhangMm ?? 700);
      }
      const targetU = params.uValue ?? 0.32;
      const neededR = Math.max(0.5, 1 / targetU - 0.6);
      const neededInsMm = Math.round(Math.min(260, Math.max(0, neededR * 0.038 * 1000)));
      next.room.insulationThicknessMm = neededInsMm;
      next.room.wallLayers = next.room.wallLayers.map((l) =>
        l.role === 'insulation' ? { ...l, thicknessMm: neededInsMm } : l
      );
      next.layers.solarRays = true;
      next.layers.thermalOverlay = true;
      label = `Bioclimatic Balance (WWR ${(wwr * 100).toFixed(0)}%, Ins ${neededInsMm} mm)`;
      break;
    }
  }

  return { project: next, module, viewport, label };
}
