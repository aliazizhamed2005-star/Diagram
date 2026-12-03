import { jsPDF } from 'jspdf';
import type { ArchProject, MaterialSpec, SimulationModule } from '../types/archlab';
import { createInitialDemoProject } from '../data/sampleProject';
import { computeRoomMetrics } from '../geometry/roomGeometry';
import { runSolarSimulation } from '../calculations/solar';
import { runWindSimulation } from '../calculations/ventilation';
import { runThermalSimulation } from '../calculations/thermal';
import { runDaylightSimulation } from '../calculations/daylight';
import { runAcousticSimulation } from '../calculations/acoustics';

const STORAGE_KEY_PROJECTS = 'archlab_projects_v1';
const STORAGE_KEY_ACTIVE_ID = 'archlab_active_project_id_v1';
const STORAGE_KEY_MATERIALS = 'archlab_custom_materials_v1';
const STORAGE_KEY_THEME = 'archlab_theme_v1';

export function normalizeProject(raw: Partial<ArchProject>): ArchProject {
  const demo = createInitialDemoProject();
  const roomRaw = raw.room || demo.room;
  const wallLayers =
    Array.isArray(roomRaw.wallLayers) && roomRaw.wallLayers.length > 0
      ? roomRaw.wallLayers
      : [
          {
            id: 'layer_int_plaster',
            name: 'Interior Finish',
            materialId: 'mat_plaster_lime',
            thicknessMm: 20,
            role: 'finish_int' as const,
          },
          {
            id: 'layer_masonry_core',
            name: 'Structural Wall Core',
            materialId: roomRaw.wallMaterialId || demo.room.wallMaterialId,
            thicknessMm: roomRaw.wallThicknessMm || demo.room.wallThicknessMm,
            role: 'core' as const,
          },
          {
            id: 'layer_ext_insulation',
            name: 'Thermal Insulation',
            materialId: roomRaw.insulationMaterialId || demo.room.insulationMaterialId,
            thicknessMm: roomRaw.insulationThicknessMm ?? demo.room.insulationThicknessMm,
            role: 'insulation' as const,
          },
        ];

  return {
    ...demo,
    ...raw,
    room: {
      ...demo.room,
      ...roomRaw,
      wallLayers,
      windows: Array.isArray(roomRaw.windows)
        ? roomRaw.windows.map((w) => ({
            ...w,
            frameThicknessMm: w.frameThicknessMm ?? 55,
            overhangThicknessMm: w.overhangThicknessMm ?? 80,
            overhangHeightOffsetMm: w.overhangHeightOffsetMm ?? 30,
            overhangOffsetMm: w.overhangOffsetMm ?? 0,
            overhangMaterialId: w.overhangMaterialId ?? 'mat_timber_clt',
          }))
        : demo.room.windows,
      doors: Array.isArray(roomRaw.doors) ? roomRaw.doors : demo.room.doors,
      partitions: Array.isArray(roomRaw.partitions) ? roomRaw.partitions : [],
    },
    solar: { ...demo.solar, ...(raw.solar || {}) },
    wind: { ...demo.wind, ...(raw.wind || {}) },
    thermal: { ...demo.thermal, ...(raw.thermal || {}) },
    daylight: { ...demo.daylight, ...(raw.daylight || {}) },
    acoustics: { ...demo.acoustics, ...(raw.acoustics || {}) },
    layers: { ...demo.layers, ...(raw.layers || {}) },
    units: { ...demo.units, ...(raw.units || {}) },
    sectionCut: { ...demo.sectionCut, ...(raw.sectionCut || {}) },
    elevationSide: raw.elevationSide || demo.elevationSide,
    alternatives: Array.isArray(raw.alternatives) ? raw.alternatives : [],
    savedDiagrams: Array.isArray(raw.savedDiagrams) ? raw.savedDiagrams : [],
  };
}

export function loadProjectsFromStorage(): ArchProject[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_PROJECTS);
    if (!raw) {
      const demo = createInitialDemoProject();
      localStorage.setItem(STORAGE_KEY_PROJECTS, JSON.stringify([demo]));
      return [demo];
    }
    const parsed = JSON.parse(raw) as Partial<ArchProject>[];
    if (!Array.isArray(parsed) || parsed.length === 0) {
      const demo = createInitialDemoProject();
      return [demo];
    }
    return parsed.map(normalizeProject);
  } catch {
    return [createInitialDemoProject()];
  }
}

export function saveProjectsToStorage(projects: ArchProject[]): void {
  try {
    localStorage.setItem(STORAGE_KEY_PROJECTS, JSON.stringify(projects));
  } catch {
    // ignore quota errors safely
  }
}

