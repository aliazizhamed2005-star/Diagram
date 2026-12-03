import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type {
  AcousticParams,
  AppRoute,
  ArchProject,
  DaylightParams,
  DesignAlternative,
  DoorElement,
  ElevationSide,
  LayerVisibility,
  MaterialSpec,
  PartitionWallElement,
  RoomGeometry,
  SavedDiagramSnapshot,
  SectionCutConfig,
  SelectedElement,
  SimulationModule,
  SolarParams,
  StudioTool,
  ThermalParams,
  ThreeDisplayMode,
  ViewportMode,
  WallLayerSpec,
  WallSide,
  WindowElement,
  WindParams,
} from '../types/archlab';
import { MATERIAL_LIBRARY, buildMaterialMap } from '../data/materials';
import { createInitialDemoProject } from '../data/sampleProject';
import {
  loadActiveProjectId,
  loadCustomMaterials,
  loadProjectsFromStorage,
  loadThemePreference,
  normalizeProject,
  saveActiveProjectId,
  saveCustomMaterials,
  saveProjectsToStorage,
  saveThemePreference,
} from '../storage/projectStorage';
import { runSolarSimulation } from '../calculations/solar';
import { runWindSimulation } from '../calculations/ventilation';
import { runThermalSimulation } from '../calculations/thermal';
import { runDaylightSimulation } from '../calculations/daylight';
import { runAcousticSimulation } from '../calculations/acoustics';
import { applyDiagramToProject } from '../calculations/diagramTransfer';

interface StudioContextValue {
  route: AppRoute;
  setRoute: (route: AppRoute) => void;
  theme: 'light' | 'dark';
  toggleTheme: () => void;
  projects: ArchProject[];
  activeProject: ArchProject;
  selectProject: (id: string) => void;
  createProject: (name: string, description?: string) => ArchProject;
  renameProject: (id: string, name: string) => void;
  duplicateProject: (id: string) => ArchProject;
  deleteProject: (id: string) => void;
  importProjectObject: (proj: ArchProject) => void;
  updateActiveProject: (updater: (prev: ArchProject) => ArchProject, recordHistory?: boolean) => void;
  updateRoom: (updater: (prev: RoomGeometry) => RoomGeometry, recordHistory?: boolean) => void;
  syncWallLayers: (layers: WallLayerSpec[]) => void;
  setElevationSide: (side: ElevationSide) => void;
  updateSectionCut: (patch: Partial<SectionCutConfig>) => void;
  updateSolar: (patch: Partial<SolarParams>, recordHistory?: boolean) => void;
  updateWind: (patch: Partial<WindParams>, recordHistory?: boolean) => void;
  updateThermal: (patch: Partial<ThermalParams>, recordHistory?: boolean) => void;
  updateDaylight: (patch: Partial<DaylightParams>, recordHistory?: boolean) => void;
  updateAcoustics: (patch: Partial<AcousticParams>, recordHistory?: boolean) => void;
  updateLayers: (patch: Partial<LayerVisibility>) => void;
  snapshotHistory: () => void;
  addWindow: (wall: WallSide, offsetMm?: number) => void;
  addDoor: (wall: WallSide, offsetMm?: number) => void;
  addPartition: (p: Omit<PartitionWallElement, 'id'>) => void;
  duplicateSelectedElement: () => void;
  deleteSelectedElement: () => void;
  saveCurrentAsAlternative: (name: string, description: string) => void;
  loadAlternativeIntoProject: (altId: string) => void;
  saveDiagramSnapshot: (title: string, summaryText: string) => void;
  transferDiagramToStudio: (diagramId: string, params: Record<string, number>) => void;
  resetActiveProjectToDefault: () => void;
  saveNow: () => void;
  isDirty: boolean;
  lastSavedAt: string | null;
  canUndo: boolean;
  canRedo: boolean;
  undo: () => void;
  redo: () => void;
  activeModule: SimulationModule;
  setActiveModule: (mod: SimulationModule) => void;
  viewportMode: ViewportMode;
  setViewportMode: (mode: ViewportMode) => void;
  displayMode3D: ThreeDisplayMode;
  setDisplayMode3D: (mode: ThreeDisplayMode) => void;
  activeInspectorTab: 'element' | 'physics' | 'settings' | null;
  setActiveInspectorTab: (tab: 'element' | 'physics' | 'settings' | null) => void;
  activeTool: StudioTool;
  setActiveTool: (tool: StudioTool) => void;
  selectedElement: SelectedElement;
  setSelectedElement: (sel: SelectedElement) => void;
  selectedDiagramId: string;
  setSelectedDiagramId: (id: string) => void;
  selectedLessonId: string;
  setSelectedLessonId: (id: string) => void;
  isPlaying: boolean;
  setIsPlaying: React.Dispatch<React.SetStateAction<boolean>>;
  playbackMode: 'solar_day' | 'wind_flow';
  setPlaybackMode: (m: 'solar_day' | 'wind_flow') => void;
  allMaterials: MaterialSpec[];
  materialsById: Record<string, MaterialSpec>;
  addCustomMaterial: (mat: Omit<MaterialSpec, 'id' | 'provenance'>) => MaterialSpec;
  solarResult: ReturnType<typeof runSolarSimulation>;
  windResult: ReturnType<typeof runWindSimulation>;
  thermalResult: ReturnType<typeof runThermalSimulation>;
  daylightResult: ReturnType<typeof runDaylightSimulation>;
  acousticResult: ReturnType<typeof runAcousticSimulation>;
  isPhysicsUpdating: boolean;
  sunHudOpen: boolean;
  setSunHudOpen: React.Dispatch<React.SetStateAction<boolean>>;
  miniSectionOpen: boolean;
  setMiniSectionOpen: React.Dispatch<React.SetStateAction<boolean>>;
  statusBanner: string | null;
  notify: (msg: string) => void;
  searchOpen: boolean;
  setSearchOpen: (open: boolean) => void;
  profileOpen: boolean;
  setProfileOpen: (open: boolean) => void;
  materialModalOpen: boolean;
  setMaterialModalOpen: (open: boolean) => void;
  importModalOpen: boolean;
  setImportModalOpen: (open: boolean) => void;
}

