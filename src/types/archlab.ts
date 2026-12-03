export type AppRoute =
  | 'explore'
  | 'studio'
  | 'library'
  | 'learning'
  | 'research'
  | 'projects';

export type SimulationModule =
  | 'model'
  | 'solar'
  | 'wind'
  | 'thermal'
  | 'daylight'
  | 'acoustics'
  | 'materials'
  | 'layers'
  | 'settings';

export type ViewportMode = 'plan' | 'section' | 'elevation' | 'axon' | '3d';

export type ThreeDisplayMode = 'realistic' | 'shaded' | 'wireframe';

export type ElevationSide = 'north' | 'south' | 'east' | 'west';

export interface SectionCutConfig {
  axis: 'ns' | 'ew'; // ns cuts North-South, ew cuts East-West
  positionPct: number; // 10 to 90% across perpendicular room axis
  enableIn3D: boolean;
  flipDirection?: boolean; // false: N-S looks East / E-W looks North; true: reversed viewing direction
}

export type StudioTool = 'select' | 'pan' | 'zoom' | 'add_window' | 'add_door' | 'add_wall' | 'measure';

export type WallSide = 'north' | 'south' | 'east' | 'west';

export type MaterialCategory =
  | 'Concrete'
  | 'Brick'
  | 'Stone'
  | 'Timber'
  | 'Glass'
  | 'Metal'
  | 'Insulation'
  | 'Plaster'
  | 'Acoustic materials';

export interface MaterialSpec {
  id: string;
  name: string;
  category: MaterialCategory;
  description: string;
  thermalConductivity: number; // W/(m·K)
  density: number; // kg/m³
  specificHeat: number; // J/(kg·K)
  solarAbsorptance?: number; // 0-1
  shgc?: number; // Solar Heat Gain Coefficient for glazing (0-1)
  visibleTransmittance?: number; // 0-1 for glazing
  reflectance?: number; // 0-1 surface light reflectance
  acousticAbsorption: {
    hz125: number;
    hz500: number;
    hz2000: number;
    nrc: number;
  };
  colorHex: string;
  provenance: 'verified' | 'illustrative' | 'custom';
  sourceNote: string;
}

export interface WallLayerSpec {
  id: string;
  name: string;
  materialId: string;
  thicknessMm: number;
  role: 'finish_int' | 'core' | 'insulation' | 'cladding_ext';
}

export interface WindowElement {
  id: string;
  name: string;
  wall: WallSide;
  offsetMm: number; // distance from wall start along wall axis
  widthMm: number;
  heightMm: number;
  sillHeightMm: number;
  openPercentage: number; // 0 to 100
  frameThicknessMm?: number; // perimeter frame width in mm (default 55)
  materialId: string; // glazing material
  overhangDepthMm: number; // exterior horizontal shading overhang projection
  overhangWidthExtensionMm: number; // extension past each window jamb
  overhangThicknessMm?: number; // overhang slab thickness in mm (default 80)
  overhangHeightOffsetMm?: number; // vertical gap above window head in mm (default 30)
  overhangOffsetMm?: number; // lateral shift along wall relative to window center (default 0)
  overhangMaterialId?: string; // shading device material
}

export interface DoorElement {
  id: string;
  name: string;
  wall: WallSide;
  offsetMm: number;
  widthMm: number;
  heightMm: number;
  openPercentage: number; // 0 to 100
  materialId: string;
}

export interface PartitionWallElement {
  id: string;
  name: string;
  x1Mm: number;
  y1Mm: number;
  x2Mm: number;
  y2Mm: number;
  thicknessMm: number;
  heightMm: number;
  materialId: string;
}

export interface RoomGeometry {
  lengthMm: number; // X axis (east-west before orientation)
  widthMm: number; // Y axis (north-south before orientation)
  ceilingHeightMm: number; // Z axis
  wallThicknessMm: number;
  orientationDeg: number; // 0 = South wall faces true South (180° azimuth), rotates clockwise
  wallMaterialId: string;
  insulationMaterialId: string;
  insulationThicknessMm: number;
  roofMaterialId: string;
  roofThicknessMm: number;
  floorMaterialId: string;
  floorThicknessMm: number;
  ceilingMaterialId: string;
  wallLayers: WallLayerSpec[];
  windows: WindowElement[];
  doors: DoorElement[];
  partitions: PartitionWallElement[];
}

export type SelectedElement =
  | { kind: 'room' }
  | { kind: 'window'; id: string }
  | { kind: 'overhang'; id: string }
  | { kind: 'door'; id: string }
  | { kind: 'partition'; id: string }
  | { kind: 'wall'; side: WallSide }
  | { kind: 'sound_source' }
  | { kind: 'sound_receiver' }
  | null;

export interface SolarParams {
  locationName: string;
  latitude: number; // degrees (-66.5 to +66.5)
  longitude: number; // degrees (-180 to +180)
  timezoneOffsetHours: number; // UTC offset hours (e.g. +1 for Zurich)
  month: number; // 1-12
  day: number; // 1-31
  hourDecimal: number; // 0-24 local clock time
  showSunPath: boolean;
  showRays: boolean;
  compareMode: 'none' | 'seasons' | 'times';
}