export function loadActiveProjectId(): string {
  try {
    return localStorage.getItem(STORAGE_KEY_ACTIVE_ID) || 'proj_room_01';
  } catch {
    return 'proj_room_01';
  }
}

export function saveActiveProjectId(id: string): void {
  try {
    localStorage.setItem(STORAGE_KEY_ACTIVE_ID, id);
  } catch {
    // ignore
  }
}

export function loadCustomMaterials(): MaterialSpec[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_MATERIALS);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as MaterialSpec[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveCustomMaterials(materials: MaterialSpec[]): void {
  try {
    localStorage.setItem(STORAGE_KEY_MATERIALS, JSON.stringify(materials));
  } catch {
    // ignore
  }
}

export function loadThemePreference(): 'light' | 'dark' {
  try {
    const val = localStorage.getItem(STORAGE_KEY_THEME);
    return val === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

export function saveThemePreference(theme: 'light' | 'dark'): void {
  try {
    localStorage.setItem(STORAGE_KEY_THEME, theme);
  } catch {
    // ignore
  }
}

export function downloadTextFile(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function exportProjectJson(project: ArchProject): void {
  const slug = project.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  downloadTextFile(`${slug}.archlab.json`, JSON.stringify(project, null, 2), 'application/json');
}

export function exportSvgElement(svgEl: SVGSVGElement | null, filename: string): boolean {
  if (!svgEl) return false;
  const serializer = new XMLSerializer();
  let source = serializer.serializeToString(svgEl);
  if (!source.includes('xmlns="http://www.w3.org/2000/svg"')) {
    source = source.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"');
  }
  downloadTextFile(filename, `<?xml version="1.0" encoding="UTF-8"?>\n${source}`, 'image/svg+xml;charset=utf-8');
  return true;
}

export function exportViewportPng(
  svgEl: SVGSVGElement | null,
  canvasEl: HTMLCanvasElement | null,
  filename: string
): boolean {
  if (canvasEl) {
    const dataUrl = canvasEl.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    return true;
  }

  if (!svgEl) return false;
  const serializer = new XMLSerializer();
  const svgStr = serializer.serializeToString(svgEl);
  const svgBlob = new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(svgBlob);
  const img = new Image();
  img.onload = () => {
    const rect = svgEl.getBoundingClientRect();
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1200, Math.round(rect.width * 2));
    canvas.height = Math.max(800, Math.round(rect.height * 2));
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const pngUrl = canvas.toDataURL('image/png');
      const a = document.createElement('a');
      a.href = pngUrl;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    }
    URL.revokeObjectURL(url);
  };
  img.src = url;
  return true;
}

export function rasterizeSvgToPngDataUrl(svgEl: SVGSVGElement | null): Promise<string | undefined> {
  return new Promise((resolve) => {
    if (!svgEl) {
      resolve(undefined);
      return;
    }
    const serializer = new XMLSerializer();
    let svgStr = serializer.serializeToString(svgEl);
    if (!svgStr.includes('xmlns="http://www.w3.org/2000/svg"')) {
      svgStr = svgStr.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"');
    }
    const svgBlob = new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(svgBlob);
    const img = new Image();
    img.onload = () => {
      const rect = svgEl.getBoundingClientRect();
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1200, Math.round((rect.width || 900) * 2));
      canvas.height = Math.max(600, Math.round((rect.height || 450) * 2));
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/png'));
      } else {
        resolve(undefined);
      }
      URL.revokeObjectURL(url);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(undefined);
    };
    img.src = url;
  });
}