const StudioContext = createContext<StudioContextValue | null>(null);

export const StudioProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [route, setRoute] = useState<AppRoute>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const view = params.get('view');
      if (view === 'explore' || view === 'library' || view === 'learning' || view === 'research' || view === 'projects') {
        return view;
      }
    }
    return 'studio';
  });

  const [theme, setTheme] = useState<'light' | 'dark'>(() => loadThemePreference());
  const [projects, setProjects] = useState<ArchProject[]>(() => loadProjectsFromStorage());
  const [activeProjectId, setActiveProjectId] = useState<string>(() => loadActiveProjectId());
  const [customMaterials, setCustomMaterials] = useState<MaterialSpec[]>(() =>
    loadCustomMaterials()
  );

  const [undoStack, setUndoStack] = useState<ArchProject[]>([]);
  const [redoStack, setRedoStack] = useState<ArchProject[]>([]);
  const [isDirty, setIsDirty] = useState<boolean>(false);
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);

  const [activeModule, setActiveModule] = useState<SimulationModule>('solar');
  const [viewportMode, setViewportMode] = useState<ViewportMode>(() => {
    if (typeof window !== 'undefined') {
      const vp = new URLSearchParams(window.location.search).get('viewport');
      if (vp === 'section' || vp === 'plan' || vp === 'elevation' || vp === 'axon' || vp === '3d') {
        return vp;
      }
    }
    return '3d';
  });
  const [displayMode3D, setDisplayMode3D] = useState<ThreeDisplayMode>('realistic');
  const [activeInspectorTab, setActiveInspectorTab] = useState<'element' | 'physics' | 'settings' | null>(null);
  const [activeTool, setActiveTool] = useState<StudioTool>('select');
  const [selectedElement, setSelectedElementRaw] = useState<SelectedElement>(null);
  const setSelectedElement = useCallback((sel: SelectedElement) => {
    setSelectedElementRaw(sel);
    if (sel !== null) {
      setActiveInspectorTab('element');
    } else {
      setActiveInspectorTab((prev) => (prev === 'element' ? null : prev));
    }
  }, []);
  const [selectedDiagramId, setSelectedDiagramId] = useState<string>('diag_solar_penetration');
  const [selectedLessonId, setSelectedLessonId] = useState<string>('lesson_solar_geometry');
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [playbackMode, setPlaybackMode] = useState<'solar_day' | 'wind_flow'>('solar_day');
  const [sunHudOpen, setSunHudOpen] = useState<boolean>(true);
  const [miniSectionOpen, setMiniSectionOpen] = useState<boolean>(false);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);

  const [searchOpen, setSearchOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [materialModalOpen, setMaterialModalOpen] = useState(false);
  const [importModalOpen, setImportModalOpen] = useState(false);

  const notify = useCallback((msg: string) => {
    setStatusBanner(msg);
  }, []);

  useEffect(() => {
    if (!statusBanner) return;
    const t = window.setTimeout(() => setStatusBanner(null), 3200);
    return () => window.clearTimeout(t);
  }, [statusBanner]);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') root.classList.add('dark');
    else root.classList.remove('dark');
    saveThemePreference(theme);
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'light' ? 'dark' : 'light'));
  }, []);

  useEffect(() => {
    saveProjectsToStorage(projects);
  }, [projects]);

  useEffect(() => {
    saveActiveProjectId(activeProjectId);
  }, [activeProjectId]);

  useEffect(() => {
    saveCustomMaterials(customMaterials);
  }, [customMaterials]);

  const activeProject = useMemo(() => {
    return projects.find((p) => p.id === activeProjectId) || projects[0];
  }, [projects, activeProjectId]);

  const activeProjectRef = React.useRef(activeProject);
  activeProjectRef.current = activeProject;

  const allMaterials = useMemo(
    () => [...MATERIAL_LIBRARY, ...customMaterials],
    [customMaterials]
  );

  const materialsById = useMemo(() => buildMaterialMap(allMaterials), [allMaterials]);

  const snapshotHistory = useCallback(() => {
    const current = activeProjectRef.current;
    setUndoStack((u) => [...u.slice(-29), current]);
    setRedoStack([]);
  }, []);

  const updateActiveProject = useCallback(
    (updater: (prev: ArchProject) => ArchProject, recordHistory = true) => {
      setIsDirty(true);
      setProjects((prevList) =>
        prevList.map((proj) => {
          if (proj.id !== activeProject.id) return proj;
          if (recordHistory) {
            setUndoStack((u) => [...u.slice(-29), proj]);
            setRedoStack([]);
          }
          return {
            ...updater(proj),
            updatedAt: new Date().toISOString(),
          };
        })
      );
    },
    [activeProject.id]
  );

  const updateRoom = useCallback(
    (updater: (prev: RoomGeometry) => RoomGeometry, recordHistory = true) => {
      updateActiveProject(
        (proj) => {
          const nextRoom = updater(proj.room);
          // Keep core/insulation layer thicknesses synchronized when modified via room sliders
          const syncedLayers = (nextRoom.wallLayers || []).map((l) => {
            if (l.role === 'core' && nextRoom.wallThicknessMm !== proj.room.wallThicknessMm) {
              return { ...l, thicknessMm: nextRoom.wallThicknessMm, materialId: nextRoom.wallMaterialId };
            }
            if (l.role === 'core' && nextRoom.wallMaterialId !== proj.room.wallMaterialId) {
              return { ...l, materialId: nextRoom.wallMaterialId };
            }
            if (l.role === 'insulation' && (nextRoom.insulationThicknessMm !== proj.room.insulationThicknessMm || nextRoom.insulationMaterialId !== proj.room.insulationMaterialId)) {
              return { ...l, thicknessMm: nextRoom.insulationThicknessMm, materialId: nextRoom.insulationMaterialId };
            }
            return l;
          });
          return {
            ...proj,
            room: {
              ...nextRoom,
              wallLayers: syncedLayers,
            },
          };
        },
        recordHistory
      );
    },
    [updateActiveProject]
  );

  const syncWallLayers = useCallback(
    (layers: WallLayerSpec[]) => {
      updateActiveProject(
        (proj) => {
          const core = layers.find((l) => l.role === 'core');
          const ins = layers.find((l) => l.role === 'insulation');
          return {
            ...proj,
            room: {
              ...proj.room,
              wallLayers: layers,
              wallThicknessMm: core ? core.thicknessMm : proj.room.wallThicknessMm,
              wallMaterialId: core ? core.materialId : proj.room.wallMaterialId,
              insulationThicknessMm: ins ? ins.thicknessMm : 0,
              insulationMaterialId: ins ? ins.materialId : proj.room.insulationMaterialId,
            },
          };
        },
        true
      );
    },
    [updateActiveProject]
  );

  const setElevationSide = useCallback(
    (side: ElevationSide) => {
      updateActiveProject((proj) => ({ ...proj, elevationSide: side }), false);
    },
    [updateActiveProject]
  );

  const updateSectionCut = useCallback(
    (patch: Partial<SectionCutConfig>) => {
      updateActiveProject(
        (proj) => ({ ...proj, sectionCut: { ...proj.sectionCut, ...patch } }),
        false
      );
    },
    [updateActiveProject]
  );

  const updateSolar = useCallback(
    (patch: Partial<SolarParams>, recordHistory = false) => {
      updateActiveProject(
        (proj) => ({ ...proj, solar: { ...proj.solar, ...patch } }),
        recordHistory
      );
    },
    [updateActiveProject]
  );

  const updateWind = useCallback(
    (patch: Partial<WindParams>, recordHistory = false) => {
      updateActiveProject(
        (proj) => ({ ...proj, wind: { ...proj.wind, ...patch } }),
        recordHistory
      );
    },
    [updateActiveProject]
  );

  const updateThermal = useCallback(
    (patch: Partial<ThermalParams>, recordHistory = false) => {
      updateActiveProject(
        (proj) => ({ ...proj, thermal: { ...proj.thermal, ...patch } }),
        recordHistory
      );
    },
    [updateActiveProject]
  );

  const updateDaylight = useCallback(
    (patch: Partial<DaylightParams>, recordHistory = false) => {
      updateActiveProject(
        (proj) => ({ ...proj, daylight: { ...proj.daylight, ...patch } }),
        recordHistory
      );
    },
    [updateActiveProject]
  );

  const updateAcoustics = useCallback(
    (patch: Partial<AcousticParams>, recordHistory = false) => {
      updateActiveProject(
        (proj) => ({ ...proj, acoustics: { ...proj.acoustics, ...patch } }),
        recordHistory
      );
    },
    [updateActiveProject]
  );

  const updateLayers = useCallback(
    (patch: Partial<LayerVisibility>) => {
      updateActiveProject(
        (proj) => ({ ...proj, layers: { ...proj.layers, ...patch } }),
        false
      );
    },
    [updateActiveProject]
  );

  const addWindow = useCallback(
    (wall: WallSide, offsetMm?: number) => {
      const id = `win_${Date.now().toString(36)}`;
      updateRoom((room) => {
        const wallLen = wall === 'north' || wall === 'south' ? room.lengthMm : room.widthMm;
        const widthMm = Math.min(1800, Math.max(800, Math.round(wallLen * 0.35)));
        const off =
          offsetMm !== undefined
            ? Math.max(150, Math.min(wallLen - widthMm - 150, offsetMm))
            : Math.round((wallLen - widthMm) / 2);
        const win: WindowElement = {
          id,
          name: `Window W${room.windows.length + 1}`,
          wall,
          offsetMm: off,
          widthMm,
          heightMm: 1400,
          sillHeightMm: 900,
          openPercentage: 60,
          frameThicknessMm: 55,
          materialId: 'mat_glass_double_lowe',
          overhangDepthMm: 450,
          overhangWidthExtensionMm: 150,
          overhangThicknessMm: 80,
          overhangHeightOffsetMm: 30,
          overhangOffsetMm: 0,
          overhangMaterialId: 'mat_timber_clt',
        };
        return { ...room, windows: [...room.windows, win] };
      });
      setSelectedElement({ kind: 'window', id });
      setActiveTool('select');
      notify(`Added window on ${wall} wall`);
    },
    [updateRoom, notify, setSelectedElement]
  );

  const addDoor = useCallback(
    (wall: WallSide, offsetMm?: number) => {
      const id = `door_${Date.now().toString(36)}`;
      updateRoom((room) => {
        const wallLen = wall === 'north' || wall === 'south' ? room.lengthMm : room.widthMm;
        const widthMm = 950;
        const off =
          offsetMm !== undefined
            ? Math.max(150, Math.min(wallLen - widthMm - 150, offsetMm))
            : Math.round((wallLen - widthMm) / 2);
        const door: DoorElement = {
          id,
          name: `Door D${room.doors.length + 1}`,
          wall,
          offsetMm: off,
          widthMm,
          heightMm: 2100,
          openPercentage: 75,
          materialId: 'mat_timber_clt',
        };
        return { ...room, doors: [...room.doors, door] };
      });
      setSelectedElement({ kind: 'door', id });
      setActiveTool('select');
      notify(`Added door on ${wall} wall`);
    },
    [updateRoom, notify]
  );

  const addPartition = useCallback(
    (p: Omit<PartitionWallElement, 'id'>) => {
      const id = `part_${Date.now().toString(36)}`;
      updateRoom((room) => ({
        ...room,
        partitions: [...room.partitions, { ...p, id }],
      }));
      setSelectedElement({ kind: 'partition', id });
      setActiveTool('select');
      notify('Added interior partition wall');
    },
    [updateRoom, notify]
  );

  const duplicateSelectedElement = useCallback(() => {
    if (!selectedElement) return;
    if (selectedElement.kind === 'window') {
      const win = activeProject.room.windows.find((w) => w.id === selectedElement.id);
      if (!win) return;
      const newId = `win_${Date.now().toString(36)}`;
      updateRoom((room) => {
        const wallLen = win.wall === 'north' || win.wall === 'south' ? room.lengthMm : room.widthMm;
        const nextOff = Math.min(wallLen - win.widthMm - 100, win.offsetMm + 400);
        return {
          ...room,
          windows: [
            ...room.windows,
            { ...win, id: newId, name: `${win.name} Copy`, offsetMm: Math.max(100, nextOff) },
          ],
        };
      });
      setSelectedElement({ kind: 'window', id: newId });
      notify('Duplicated window element');
    } else if (selectedElement.kind === 'door') {
      const door = activeProject.room.doors.find((d) => d.id === selectedElement.id);
      if (!door) return;
      const newId = `door_${Date.now().toString(36)}`;
      updateRoom((room) => {
        const wallLen = door.wall === 'north' || door.wall === 'south' ? room.lengthMm : room.widthMm;
        const nextOff = Math.min(wallLen - door.widthMm - 100, door.offsetMm + 350);
        return {
          ...room,
          doors: [
            ...room.doors,
            { ...door, id: newId, name: `${door.name} Copy`, offsetMm: Math.max(100, nextOff) },
          ],
        };
      });
      setSelectedElement({ kind: 'door', id: newId });
      notify('Duplicated door element');
    }
  }, [selectedElement, activeProject.room, updateRoom, notify]);

  const deleteSelectedElement = useCallback(() => {
    if (!selectedElement) return;
    if (selectedElement.kind === 'overhang') {
      updateRoom((room) => ({
        ...room,
        windows: room.windows.map((w) =>
          w.id === selectedElement.id ? { ...w, overhangDepthMm: 0 } : w
        ),
      }));
      setSelectedElement({ kind: 'window', id: selectedElement.id });
      notify('Removed overhang projection');
    } else if (selectedElement.kind === 'window') {
      updateRoom((room) => ({
        ...room,
        windows: room.windows.filter((w) => w.id !== selectedElement.id),
      }));
      setSelectedElement({ kind: 'room' });
      notify('Deleted window');
    } else if (selectedElement.kind === 'door') {
      updateRoom((room) => ({
        ...room,
        doors: room.doors.filter((d) => d.id !== selectedElement.id),
      }));
      setSelectedElement({ kind: 'room' });
      notify('Deleted door');
    } else if (selectedElement.kind === 'partition') {
      updateRoom((room) => ({
        ...room,
        partitions: room.partitions.filter((p) => p.id !== selectedElement.id),
      }));
      setSelectedElement({ kind: 'room' });
      notify('Deleted partition wall');
    }
  }, [selectedElement, updateRoom, notify, setSelectedElement]);

  const undo = useCallback(() => {
    if (undoStack.length === 0) return;
    const prev = undoStack[undoStack.length - 1];
    setUndoStack((s) => s.slice(0, -1));
    setRedoStack((r) => [...r, activeProject]);
    setProjects((list) => list.map((p) => (p.id === activeProject.id ? prev : p)));
    notify('Undid last edit');
  }, [undoStack, activeProject, notify]);

  const redo = useCallback(() => {
    if (redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    setRedoStack((r) => r.slice(0, -1));
    setUndoStack((u) => [...u, activeProject]);
    setProjects((list) => list.map((p) => (p.id === activeProject.id ? next : p)));
    notify('Redid edit');
  }, [redoStack, activeProject, notify]);

  const selectProject = useCallback((id: string) => {
    setActiveProjectId(id);
    setUndoStack([]);
    setRedoStack([]);
    setIsDirty(false);
    setSelectedElement(null);
  }, [setSelectedElement]);

  const createProject = useCallback(
    (name: string, description = 'Custom architectural environmental study') => {
      const base = createInitialDemoProject();
      const created: ArchProject = {
        ...base,
        id: `proj_${Date.now().toString(36)}`,
        name: name.trim() || 'Untitled Architectural Experiment',
        description,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        alternatives: [],
        savedDiagrams: [],
      };
      setProjects((prev) => [created, ...prev]);
      setActiveProjectId(created.id);
      setUndoStack([]);
      setRedoStack([]);
      notify(`Created project "${created.name}"`);
      return created;
    },
    [notify]
  );

  const renameProject = useCallback(
    (id: string, name: string) => {
      const trimmed = name.trim();
      if (!trimmed) return;
      setProjects((prev) =>
        prev.map((p) =>
          p.id === id ? { ...p, name: trimmed, updatedAt: new Date().toISOString() } : p
        )
      );
      notify(`Renamed project to "${trimmed}"`);
    },
    [notify]
  );

  const duplicateProject = useCallback(
    (id: string) => {
      const target = projects.find((p) => p.id === id) || activeProject;
      const copy: ArchProject = {
        ...JSON.parse(JSON.stringify(target)),
        id: `proj_${Date.now().toString(36)}`,
        name: `${target.name} (Copy)`,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      setProjects((prev) => [copy, ...prev]);
      setActiveProjectId(copy.id);
      notify(`Duplicated "${target.name}"`);
      return copy;
    },
    [projects, activeProject, notify]
  );

  const deleteProject = useCallback(
    (id: string) => {
      setProjects((prev) => {
        if (prev.length <= 1) {
          notify('At least one project must remain in the workspace.');
          return prev;
        }
        const filtered = prev.filter((p) => p.id !== id);
        if (activeProjectId === id && filtered[0]) {
          setActiveProjectId(filtered[0].id);
        }
        notify('Deleted project');
        return filtered;
      });
    },
    [activeProjectId, notify]
  );

  const importProjectObject = useCallback(
    (proj: ArchProject) => {
      const normalized = normalizeProject(proj);
      const imported: ArchProject = {
        ...normalized,
        id: `proj_${Date.now().toString(36)}`,
        updatedAt: new Date().toISOString(),
      };
      setProjects((prev) => [imported, ...prev]);
      setActiveProjectId(imported.id);
      notify(`Imported project "${imported.name}"`);
    },
    [notify]
  );

  const resetActiveProjectToDefault = useCallback(() => {
    const fresh = createInitialDemoProject();
    updateActiveProject(
      (prev) => ({
        ...fresh,
        id: prev.id,
        name: prev.name,
        alternatives: prev.alternatives,
        savedDiagrams: prev.savedDiagrams,
      }),
      true
    );
    setIsPlaying(false);
    notify('Reset room geometry & simulation parameters');
  }, [updateActiveProject, notify]);

  const saveNow = useCallback(() => {
    saveProjectsToStorage(projects);
    setIsDirty(false);
    setLastSavedAt(new Date().toISOString());
    notify(`Saved "${activeProject.name}"`);
  }, [projects, activeProject.name, notify]);

  const addCustomMaterial = useCallback(
    (mat: Omit<MaterialSpec, 'id' | 'provenance'>) => {
      const created: MaterialSpec = {
        ...mat,
        id: `mat_custom_${Date.now().toString(36)}`,
        provenance: 'custom',
      };
      setCustomMaterials((prev) => [created, ...prev]);
      notify(`Added custom material "${created.name}"`);
      return created;
    },
    [notify]
  );

  const transferDiagramToStudio = useCallback(
    (diagramId: string, params: Record<string, number>) => {
      const res = applyDiagramToProject(activeProject, diagramId, params);
      updateActiveProject(() => res.project, true);
      setActiveModule(res.module);
      setViewportMode(res.viewport);
      setRoute('studio');
      notify(`Transferred diagram: ${res.label}`);
    },
    [activeProject, updateActiveProject, notify]
  );

  // Fast, synchronous solar geometry & shadow projection for 60fps sun/geometry editing
  const solarResult = useMemo(
    () => runSolarSimulation(activeProject.room, activeProject.solar, materialsById),
    [activeProject.room, activeProject.solar, materialsById]
  );

  // Debounced multi-physics snapshot (~140ms) for heavy solvers while keeping viewport fluid
  const [physicsProject, setPhysicsProject] = useState<ArchProject>(activeProject);
  useEffect(() => {
    if (physicsProject === activeProject) return;
    const timer = window.setTimeout(() => {
      setPhysicsProject(activeProject);
    }, 140);
    return () => window.clearTimeout(timer);
  }, [activeProject, physicsProject]);

  const isPhysicsUpdating = physicsProject !== activeProject;

  const physicsSolarResult = useMemo(
    () =>
      physicsProject === activeProject
        ? solarResult
        : runSolarSimulation(physicsProject.room, physicsProject.solar, materialsById),
    [physicsProject, activeProject, solarResult, materialsById]
  );

  const windResult = useMemo(
    () => runWindSimulation(physicsProject.room, physicsProject.wind, physicsProject.thermal),
    [physicsProject.room, physicsProject.wind, physicsProject.thermal]
  );

  const thermalResult = useMemo(
    () =>
      runThermalSimulation(
        physicsProject.room,
        physicsProject.thermal,
        materialsById,
        physicsSolarResult.totalSolarGainW,
        windResult.estimatedAirflowM3S,
        physicsSolarResult.wallIrradianceWm2
      ),
    [
      physicsProject.room,
      physicsProject.thermal,
      materialsById,
      physicsSolarResult.totalSolarGainW,
      physicsSolarResult.wallIrradianceWm2,
      windResult.estimatedAirflowM3S,
    ]
  );

  const daylightResult = useMemo(
    () =>
      runDaylightSimulation(
        physicsProject.room,
        physicsProject.daylight,
        physicsSolarResult.position,
        materialsById
      ),
    [physicsProject.room, physicsProject.daylight, physicsSolarResult.position, materialsById]
  );

  const acousticResult = useMemo(
    () => runAcousticSimulation(physicsProject.room, physicsProject.acoustics, materialsById),
    [physicsProject.room, physicsProject.acoustics, materialsById]
  );

  const saveCurrentAsAlternative = useCallback(
    (name: string, description: string) => {
      const alt: DesignAlternative = {
        id: `alt_${Date.now().toString(36)}`,
        name: name.trim() || `Scheme ${String.fromCharCode(65 + activeProject.alternatives.length)}`,
        description: description.trim() || 'Captured from Simulation Studio',
        createdAt: new Date().toISOString(),
        room: JSON.parse(JSON.stringify(activeProject.room)),
        metrics: {
          solarAltitudeDeg: Number(solarResult.position.altitudeDeg.toFixed(1)),
          solarExposureKwhM2: Number((solarResult.totalSolarGainW / 1000).toFixed(2)),
          ventilationAch: Number(windResult.estimatedAch.toFixed(1)),
          wallUValue: Number(thermalResult.opaqueWallUValueWm2K.toFixed(2)),
          meanDaylightLux: daylightResult.meanLux,
          rt60Sec: Number(acousticResult.rt60SabineSec.toFixed(2)),
        },
      };
      updateActiveProject((prev) => ({
        ...prev,
        alternatives: [...prev.alternatives, alt],
      }));
      notify(`Saved design alternative "${alt.name}"`);
    },
    [
      activeProject.alternatives.length,
      activeProject.room,
      solarResult,
      windResult,
      thermalResult,
      daylightResult,
      acousticResult,
      updateActiveProject,
      notify,
    ]
  );

  const loadAlternativeIntoProject = useCallback(
    (altId: string) => {
      const alt = activeProject.alternatives.find((a) => a.id === altId);
      if (!alt) return;
      updateRoom(() => JSON.parse(JSON.stringify(alt.room)), true);
      notify(`Loaded "${alt.name}" into active studio model`);
    },
    [activeProject.alternatives, updateRoom, notify]
  );

  const saveDiagramSnapshot = useCallback(
    (title: string, summaryText: string) => {
      const snap: SavedDiagramSnapshot = {
        id: `snap_${Date.now().toString(36)}`,
        title,
        module: activeModule,
        viewport: viewportMode,
        createdAt: new Date().toISOString(),
        summaryText,
      };
      updateActiveProject(
        (prev) => ({ ...prev, savedDiagrams: [snap, ...prev.savedDiagrams] }),
        false
      );
      notify(`Saved diagram "${title}" to project`);
    },
    [activeModule, viewportMode, updateActiveProject, notify]
  );

  // Solar day playback animation timer (throttled cleanly at ~7fps so UI stays smooth)
  useEffect(() => {
    if (!isPlaying || playbackMode !== 'solar_day') return;
    const id = window.setInterval(() => {
      setProjects((prevList) =>
        prevList.map((proj) => {
          if (proj.id !== activeProject.id) return proj;
          let nextHour = proj.solar.hourDecimal + 0.25;
          if (nextHour > 20.5) nextHour = 5.5;
          return {
            ...proj,
            solar: { ...proj.solar, hourDecimal: nextHour },
          };
        })
      );
    }, 140);
    return () => window.clearInterval(id);
  }, [isPlaying, playbackMode, activeProject.id]);

  const value: StudioContextValue = {
    route,
    setRoute,
    theme,
    toggleTheme,
    projects,
    activeProject,
    selectProject,
    createProject,
    renameProject,
    duplicateProject,
    deleteProject,
    importProjectObject,
    updateActiveProject,
    updateRoom,
    syncWallLayers,
    setElevationSide,
    updateSectionCut,
    updateSolar,
    updateWind,
    updateThermal,
    updateDaylight,
    updateAcoustics,
    updateLayers,
    snapshotHistory,
    addWindow,
    addDoor,
    addPartition,
    duplicateSelectedElement,
    deleteSelectedElement,
    saveCurrentAsAlternative,
    loadAlternativeIntoProject,
    saveDiagramSnapshot,
    transferDiagramToStudio,
    resetActiveProjectToDefault,
    saveNow,
    isDirty,
    lastSavedAt,
    canUndo: undoStack.length > 0,
    canRedo: redoStack.length > 0,
    undo,
    redo,
    activeModule,
    setActiveModule,
    viewportMode,
    setViewportMode,
    displayMode3D,
    setDisplayMode3D,
    activeInspectorTab,
    setActiveInspectorTab,
    activeTool,
    setActiveTool,
    selectedElement,
    setSelectedElement,
    selectedDiagramId,
    setSelectedDiagramId,
    selectedLessonId,
    setSelectedLessonId,
    isPlaying,
    setIsPlaying,
    playbackMode,
    setPlaybackMode,
    allMaterials,
    materialsById,
    addCustomMaterial,
    solarResult,
    windResult,
    thermalResult,
    daylightResult,
    acousticResult,
    isPhysicsUpdating,
    sunHudOpen,
    setSunHudOpen,
    miniSectionOpen,
    setMiniSectionOpen,
    statusBanner,
    notify,
    searchOpen,
    setSearchOpen,
    profileOpen,
    setProfileOpen,
    materialModalOpen,
    setMaterialModalOpen,
    importModalOpen,
    setImportModalOpen,
  };

  return <StudioContext.Provider value={value}>{children}</StudioContext.Provider>;
};

export function useStudioStore(): StudioContextValue {
  const ctx = useContext(StudioContext);
  if (!ctx) {
    throw new Error('useStudioStore must be used inside StudioProvider');
  }
  return ctx;
}