export interface WindParams {
  directionDeg: number; // 0=N, 90=E, 180=S, 270=W (wind coming FROM)
  speedMs: number; // m/s (0.5 - 15)
  terrainRoughness: 'open' | 'suburban' | 'urban';
  airDensityKgM3: number; // default 1.204 kg/m3
  dischargeCoeffCd: number; // default 0.62
  cpMode: 'auto' | 'custom';
  windwardCp: number; // custom windward Cp (+0.2 to +1.0)
  leewardCp: number; // custom leeward Cp (-0.8 to 0.0)
  showStreamlines: boolean;
  showPressureZones: boolean;
}

export interface ThermalParams {
  externalTempC: number;
  internalTempC: number;
  groundTempC: number;
  includeSolarGain: boolean;
  showHeatFlow: boolean;
}

export interface DaylightParams {
  skyCondition: 'clear' | 'partly_cloudy' | 'overcast';
  falseColorMode: boolean;
  glareThresholdLux: number;
  workplaneHeightMm: number;
  obstructionAngleDeg: number; // 0 to 60° horizon obstruction angle
}

export interface AcousticParams {
  sourceXMm: number;
  sourceYMm: number;
  receiverXMm: number;
  receiverYMm: number;
  frequencyHz: 125 | 500 | 2000;
  sourcePowerDb: number;
  showReflections: boolean;
}

export interface LayerVisibility {
  dimensions: boolean;
  grid: boolean;
  compass: boolean;
  solarRays: boolean;
  airflowVectors: boolean;
  thermalOverlay: boolean;
  daylightHeatmap: boolean;
  acousticRays: boolean;
  furnitureRef: boolean;
  roofVisible: boolean;
  axesHelper: boolean;
  wallsVisible: boolean;
  windowsVisible: boolean;
  doorsVisible: boolean;
  partitionsVisible: boolean;
  sectionLevels: boolean;
  sectionBackground: boolean;
}

export interface ProjectUnits {
  dimensions: 'mm' | 'm';
  temperature: 'C';
  windSpeed: 'm/s';
  illuminance: 'lux';
}

export interface SavedDiagramSnapshot {
  id: string;
  title: string;
  module: SimulationModule;
  viewport: ViewportMode;
  createdAt: string;
  summaryText: string;
}

export interface DesignAlternative {
  id: string;
  name: string;
  description: string;
  createdAt: string;
  room: RoomGeometry;
  metrics: {
    solarAltitudeDeg: number;
    solarExposureKwhM2: number;
    ventilationAch: number;
    wallUValue: number;
    meanDaylightLux: number;
    rt60Sec: number;
  };
}

export interface ArchProject {
  id: string;
  name: string;
  description: string;
  author: string;
  updatedAt: string;
  createdAt: string;
  room: RoomGeometry;
  solar: SolarParams;
  wind: WindParams;
  thermal: ThermalParams;
  daylight: DaylightParams;
  acoustics: AcousticParams;
  layers: LayerVisibility;
  units: ProjectUnits;
  sectionCut: SectionCutConfig;
  elevationSide: ElevationSide;
  alternatives: DesignAlternative[];
  savedDiagrams: SavedDiagramSnapshot[];
  importedUnderlay?: {
    name: string;
    dataUrl: string;
    type: 'image' | 'svg';
    scaleMmPerPx: number;
    opacity: number;
  };
}

export type DiagramCategory =
  | 'Solar architecture'
  | 'Natural ventilation'
  | 'Passive cooling'
  | 'Passive heating'
  | 'Thermal mass'
  | 'Building orientation'
  | 'Solar shading'
  | 'Daylight'
  | 'Acoustics'
  | 'Building envelope'
  | 'Water management'
  | 'Sustainable architecture';

export interface DiagramEntry {
  id: string;
  title: string;
  category: DiagramCategory;
  shortDescription: string;
  principleSummary: string;
  technicalExplanation: string;
  assumptions: string;
  relatedPrinciples: string[];
  suggestedExperiments: string[];
  defaultParams: Record<string, number>;
  controls: Array<{
    key: string;
    label: string;
    unit: string;
    min: number;
    max: number;
    step: number;
  }>;
  studioModuleTarget: SimulationModule;
}

export interface LessonEntry {
  id: string;
  title: string;
  category: string;
  durationLabel: string;
  difficulty: 'Foundational' | 'Intermediate' | 'Advanced';
  objective: string;
  overview: string;
  steps: Array<{
    id: string;
    title: string;
    instruction: string;
    explanation: string;
    applyPreset?: {
      orientationDeg?: number;
      hourDecimal?: number;
      month?: number;
      overhangDepthMm?: number;
      windDirectionDeg?: number;
      windowOpenPct?: number;
      windowWidthMm?: number;
      wallMaterialId?: string;
      insulationThicknessMm?: number;
      ceilingMaterialId?: string;
    };
  }>;
  caseStudy: {
    building: string;
    location: string;
    architect: string;
    insight: string;
  };
  module: SimulationModule;
}

export interface ResearchNote {
  id: string;
  title: string;
  domain: string;
  author: string;
  date: string;
  abstract: string;
  equations: Array<{ label: string; formula: string; variables: string }>;
  assumptions: string[];
  limitations: string[];
  linkedModule: SimulationModule;
}