export function generatePdfReport(
  project: ArchProject,
  activeModule: SimulationModule,
  materialsById: Record<string, MaterialSpec>,
  viewportImageDataUrl?: string
): void {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const metrics = computeRoomMetrics(project.room);
  const solar = runSolarSimulation(project.room, project.solar, materialsById);
  const wind = runWindSimulation(project.room, project.wind, project.thermal);
  const thermal = runThermalSimulation(
    project.room,
    project.thermal,
    materialsById,
    solar.totalSolarGainW,
    wind.estimatedAirflowM3S,
    solar.wallIrradianceWm2
  );
  const daylight = runDaylightSimulation(
    project.room,
    project.daylight,
    solar.position,
    materialsById
  );
  const acoustics = runAcousticSimulation(project.room, project.acoustics, materialsById);

  // Header
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text('ARCH/LAB — Technical Environmental Simulation Report', 15, 18);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(90, 95, 102);
  doc.text(`Project: ${project.name}`, 15, 25);
  doc.text(
    `Active Module: ${activeModule.toUpperCase()}  |  Analysis Date: ${new Date().toISOString().slice(0, 10)}  |  Location: ${project.solar.locationName} (${project.solar.latitude.toFixed(2)}°, ${project.solar.longitude.toFixed(2)}°)`,
    15,
    30
  );
  doc.setDrawColor(220, 222, 224);
  doc.line(15, 34, 195, 34);

  let y = 41;
  if (viewportImageDataUrl) {
    try {
      doc.addImage(viewportImageDataUrl, 'PNG', 15, y, 180, 76);
      y += 82;
    } catch {
      // continue without image if canvas capture failed
    }
  }

  doc.setTextColor(23, 25, 28);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('1. Architectural Geometry & Envelope', 15, y);
  y += 6;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text(
    `Dimensions: ${project.room.lengthMm} mm (L) × ${project.room.widthMm} mm (W) × ${project.room.ceilingHeightMm} mm (H) | Wall Thickness: ${project.room.wallThicknessMm} mm`,
    15,
    y
  );
  y += 5;
  doc.text(
    `Floor Area: ${metrics.floorAreaM2.toFixed(2)} m² | Volume: ${metrics.volumeM3.toFixed(1)} m³ | WWR: ${metrics.windowToWallRatioPct.toFixed(1)}% | Orientation: ${project.room.orientationDeg}°`,
    15,
    y
  );
  y += 9;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('2. Multi-Physics Environmental Simulation Results (Simplified Models)', 15, y);
  y += 6;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);

  const lines = [
    `Solar Analysis (${project.solar.month}/${project.solar.day} at ${project.solar.hourDecimal.toFixed(1)}h): Altitude ${solar.position.altitudeDeg.toFixed(1)}°, Azimuth ${solar.position.azimuthDeg.toFixed(1)}°, Sunlit Floor ${solar.totalSunlitFloorAreaM2.toFixed(2)} m² (${solar.sunlitFloorPct.toFixed(1)}%), Solar Gain ${solar.totalSolarGainW} W.`,
    `Wind & Ventilation (${wind.ventilationMode.replace('_', ' ')}): Wind ${wind.effectiveWindSpeedMs.toFixed(1)} m/s from ${wind.windDirectionDeg}°, ΔP ${wind.pressureDifferencePa.toFixed(1)} Pa, Flow ${wind.estimatedAirflowM3H.toFixed(0)} m³/h (${wind.estimatedAch.toFixed(1)} ACH).`,
    `Thermal Envelope (ΔT ${thermal.deltaTC.toFixed(1)} °C): Opaque Wall U-Value ${thermal.opaqueWallUValueWm2K.toFixed(2)} W/(m²·K), Glazing U-Value ${thermal.glazingUValueWm2K.toFixed(2)} W/(m²·K), Net Balance ${thermal.netThermalBalanceW.toFixed(0)} W.`,
    `Daylight (${project.daylight.skyCondition}): Mean Illuminance ${daylight.meanLux} lux, Mean Daylight Factor ${daylight.meanDaylightFactorPct.toFixed(1)}%, Uniformity ${daylight.uniformityRatio.toFixed(2)}, Glare Zone ${daylight.glareZonePct.toFixed(1)}%.`,
    `Acoustics (${project.acoustics.frequencyHz} Hz): Sabine RT60 ${acoustics.rt60SabineSec.toFixed(2)} s, Eyring RT60 ${acoustics.rt60EyringSec.toFixed(2)} s, Total SPL ${acoustics.totalSplAtReceiverDb.toFixed(1)} dB (${acoustics.speechClarityRating}).`,
  ];

  for (const line of lines) {
    const wrapped = doc.splitTextToSize(line, 180);
    doc.text(wrapped, 15, y);
    y += wrapped.length * 4.5 + 2;
  }

  y += 4;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.text('3. Model Assumptions & Scientific Disclaimers', 15, y);
  y += 5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(90, 95, 102);

  const assumptions = [
    `• Solar: ${solar.assumptionNote}`,
    `• Wind: ${wind.assumptionNote}`,
    `• Thermal: ${thermal.assumptionNote}`,
    `• Daylight: ${daylight.assumptionNote}`,
    `• Acoustics: ${acoustics.assumptionNote}`,
  ];
  for (const note of assumptions) {
    const wrapped = doc.splitTextToSize(note, 180);
    doc.text(wrapped, 15, y);
    y += wrapped.length * 4 + 1.5;
  }

  const slug = project.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  doc.save(`${slug}-report.pdf`);
}
