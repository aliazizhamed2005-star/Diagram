import React, { useEffect, useImperativeHandle, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { useStudioStore } from '../../state/useStudioStore';
import { getOpeningSpanMm, getWallLengthMm } from '../../geometry/roomGeometry';
import type { SelectedElement, ThreeDisplayMode, WallSide } from '../../types/archlab';

export interface Viewport3DHandle {
  applyCameraPreset: (preset: 'iso' | 'top' | 'south' | 'interior') => void;
  resetCamera: () => void;
  zoomBy: (factor: number) => void;
  setProjection: (mode: 'perspective' | 'orthographic') => void;
  setNavMode: (mode: 'orbit' | 'pan') => void;
  clearMeasurement: () => void;
}

interface Viewport3DProps {
  canvasRef: React.MutableRefObject<HTMLCanvasElement | null>;
  controllerRef?: React.MutableRefObject<Viewport3DHandle | null>;
  projectionMode: 'perspective' | 'orthographic';
  navMode: 'orbit' | 'pan';
  displayMode: ThreeDisplayMode;
  onMeasureDistanceChange?: (distM: number | null) => void;
}

type GizmoAction =
  | { kind: 'win_move'; windowId: string }
  | { kind: 'win_width_start'; windowId: string }
  | { kind: 'win_width_end'; windowId: string }
  | { kind: 'win_height_top'; windowId: string }
  | { kind: 'win_sill_bottom'; windowId: string }
  | { kind: 'oh_depth'; windowId: string }
  | { kind: 'oh_width'; windowId: string }
  | { kind: 'oh_height'; windowId: string }
  | { kind: 'oh_offset'; windowId: string }
  | { kind: 'wall_span'; side: WallSide }
  | { kind: 'room_height' }
  | { kind: 'room_rotate' };

interface HandleMeta {
  action: GizmoAction;
  label: string;
  worldPos: THREE.Vector3;
  uAxisWorld?: THREE.Vector3;
  vAxisWorld?: THREE.Vector3;
  planeNormalWorld?: THREE.Vector3;
}

interface ProjectedDimensionBadge {
  x: number;
  y: number;
  title: string;
  detail: string;
}

interface ProjectedHandleHint {
  id: string;
  label: string;
  x: number;
  y: number;
}

const isSoftwareGl = (() => {
  if (typeof document === 'undefined') return true;
  const gl = document.createElement('canvas').getContext('webgl2');
  if (!gl) return true;
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
  const gpu = String(gl.getParameter(param));
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
})();

function getWallBasisVectors(side: WallSide): {
  along: THREE.Vector3;
  up: THREE.Vector3;
  outward: THREE.Vector3;
} {
  // Room local world axes: +X East, +Y Up, +Z South
  // Window/Door span offsetMm runs from North->South (+Z) on East/West walls, West->East (+X) on North/South walls
  if (side === 'south') {
    return {
      along: new THREE.Vector3(1, 0, 0),
      up: new THREE.Vector3(0, 1, 0),
      outward: new THREE.Vector3(0, 0, 1),
    };
  }
  if (side === 'north') {
    return {
      along: new THREE.Vector3(1, 0, 0),
      up: new THREE.Vector3(0, 1, 0),
      outward: new THREE.Vector3(0, 0, -1),
    };
  }
  if (side === 'east') {
    return {
      along: new THREE.Vector3(0, 0, 1),
      up: new THREE.Vector3(0, 1, 0),
      outward: new THREE.Vector3(1, 0, 0),
    };
  }
  return {
    along: new THREE.Vector3(0, 0, 1),
    up: new THREE.Vector3(0, 1, 0),
    outward: new THREE.Vector3(-1, 0, 0),
  };
}

export const Viewport3D: React.FC<Viewport3DProps> = ({
  canvasRef,
  controllerRef,
  projectionMode,
  navMode,
  displayMode,
  onMeasureDistanceChange,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const {
    activeProject,
    activeModule,
    activeTool,
    selectedElement,
    setSelectedElement,
    updateRoom,
    snapshotHistory,
    theme,
    solarResult,
    windResult,
    thermalResult,
    daylightResult,
    acousticResult,
    materialsById,
  } = useStudioStore();

  const [measureDistanceM, setMeasureDistanceM] = useState<number | null>(null);
  const [webglLost, setWebglLost] = useState(false);
  const [dimBadge, setDimBadge] = useState<ProjectedDimensionBadge | null>(null);
  const [hoveredHandleLabel, setHoveredHandleLabel] = useState<string | null>(null);
  const [handleHints, setHandleHints] = useState<ProjectedHandleHint[]>([]);
  const [isDraggingGizmo, setIsDraggingGizmo] = useState(false);

  const liveRef = useRef({
    activeProject,
    activeModule,
    activeTool,
    selectedElement,
    theme,
    solarResult,
    windResult,
    thermalResult,
    daylightResult,
    acousticResult,
    materialsById,
    projectionMode,
    navMode,
    displayMode,
    setSelectedElement,
    updateRoom,
    snapshotHistory,
    onMeasureDistanceChange,
  });
  liveRef.current = {
    activeProject,
    activeModule,
    activeTool,
    selectedElement,
    theme,
    solarResult,
    windResult,
    thermalResult,
    daylightResult,
    acousticResult,
    materialsById,
    projectionMode,
    navMode,
    displayMode,
    setSelectedElement,
    updateRoom,
    snapshotHistory,
    onMeasureDistanceChange,
  };

  const sceneApiRef = useRef<{
    rebuildRoom: () => void;
    applyCameraPreset: (preset: 'iso' | 'top' | 'south' | 'interior') => void;
    zoomBy: (factor: number) => void;
    setProjection: (mode: 'perspective' | 'orthographic') => void;
    setNavMode: (mode: 'orbit' | 'pan') => void;
    clearMeasurement: () => void;
    requestRender: () => void;
  } | null>(null);

  useImperativeHandle(
    controllerRef,
    () => ({
      applyCameraPreset: (preset) => sceneApiRef.current?.applyCameraPreset(preset),
      resetCamera: () => sceneApiRef.current?.applyCameraPreset('iso'),
      zoomBy: (factor) => sceneApiRef.current?.zoomBy(factor),
      setProjection: (mode) => sceneApiRef.current?.setProjection(mode),
      setNavMode: (mode) => sceneApiRef.current?.setNavMode(mode),
      clearMeasurement: () => sceneApiRef.current?.clearMeasurement(),
    }),
    []
  );

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const width = Math.max(320, container.clientWidth);
    const height = Math.max(240, container.clientHeight);
    const aspect = width / height;

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: true,
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;
    renderer.localClippingEnabled = true;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const canvas = renderer.domElement;
    canvas.style.display = 'block';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    container.appendChild(canvas);
    canvasRef.current = canvas;

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setWebglLost(true);
    };
    const onContextRestored = () => setWebglLost(false);
    canvas.addEventListener('webglcontextlost', onContextLost);
    canvas.addEventListener('webglcontextrestored', onContextRestored);

    const scene = new THREE.Scene();
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmremGenerator.dispose();

    const perspCamera = new THREE.PerspectiveCamera(42, aspect, 0.1, 160);
    perspCamera.position.set(8.5, 6.2, 9.2);

    const orthoFrustum = 9.5;
    const orthoCamera = new THREE.OrthographicCamera(
      (-orthoFrustum * aspect) / 2,
      (orthoFrustum * aspect) / 2,
      orthoFrustum / 2,
      -orthoFrustum / 2,
      -40,
      160
    );
    orthoCamera.position.copy(perspCamera.position);

    let activeCamera: THREE.PerspectiveCamera | THREE.OrthographicCamera = perspCamera;

    const perspControls = new OrbitControls(perspCamera, canvas);
    perspControls.enableDamping = !isSoftwareGl;
    perspControls.dampingFactor = 0.08;
    perspControls.maxPolarAngle = Math.PI / 2 - 0.03;
    perspControls.minDistance = 2.0;
    perspControls.maxDistance = 36;
    perspControls.target.set(0, 1.2, 0);

    const orthoControls = new OrbitControls(orthoCamera, canvas);
    orthoControls.enableDamping = !isSoftwareGl;
    orthoControls.dampingFactor = 0.08;
    orthoControls.maxPolarAngle = Math.PI / 2 - 0.03;
    orthoControls.minZoom = 0.35;
    orthoControls.maxZoom = 4.0;
    orthoControls.target.set(0, 1.2, 0);
    orthoControls.enabled = false;

    let activeControls: OrbitControls = perspControls;

    // Three-point + solar lighting rig
    const hemiLight = new THREE.HemisphereLight(0xdce8f5, 0x8d887e, 0.75);
    scene.add(hemiLight);

    const sunLight = new THREE.DirectionalLight(0xfff1d6, 2.2);
    sunLight.castShadow = !isSoftwareGl;
    sunLight.shadow.mapSize.set(1024, 1024);
    sunLight.shadow.camera.near = 0.5;
    sunLight.shadow.camera.far = 45;
    sunLight.shadow.camera.left = -9;
    sunLight.shadow.camera.right = 9;
    sunLight.shadow.camera.top = 9;
    sunLight.shadow.camera.bottom = -9;
    sunLight.shadow.bias = -0.0005;
    sunLight.shadow.normalBias = 0.02;
    scene.add(sunLight);
    scene.add(sunLight.target);

    const fillLight = new THREE.DirectionalLight(0xbcd3eb, 0.58);
    fillLight.position.set(-8, 6, -7);
    scene.add(fillLight);

    const gridHelper = new THREE.GridHelper(28, 28, 0xb8bcba, 0xdfe2df);
    gridHelper.position.y = -0.01;
    scene.add(gridHelper);

    const axesHelper = new THREE.AxesHelper(2.4);
    axesHelper.position.set(-4.5, 0.02, -4.5);
    scene.add(axesHelper);

    const groundPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(24, 24),
      new THREE.MeshBasicMaterial({
        color: 0x000000,
        transparent: true,
        opacity: 0.04,
        depthWrite: false,
      })
    );
    groundPlane.rotation.x = -Math.PI / 2;
    groundPlane.position.y = -0.02;
    groundPlane.receiveShadow = true;
    scene.add(groundPlane);

    const archGroup = new THREE.Group();
    scene.add(archGroup);

    const gizmoGroup = new THREE.Group();
    scene.add(gizmoGroup);

    const measureGroup = new THREE.Group();
    scene.add(measureGroup);

    const compassGroup = new THREE.Group();
    scene.add(compassGroup);

    const sunOrb = new THREE.Mesh(
      new THREE.SphereGeometry(0.32, 20, 16),
      new THREE.MeshBasicMaterial({ color: 0xf59e0b })
    );
    scene.add(sunOrb);

    const sunRayGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, 5, 5),
    ]);
    const sunRayLine = new THREE.Line(
      sunRayGeo,
      new THREE.LineBasicMaterial({ color: 0xf59e0b })
    );
    scene.add(sunRayLine);

    const particleCount = 48;
    const particlePositions = new Float32Array(particleCount * 3);
    const particleGeo = new THREE.BufferGeometry();
    particleGeo.setAttribute('position', new THREE.BufferAttribute(particlePositions, 3));
    const particleMat = new THREE.PointsMaterial({
      color: 0x06b6d4,
      size: 0.14,
      transparent: true,
      opacity: 0.9,
    });
    const windParticles = new THREE.Points(particleGeo, particleMat);
    scene.add(windParticles);

    const sectionClipPlane = new THREE.Plane(new THREE.Vector3(-1, 0, 0), 100);
    let selectableMeshes: THREE.Object3D[] = [];
    let handleMeshes: THREE.Mesh[] = [];
    let measurePoints3D: THREE.Vector3[] = [];
    let selectedWorldAnchor: THREE.Vector3 | null = null;

    const projectWorldToCanvas = (worldPt: THREE.Vector3): { x: number; y: number } | null => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;
      const v = worldPt.clone().project(activeCamera);
      if (v.z > 1 || v.z < -1) return null;
      return {
        x: ((v.x + 1) / 2) * rect.width,
        y: (-(v.y - 1) / 2) * rect.height,
      };
    };

    const syncOverlayProjections = () => {
      const st = liveRef.current;
      const sel = st.selectedElement;
      const room = st.activeProject.room;

      // Project handle hints for accessibility/testing & hover cues
      const nextHints: ProjectedHandleHint[] = [];
      for (const hm of handleMeshes) {
        const meta = hm.userData.gizmoMeta as HandleMeta | undefined;
        if (!meta) continue;
        const scr = projectWorldToCanvas(meta.worldPos);
        if (!scr) continue;
        const id =
          'windowId' in meta.action
            ? `${meta.action.kind}:${meta.action.windowId}`
            : 'side' in meta.action
              ? `${meta.action.kind}:${meta.action.side}`
              : meta.action.kind;
        nextHints.push({ id, label: meta.label, x: Math.round(scr.x), y: Math.round(scr.y) });
      }
      setHandleHints(nextHints);

      if (!sel || !selectedWorldAnchor) {
        setDimBadge(null);
        return;
      }

      const scr = projectWorldToCanvas(selectedWorldAnchor);
      if (!scr) {
        setDimBadge(null);
        return;
      }

      let title = '';
      let detail = '';
      if (sel.kind === 'window') {
        const w = room.windows.find((x) => x.id === sel.id);
        if (w) {
          title = w.name;
          detail = `W ${w.widthMm} · H ${w.heightMm} · Sill ${w.sillHeightMm} mm · Open ${w.openPercentage}%`;
        }
      } else if (sel.kind === 'overhang') {
        const w = room.windows.find((x) => x.id === sel.id);
        if (w) {
          title = `${w.name} Overhang`;
          const totalW = w.widthMm + w.overhangWidthExtensionMm * 2;
          detail = `Proj ${w.overhangDepthMm} · W ${totalW} · Thk ${w.overhangThicknessMm ?? 80} mm`;
        }
      } else if (sel.kind === 'wall') {
        const len = getWallLengthMm(room, sel.side);
        title = `${sel.side.toUpperCase()} Wall`;
        detail = `Span ${len} · H ${room.ceilingHeightMm} · T ${room.wallThicknessMm} mm`;
      } else if (sel.kind === 'room') {
        title = 'Room Enclosure';
        detail = `${room.lengthMm} × ${room.widthMm} × ${room.ceilingHeightMm} mm · ${room.orientationDeg}°`;
      } else if (sel.kind === 'door') {
        const d = room.doors.find((x) => x.id === sel.id);
        if (d) {
          title = d.name;
          detail = `W ${d.widthMm} · H ${d.heightMm} mm · Open ${d.openPercentage}%`;
        }
      }

      if (title) {
        setDimBadge({
          x: Math.max(125, Math.min(canvas.clientWidth - 125, scr.x)),
          y: Math.max(58, Math.min(canvas.clientHeight - 40, scr.y - 26)),
          title,
          detail,
        });
      } else {
        setDimBadge(null);
      }
    };

    const disposeGroup = (grp: THREE.Group) => {
      while (grp.children.length > 0) {
        const child = grp.children[0];
        grp.remove(child);
        child.traverse((obj) => {
          if ((obj as THREE.Mesh).geometry) (obj as THREE.Mesh).geometry.dispose();
          const mat = (obj as THREE.Mesh).material;
          if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
          else if (mat) mat.dispose();
        });
      }
    };

    const updateMeasureVisuals = () => {
      disposeGroup(measureGroup);
      if (measurePoints3D.length === 0) {
        setMeasureDistanceM(null);
        liveRef.current.onMeasureDistanceChange?.(null);
        return;
      }
      const pinGeo = new THREE.SphereGeometry(0.08, 12, 10);
      const pinMat = new THREE.MeshBasicMaterial({ color: 0x0284c7 });
      for (const pt of measurePoints3D) {
        const pin = new THREE.Mesh(pinGeo, pinMat);
        pin.position.copy(pt);
        measureGroup.add(pin);
      }
      if (measurePoints3D.length === 2) {
        const lineGeo = new THREE.BufferGeometry().setFromPoints(measurePoints3D);
        const lineMat = new THREE.LineBasicMaterial({ color: 0x0284c7 });
        measureGroup.add(new THREE.Line(lineGeo, lineMat));
        const d = measurePoints3D[0].distanceTo(measurePoints3D[1]);
        setMeasureDistanceM(d);
        liveRef.current.onMeasureDistanceChange?.(d);
      } else {
        setMeasureDistanceM(null);
        liveRef.current.onMeasureDistanceChange?.(null);
      }
    };

    const buildWallWithOpenings = (
      wallLenM: number,
      heightM: number,
      thickM: number,
      openings: Array<{ startM: number; endM: number; bottomM: number; topM: number }>,
      mat: THREE.Material
    ) => {
      const shape = new THREE.Shape();
      shape.moveTo(0, 0);
      shape.lineTo(wallLenM, 0);
      shape.lineTo(wallLenM, heightM);
      shape.lineTo(0, heightM);
      shape.closePath();

      for (const op of openings) {
        const hole = new THREE.Path();
        const x1 = Math.max(0.05, Math.min(wallLenM - 0.1, op.startM));
        const x2 = Math.max(x1 + 0.05, Math.min(wallLenM - 0.05, op.endM));
        const y1 = Math.max(0.0, op.bottomM);
        const y2 = Math.min(heightM - 0.05, op.topM);
        hole.moveTo(x1, y1);
        hole.lineTo(x2, y1);
        hole.lineTo(x2, y2);
        hole.lineTo(x1, y2);
        hole.closePath();
        shape.holes.push(hole);
      }

      const geo = new THREE.ExtrudeGeometry(shape, {
        depth: thickM,
        bevelEnabled: false,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.castShadow = !isSoftwareGl;
      mesh.receiveShadow = true;
      return mesh;
    };

    const addGizmoHandle = (
      meta: HandleMeta,
      colorHex: number,
      shapeKind: 'sphere' | 'box' | 'cone' = 'sphere',
      size = 0.13
    ) => {
      const geo =
        shapeKind === 'box'
          ? new THREE.BoxGeometry(size * 1.45, size * 1.45, size * 1.45)
          : shapeKind === 'cone'
            ? new THREE.ConeGeometry(size * 0.9, size * 2.1, 12)
            : new THREE.SphereGeometry(size, 14, 12);
      const mat = new THREE.MeshBasicMaterial({
        color: colorHex,
        depthTest: false,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.copy(meta.worldPos);
      mesh.renderOrder = 10;
      mesh.userData.gizmoMeta = meta;
      gizmoGroup.add(mesh);
      handleMeshes.push(mesh);

      if (shapeKind === 'box') {
        const ringGeo = new THREE.EdgesGeometry(geo, 20);
        const ring = new THREE.LineSegments(
          ringGeo,
          new THREE.LineBasicMaterial({ color: 0xffffff, depthTest: false })
        );
        ring.renderOrder = 11;
        mesh.add(ring);
      } else {
        const halo = new THREE.Mesh(
          shapeKind === 'cone'
            ? new THREE.ConeGeometry(size * 1.15, size * 2.35, 16)
            : new THREE.SphereGeometry(size * 1.24, 18, 14),
          new THREE.MeshBasicMaterial({
            color: 0xffffff,
            transparent: true,
            opacity: 0.35,
            side: THREE.BackSide,
            depthTest: false,
          })
        );
        halo.renderOrder = 9;
        mesh.add(halo);
      }
      return mesh;
    };

    const rebuildRoom = () => {
      const state = liveRef.current;
      const {
        activeProject: proj,
        activeModule: mod,
        selectedElement: sel,
        theme: curTheme,
        materialsById: mats,
        displayMode: dMode,
      } = state;
      const { room, layers, sectionCut } = proj;

      const isWireframe = dMode === 'wireframe';
      const isShaded = dMode === 'shaded';
      const wallsVisible = layers.wallsVisible ?? true;
      const windowsVisible = layers.windowsVisible ?? true;
      const doorsVisible = layers.doorsVisible ?? true;
      const partitionsVisible = layers.partitionsVisible ?? true;

      const bgHex = curTheme === 'dark' ? 0x111315 : 0xf4f5f2;
      scene.background = new THREE.Color(bgHex);
      scene.fog = isWireframe ? null : new THREE.FogExp2(bgHex, 0.015);
      scene.environment = isShaded || isWireframe ? null : envTex;
      hemiLight.intensity = isShaded ? 0.95 : 0.72;
      gridHelper.visible = layers.grid;
      axesHelper.visible = Boolean(layers.axesHelper);

      const L = Math.max(1.5, room.lengthMm / 1000);
      const W = Math.max(1.5, room.widthMm / 1000);
      const H = Math.max(1.8, room.ceilingHeightMm / 1000);
      const T = Math.max(0.08, room.wallThicknessMm / 1000);
      const roofT = (room.roofThicknessMm ?? 220) / 1000;

      // Keep sun shadow frustum scaled tightly around building
      const shadowBound = Math.max(L, W, H) * 1.35 + 2.5;
      sunLight.shadow.camera.left = -shadowBound;
      sunLight.shadow.camera.right = shadowBound;
      sunLight.shadow.camera.top = shadowBound;
      sunLight.shadow.camera.bottom = -shadowBound;
      sunLight.shadow.camera.updateProjectionMatrix();

      // Section Cut Clipping Plane in 3D
      const clipEnabled = Boolean(sectionCut?.enableIn3D);
      const activePlanes: THREE.Plane[] = [];
      if (clipEnabled) {
        const pct = Math.max(10, Math.min(90, sectionCut.positionPct)) / 100;
        const flipSign = sectionCut.flipDirection ? 1 : -1;
        if (sectionCut.axis === 'ns') {
          const cutX = -L / 2 + L * pct;
          sectionClipPlane.set(new THREE.Vector3(flipSign, 0, 0), -flipSign * cutX);
        } else {
          const cutZ = -W / 2 + W * pct;
          sectionClipPlane.set(new THREE.Vector3(0, 0, flipSign), -flipSign * cutZ);
        }
        activePlanes.push(sectionClipPlane);
      }

      disposeGroup(archGroup);
      disposeGroup(gizmoGroup);
      disposeGroup(compassGroup);
      selectableMeshes = [];
      handleMeshes = [];
      selectedWorldAnchor = null;

      // True North Compass Ring
      const compassRadius = Math.max(L, W) * 0.72 + 1.0;
      if (layers.compass) {
        const ringGeo = new THREE.RingGeometry(compassRadius - 0.025, compassRadius, 64);
        const ringMat = new THREE.MeshBasicMaterial({
          color: curTheme === 'dark' ? 0x525860 : 0x9ca3af,
          side: THREE.DoubleSide,
        });
        const ring = new THREE.Mesh(ringGeo, ringMat);
        ring.rotation.x = -Math.PI / 2;
        ring.position.y = 0.005;
        compassGroup.add(ring);

        const northRad = (-room.orientationDeg * Math.PI) / 180;
        const nx = Math.sin(northRad) * compassRadius;
        const nz = -Math.cos(northRad) * compassRadius;
        const coneGeo = new THREE.ConeGeometry(0.16, 0.42, 4);
        const coneMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
        const northCone = new THREE.Mesh(coneGeo, coneMat);
        northCone.position.set(nx, 0.06, nz);
        northCone.rotation.x = -Math.PI / 2;
        northCone.rotation.z = -northRad;
        compassGroup.add(northCone);
      }

      const wallMatSpec = mats[room.wallMaterialId];
      const floorMatSpec = mats[room.floorMaterialId];
      const roofMatSpec = mats[room.roofMaterialId];

      const makeArchMat = (
        baseHex: string | number,
        isSelected = false,
        isThermalTint = false
      ) => {
        if (isWireframe) {
          return new THREE.MeshBasicMaterial({
            color: isSelected ? 0x0284c7 : curTheme === 'dark' ? 0xcbd5e1 : 0x334155,
            wireframe: true,
            transparent: true,
            opacity: isSelected ? 0.95 : 0.45,
            clippingPlanes: activePlanes,
          });
        }
        if (isShaded) {
          return new THREE.MeshLambertMaterial({
            color: isSelected
              ? 0x0284c7
              : isThermalTint
                ? baseHex
                : curTheme === 'dark'
                  ? 0x646b73
                  : 0xd8d6d0,
            clippingPlanes: activePlanes,
            side: clipEnabled ? THREE.DoubleSide : THREE.FrontSide,
          });
        }
        return new THREE.MeshStandardMaterial({
          color: isSelected ? '#0284C7' : baseHex,
          roughness: 0.78,
          metalness: 0.04,
          transparent: isThermalTint && !isSelected,
          opacity: isThermalTint && !isSelected ? 0.88 : 1,
          clippingPlanes: activePlanes,
          clipShadows: true,
          side: clipEnabled ? THREE.DoubleSide : THREE.FrontSide,
        });
      };

      const floorColor = floorMatSpec?.colorHex || '#B59B78';
      const floorMesh = new THREE.Mesh(
        new THREE.BoxGeometry(L + T * 2, 0.14, W + T * 2),
        makeArchMat(isShaded ? (curTheme === 'dark' ? '#474c52' : '#ccc9c2') : floorColor, sel?.kind === 'room')
      );
      floorMesh.position.set(0, -0.07, 0);
      floorMesh.receiveShadow = true;
      floorMesh.userData.selectTarget = { kind: 'room' } as SelectedElement;
      archGroup.add(floorMesh);
      selectableMeshes.push(floorMesh);

      const edgeMat = new THREE.LineBasicMaterial({
        color: isWireframe
          ? curTheme === 'dark'
            ? 0xe2e8f0
            : 0x1e293b
          : curTheme === 'dark'
            ? 0x525860
            : 0x3a3e44,
        transparent: true,
        opacity: isWireframe ? 0.85 : isShaded ? 0.65 : 0.42,
        clippingPlanes: activePlanes,
      });

      const addEdges = (mesh: THREE.Mesh) => {
        const edges = new THREE.EdgesGeometry(mesh.geometry, 25);
        const line = new THREE.LineSegments(edges, edgeMat);
        line.position.copy(mesh.position);
        line.rotation.copy(mesh.rotation);
        archGroup.add(line);
      };

      addEdges(floorMesh);

      // Roof Slab
      if (layers.roofVisible) {
        const roofHex = roofMatSpec?.colorHex || '#6E7278';
        const roofMesh = new THREE.Mesh(
          new THREE.BoxGeometry(L + T * 2 + 0.16, roofT, W + T * 2 + 0.16),
          makeArchMat(roofHex, false, mod === 'thermal' && layers.thermalOverlay)
        );
        roofMesh.position.set(0, H + roofT / 2, 0);
        roofMesh.castShadow = !isSoftwareGl;
        roofMesh.receiveShadow = true;
        archGroup.add(roofMesh);
        addEdges(roofMesh);
      }

      const gatherOpenings = (side: WallSide, extraOffsetM = 0) => {
        const list: Array<{ startM: number; endM: number; bottomM: number; topM: number }> = [];
        for (const w of room.windows) {
          if (w.wall !== side) continue;
          list.push({
            startM: w.offsetMm / 1000 + extraOffsetM,
            endM: (w.offsetMm + w.widthMm) / 1000 + extraOffsetM,
            bottomM: w.sillHeightMm / 1000,
            topM: (w.sillHeightMm + w.heightMm) / 1000,
          });
        }
        for (const d of room.doors) {
          if (d.wall !== side) continue;
          list.push({
            startM: d.offsetMm / 1000 + extraOffsetM,
            endM: (d.offsetMm + d.widthMm) / 1000 + extraOffsetM,
            bottomM: 0,
            topM: d.heightMm / 1000,
          });
        }
        return list;
      };

      const makeWallMat = (side: WallSide) => {
        const isSel = sel?.kind === 'wall' && sel.side === side;
        const thermalTint = mod === 'thermal' && layers.thermalOverlay;
        const baseColor = thermalTint
          ? state.thermalResult.deltaTC >= 0
            ? '#F97316'
            : '#3B82F6'
          : wallMatSpec?.colorHex || '#C9C4BA';
        return makeArchMat(baseColor, isSel, thermalTint);
      };

      const addWallMesh = (mesh: THREE.Mesh, side: WallSide) => {
        mesh.userData.selectTarget = { kind: 'wall', side } as SelectedElement;
        archGroup.add(mesh);
        selectableMeshes.push(mesh);
        addEdges(mesh);
      };

      if (wallsVisible) {
        const northMesh = buildWallWithOpenings(L + T * 2, H, T, gatherOpenings('north', T), makeWallMat('north'));
        northMesh.position.set(-L / 2 - T, 0, -W / 2 - T);
        addWallMesh(northMesh, 'north');

        const southMesh = buildWallWithOpenings(L + T * 2, H, T, gatherOpenings('south', T), makeWallMat('south'));
        southMesh.position.set(-L / 2 - T, 0, W / 2);
        addWallMesh(southMesh, 'south');

        const westMesh = buildWallWithOpenings(W, H, T, gatherOpenings('west', 0), makeWallMat('west'));
        westMesh.rotation.y = -Math.PI / 2;
        westMesh.position.set(-L / 2, 0, -W / 2);
        addWallMesh(westMesh, 'west');

        const eastMesh = buildWallWithOpenings(W, H, T, gatherOpenings('east', 0), makeWallMat('east'));
        eastMesh.rotation.y = -Math.PI / 2;
        eastMesh.position.set(L / 2 + T, 0, -W / 2);
        addWallMesh(eastMesh, 'east');
      }

      // Interior Partition Walls
      if (partitionsVisible) {
        for (const p of room.partitions || []) {
          const pLenM = Math.max(0.1, Math.hypot(p.x2Mm - p.x1Mm, p.y2Mm - p.y1Mm) / 1000);
          const pHeightM = p.heightMm / 1000;
          const pThickM = p.thicknessMm / 1000;
          const isSel = sel?.kind === 'partition' && sel.id === p.id;
          const pMatSpec = mats[p.materialId];
          const pMesh = new THREE.Mesh(
            new THREE.BoxGeometry(pLenM, pHeightM, pThickM),
            makeArchMat(pMatSpec?.colorHex || '#E5E7EB', isSel)
          );
          const cxM = (p.x1Mm + p.x2Mm) / 2000 - L / 2;
          const czM = (p.y1Mm + p.y2Mm) / 2000 - W / 2;
          const angle = -Math.atan2(p.y2Mm - p.y1Mm, p.x2Mm - p.x1Mm);
          pMesh.position.set(cxM, pHeightM / 2, czM);
          pMesh.rotation.y = angle;
          pMesh.castShadow = !isSoftwareGl;
          pMesh.receiveShadow = true;
          pMesh.userData.selectTarget = { kind: 'partition', id: p.id } as SelectedElement;
          archGroup.add(pMesh);
          selectableMeshes.push(pMesh);
          addEdges(pMesh);
        }
      }

      // Windows & Clickable Overhangs
      if (windowsVisible) {
        const defaultFrameMat = isWireframe
          ? new THREE.MeshBasicMaterial({ color: 0x334155, wireframe: true, clippingPlanes: activePlanes })
          : new THREE.MeshStandardMaterial({
              color: 0x2a2e33,
              roughness: isShaded ? 0.9 : 0.42,
              metalness: isShaded ? 0 : 0.65,
              clippingPlanes: activePlanes,
            });
        const selFrameMat = new THREE.MeshStandardMaterial({
          color: 0x0284c7,
          roughness: 0.35,
          metalness: 0.4,
          clippingPlanes: activePlanes,
        });

        for (const win of room.windows) {
          const winGroup = new THREE.Group();
          const isWinSel = sel?.kind === 'window' && sel.id === win.id;
          const isOhSel = sel?.kind === 'overhang' && sel.id === win.id;
          const fMat = isWinSel ? selFrameMat : defaultFrameMat;

          const ww = win.widthMm / 1000;
          const wh = win.heightMm / 1000;
          const sill = win.sillHeightMm / 1000;
          const ft = Math.max(0.02, Math.min(0.14, (win.frameThicknessMm ?? 55) / 1000));

          const ohD = Math.max(0, win.overhangDepthMm / 1000);
          const ohExt = (win.overhangWidthExtensionMm ?? 0) / 1000;
          const ohThick = Math.max(0.03, (win.overhangThicknessMm ?? 80) / 1000);
          const ohHeightOff = (win.overhangHeightOffsetMm ?? 30) / 1000;
          const ohOffset = (win.overhangOffsetMm ?? 0) / 1000;

          const glassSpec = mats[win.materialId];
          const glassHex = glassSpec?.colorHex || '#9AC6D6';
          const glassMat = isWireframe
            ? new THREE.MeshBasicMaterial({
                color: isWinSel ? 0x0284c7 : 0x38bdf8,
                wireframe: true,
                transparent: true,
                opacity: 0.65,
                clippingPlanes: activePlanes,
              })
            : isShaded || isSoftwareGl
              ? new THREE.MeshBasicMaterial({
                  color: glassHex,
                  transparent: true,
                  opacity: isWinSel ? 0.46 : 0.32,
                  depthWrite: false,
                  clippingPlanes: activePlanes,
                })
              : new THREE.MeshPhysicalMaterial({
                  color: glassHex,
                  roughness: 0.08,
                  metalness: 0.05,
                  transmission: Math.max(0.35, Math.min(0.85, glassSpec?.visibleTransmittance ?? 0.72)),
                  transparent: true,
                  opacity: 0.85,
                  depthWrite: false,
                  clippingPlanes: activePlanes,
                });

          // Operable sliding/vent leaf proportional to openPercentage
          const openScale = Math.max(0.12, 1 - (win.openPercentage / 100) * 0.75);
          const innerW = Math.max(0.1, ww - ft * 2);
          const innerH = Math.max(0.1, wh - ft * 2);
          const pane = new THREE.Mesh(new THREE.BoxGeometry(innerW * openScale, innerH, 0.028), glassMat);
          pane.position.set(-innerW * (1 - openScale) * 0.5, sill + wh / 2, 0);
          pane.userData.selectTarget = { kind: 'window', id: win.id } as SelectedElement;
          winGroup.add(pane);
          selectableMeshes.push(pane);

          // Four-sided perimeter frame scaled to frameThicknessMm
          const frameDepth = T + 0.035;
          const sillBar = new THREE.Mesh(new THREE.BoxGeometry(ww + 0.02, ft, frameDepth), fMat);
          sillBar.position.set(0, sill + ft / 2, 0);
          sillBar.userData.selectTarget = { kind: 'window', id: win.id } as SelectedElement;
          winGroup.add(sillBar);
          selectableMeshes.push(sillBar);

          const headBar = new THREE.Mesh(new THREE.BoxGeometry(ww + 0.02, ft, frameDepth), fMat);
          headBar.position.set(0, sill + wh - ft / 2, 0);
          headBar.userData.selectTarget = { kind: 'window', id: win.id } as SelectedElement;
          winGroup.add(headBar);
          selectableMeshes.push(headBar);

          const leftJamb = new THREE.Mesh(new THREE.BoxGeometry(ft, Math.max(0.05, wh - ft * 2), frameDepth), fMat);
          leftJamb.position.set(-ww / 2 + ft / 2, sill + wh / 2, 0);
          leftJamb.userData.selectTarget = { kind: 'window', id: win.id } as SelectedElement;
          winGroup.add(leftJamb);
          selectableMeshes.push(leftJamb);

          const rightJamb = new THREE.Mesh(new THREE.BoxGeometry(ft, Math.max(0.05, wh - ft * 2), frameDepth), fMat);
          rightJamb.position.set(ww / 2 - ft / 2, sill + wh / 2, 0);
          rightJamb.userData.selectTarget = { kind: 'window', id: win.id } as SelectedElement;
          winGroup.add(rightJamb);
          selectableMeshes.push(rightJamb);

          // Exterior Overhang — independently selectable!
          if (ohD > 0.01) {
            const ohSpec = mats[win.overhangMaterialId || 'mat_timber_clt'];
            const ohMat = makeArchMat(ohSpec?.colorHex || '#8C6239', isOhSel);
            const ohW = Math.max(0.2, ww + ohExt * 2);
            const ohMesh = new THREE.Mesh(new THREE.BoxGeometry(ohW, ohThick, ohD), ohMat);
            const ohCenterY = sill + wh + ohHeightOff + ohThick / 2;
            const ohCenterZ = T / 2 + ohD / 2;
            ohMesh.position.set(ohOffset, ohCenterY, ohCenterZ);
            ohMesh.castShadow = !isSoftwareGl;
            ohMesh.receiveShadow = true;
            ohMesh.userData.selectTarget = { kind: 'overhang', id: win.id } as SelectedElement;
            winGroup.add(ohMesh);
            selectableMeshes.push(ohMesh);

            const ohEdge = new THREE.LineSegments(new THREE.EdgesGeometry(ohMesh.geometry, 25), edgeMat);
            ohEdge.position.copy(ohMesh.position);
            winGroup.add(ohEdge);
          }

          const span = getOpeningSpanMm(room, win);
          const cxM = span.cx / 1000 - L / 2;
          const czM = span.cy / 1000 - W / 2;
          if (win.wall === 'south') {
            winGroup.position.set(cxM, 0, W / 2 + T / 2);
          } else if (win.wall === 'north') {
            winGroup.position.set(cxM, 0, -W / 2 - T / 2);
            winGroup.rotation.y = Math.PI;
          } else if (win.wall === 'east') {
            winGroup.position.set(L / 2 + T / 2, 0, czM);
            winGroup.rotation.y = Math.PI / 2;
          } else {
            winGroup.position.set(-L / 2 - T / 2, 0, czM);
            winGroup.rotation.y = -Math.PI / 2;
          }
          archGroup.add(winGroup);
          winGroup.updateMatrixWorld(true);

          // Build 3D Direct Manipulation Gizmos for selected Window or Overhang
          const basis = getWallBasisVectors(win.wall);
          const alongSign = win.wall === 'north' || win.wall === 'east' ? -1 : 1;
          const localToWorld = (lx: number, ly: number, lz: number) =>
            new THREE.Vector3(lx, ly, lz).applyMatrix4(winGroup.matrixWorld);

          if (isWinSel) {
            selectedWorldAnchor = localToWorld(0, sill + wh + 0.15, T / 2 + 0.1);

            // Center move handle (drag along wall + vertical sill)
            addGizmoHandle(
              {
                action: { kind: 'win_move', windowId: win.id },
                label: 'Move window',
                worldPos: localToWorld(0, sill + wh / 2, T / 2 + 0.12),
                uAxisWorld: basis.along.clone(),
                vAxisWorld: basis.up.clone(),
                planeNormalWorld: basis.outward.clone(),
              },
              0x0284c7,
              'box',
              0.12
            );

            // Left & Right width resize handles
            addGizmoHandle(
              {
                action: { kind: 'win_width_start', windowId: win.id },
                label: 'Resize width (start)',
                worldPos: localToWorld(-alongSign * (ww / 2), sill + wh / 2, T / 2 + 0.12),
                uAxisWorld: basis.along.clone(),
                planeNormalWorld: basis.outward.clone(),
              },
              0x0ea5e9,
              'sphere',
              0.11
            );

            addGizmoHandle(
              {
                action: { kind: 'win_width_end', windowId: win.id },
                label: 'Resize width (end)',
                worldPos: localToWorld(alongSign * (ww / 2), sill + wh / 2, T / 2 + 0.12),
                uAxisWorld: basis.along.clone(),
                planeNormalWorld: basis.outward.clone(),
              },
              0x0ea5e9,
              'sphere',
              0.11
            );

            // Top height & Bottom sill handles
            addGizmoHandle(
              {
                action: { kind: 'win_height_top', windowId: win.id },
                label: 'Resize height',
                worldPos: localToWorld(0, sill + wh, T / 2 + 0.12),
                vAxisWorld: basis.up.clone(),
                planeNormalWorld: basis.outward.clone(),
              },
              0x0ea5e9,
              'sphere',
              0.11
            );

            addGizmoHandle(
              {
                action: { kind: 'win_sill_bottom', windowId: win.id },
                label: 'Adjust sill height',
                worldPos: localToWorld(0, sill, T / 2 + 0.12),
                vAxisWorld: basis.up.clone(),
                planeNormalWorld: basis.outward.clone(),
              },
              0x0ea5e9,
              'sphere',
              0.11
            );

            // Quick overhang projection handle when window is selected
            if (ohD > 0.01) {
              addGizmoHandle(
                {
                  action: { kind: 'oh_depth', windowId: win.id },
                  label: 'Extend/retract overhang',
                  worldPos: localToWorld(ohOffset, sill + wh + ohHeightOff + ohThick / 2, T / 2 + ohD + 0.1),
                  uAxisWorld: basis.outward.clone(),
                  planeNormalWorld: new THREE.Vector3(0, 1, 0),
                },
                0xf59e0b,
                'cone',
                0.11
              );
            }
          } else if (isOhSel) {
            const ohCenterY = sill + wh + ohHeightOff + ohThick / 2;
            const ohW = Math.max(0.2, ww + ohExt * 2);
            selectedWorldAnchor = localToWorld(ohOffset, ohCenterY + 0.18, T / 2 + ohD / 2);

            // Depth/Projection handle
            addGizmoHandle(
              {
                action: { kind: 'oh_depth', windowId: win.id },
                label: 'Overhang projection',
                worldPos: localToWorld(ohOffset, ohCenterY, T / 2 + ohD + 0.12),
                uAxisWorld: basis.outward.clone(),
                planeNormalWorld: new THREE.Vector3(0, 1, 0),
              },
              0xf59e0b,
              'cone',
              0.13
            );

            // Width extension handle
            addGizmoHandle(
              {
                action: { kind: 'oh_width', windowId: win.id },
                label: 'Overhang width',
                worldPos: localToWorld(ohOffset + alongSign * (ohW / 2), ohCenterY, T / 2 + ohD / 2),
                uAxisWorld: basis.along.clone().multiplyScalar(alongSign),
                planeNormalWorld: new THREE.Vector3(0, 1, 0),
              },
              0x0ea5e9,
              'sphere',
              0.11
            );

            // Vertical height offset handle
            addGizmoHandle(
              {
                action: { kind: 'oh_height', windowId: win.id },
                label: 'Overhang height offset',
                worldPos: localToWorld(ohOffset, ohCenterY + ohThick / 2 + 0.14, T / 2 + ohD / 2),
                vAxisWorld: basis.up.clone(),
                planeNormalWorld: basis.outward.clone(),
              },
              0x0ea5e9,
              'sphere',
              0.11
            );

            // Lateral position handle
            addGizmoHandle(
              {
                action: { kind: 'oh_offset', windowId: win.id },
                label: 'Overhang lateral position',
                worldPos: localToWorld(ohOffset, ohCenterY, T / 2 + ohD * 0.45),
                uAxisWorld: basis.along.clone(),
                planeNormalWorld: new THREE.Vector3(0, 1, 0),
              },
              0x0284c7,
              'box',
              0.11
            );
          }
        }
      }

      // Doors
      if (doorsVisible) {
        for (const door of room.doors) {
          const doorGrp = new THREE.Group();
          const isSel = sel?.kind === 'door' && sel.id === door.id;
          const doorMat = makeArchMat(0xa47b4f, isSel);
          const dw = door.widthMm / 1000;
          const dh = door.heightMm / 1000;
          const leaf = new THREE.Mesh(new THREE.BoxGeometry(dw, dh, 0.045), doorMat);
          leaf.geometry.translate(dw / 2, dh / 2, 0);
          leaf.rotation.y = -(door.openPercentage / 100) * (Math.PI / 2);
          leaf.position.set(-dw / 2, 0, 0);
          leaf.castShadow = !isSoftwareGl;
          leaf.userData.selectTarget = { kind: 'door', id: door.id } as SelectedElement;
          doorGrp.add(leaf);
          selectableMeshes.push(leaf);

          const span = getOpeningSpanMm(room, door);
          const cxM = span.cx / 1000 - L / 2;
          const czM = span.cy / 1000 - W / 2;
          if (door.wall === 'north') {
            doorGrp.position.set(cxM, 0, -W / 2 - T / 2);
          } else if (door.wall === 'south') {
            doorGrp.position.set(cxM, 0, W / 2 + T / 2);
            doorGrp.rotation.y = Math.PI;
          } else if (door.wall === 'east') {
            doorGrp.position.set(L / 2 + T / 2, 0, czM);
            doorGrp.rotation.y = -Math.PI / 2;
          } else {
            doorGrp.position.set(-L / 2 - T / 2, 0, czM);
            doorGrp.rotation.y = Math.PI / 2;
          }
          archGroup.add(doorGrp);

          if (isSel) {
            selectedWorldAnchor = new THREE.Vector3(cxM, dh + 0.15, czM);
          }
        }
      }

      // Gizmos for Selected Wall or Room Enclosure
      if (sel?.kind === 'wall') {
        const basis = getWallBasisVectors(sel.side);
        const wallCenter =
          sel.side === 'south'
            ? new THREE.Vector3(0, H * 0.5, W / 2 + T + 0.14)
            : sel.side === 'north'
              ? new THREE.Vector3(0, H * 0.5, -W / 2 - T - 0.14)
              : sel.side === 'east'
                ? new THREE.Vector3(L / 2 + T + 0.14, H * 0.5, 0)
                : new THREE.Vector3(-L / 2 - T - 0.14, H * 0.5, 0);

        selectedWorldAnchor = wallCenter.clone().add(new THREE.Vector3(0, H * 0.48, 0));

        addGizmoHandle(
          {
            action: { kind: 'wall_span', side: sel.side },
            label: `Pull ${sel.side} wall`,
            worldPos: wallCenter,
            uAxisWorld: basis.outward.clone(),
            planeNormalWorld: new THREE.Vector3(0, 1, 0),
          },
          0x0284c7,
          'box',
          0.14
        );

        addGizmoHandle(
          {
            action: { kind: 'room_height' },
            label: 'Ceiling height',
            worldPos: new THREE.Vector3(wallCenter.x, H + 0.12, wallCenter.z),
            vAxisWorld: new THREE.Vector3(0, 1, 0),
            planeNormalWorld: basis.outward.clone(),
          },
          0x0ea5e9,
          'cone',
          0.13
        );
      } else if (sel?.kind === 'room') {
        selectedWorldAnchor = new THREE.Vector3(0, H + 0.25, 0);

        // Room Rotation Handle on ground compass ring
        const rotRad = (room.orientationDeg * Math.PI) / 180;
        const rotPos = new THREE.Vector3(
          Math.sin(rotRad) * compassRadius,
          0.08,
          Math.cos(rotRad) * compassRadius
        );
        addGizmoHandle(
          {
            action: { kind: 'room_rotate' },
            label: 'Rotate building orientation',
            worldPos: rotPos,
            planeNormalWorld: new THREE.Vector3(0, 1, 0),
          },
          0xf59e0b,
          'sphere',
          0.17
        );

        // Ceiling height handle
        addGizmoHandle(
          {
            action: { kind: 'room_height' },
            label: 'Ceiling height',
            worldPos: new THREE.Vector3(0, H + 0.15, 0),
            vAxisWorld: new THREE.Vector3(0, 1, 0),
            planeNormalWorld: new THREE.Vector3(0, 0, 1),
          },
          0x0284c7,
          'cone',
          0.14
        );
      }

      // Live Solar Floor Penetration & Overhang Shading Overlay
      // Shown whenever layers.solarRays is enabled (not locked to activeModule === 'solar')
      if (layers.solarRays && state.solarResult.position.isDaylight) {
        for (const patch of state.solarResult.windowPatches) {
          if (patch.floorPolygonMm.length < 3) continue;
          const shape = new THREE.Shape();
          const outlinePts: THREE.Vector3[] = [];
          patch.floorPolygonMm.forEach((pt, idx) => {
            const x = pt.x / 1000 - L / 2;
            const z = pt.y / 1000 - W / 2;
            outlinePts.push(new THREE.Vector3(x, 0.025, z));
            if (idx === 0) shape.moveTo(x, -z);
            else shape.lineTo(x, -z);
          });
          shape.closePath();
          const pMesh = new THREE.Mesh(
            new THREE.ShapeGeometry(shape),
            new THREE.MeshBasicMaterial({
              color: 0xf59e0b,
              transparent: true,
              opacity: mod === 'solar' ? 0.48 : 0.32,
              side: THREE.DoubleSide,
              depthWrite: false,
              clippingPlanes: activePlanes,
            })
          );
          pMesh.rotation.x = -Math.PI / 2;
          pMesh.position.y = 0.02;
          archGroup.add(pMesh);

          const loopGeo = new THREE.BufferGeometry().setFromPoints(outlinePts);
          const loop = new THREE.LineLoop(
            loopGeo,
            new THREE.LineBasicMaterial({
              color: 0xd97706,
              transparent: true,
              opacity: 0.9,
            })
          );
          archGroup.add(loop);
        }
      }

      // Daylight Floor Heatmap Overlay
      if (mod === 'daylight' && layers.daylightHeatmap) {
        const cellW = L / state.daylightResult.cols;
        const cellD = W / state.daylightResult.rows;
        const cellGeo = new THREE.PlaneGeometry(cellW * 0.94, cellD * 0.94);
        for (const cell of state.daylightResult.cells) {
          const t = Math.min(1, cell.lux / 2500);
          const color = new THREE.Color().setHSL(0.14 - t * 0.12, 0.88, 0.55);
          const m = new THREE.Mesh(
            cellGeo,
            new THREE.MeshBasicMaterial({
              color,
              transparent: true,
              opacity: 0.35 + t * 0.4,
              depthWrite: false,
              clippingPlanes: activePlanes,
            })
          );
          m.rotation.x = -Math.PI / 2;
          m.position.set(cell.xMm / 1000 - L / 2, 0.022, cell.yMm / 1000 - W / 2);
          archGroup.add(m);
        }
      }

      // Thermal Volume Heat-Flow Arrows & Interior Air Zone Tint
      if (mod === 'thermal' && layers.thermalOverlay) {
        const isGain = state.thermalResult.netThermalBalanceW >= 0;
        const heatColor = isGain ? 0xf97316 : 0x3b82f6;
        const airBox = new THREE.Mesh(
          new THREE.BoxGeometry(L * 0.94, H * 0.85, W * 0.94),
          new THREE.MeshBasicMaterial({
            color: heatColor,
            transparent: true,
            opacity: 0.09,
            depthWrite: false,
            clippingPlanes: activePlanes,
          })
        );
        airBox.position.set(0, H * 0.45, 0);
        archGroup.add(airBox);

        const arrowMat = new THREE.MeshBasicMaterial({ color: heatColor });
        const dirSign = isGain ? -1 : 1;
        const dirs = [
          new THREE.Vector3(0, 0, dirSign),
          new THREE.Vector3(0, 0, -dirSign),
          new THREE.Vector3(dirSign, 0, 0),
          new THREE.Vector3(-dirSign, 0, 0),
        ];
        const origins = [
          new THREE.Vector3(0, H * 0.5, W / 2 + T + 0.3),
          new THREE.Vector3(0, H * 0.5, -W / 2 - T - 0.3),
          new THREE.Vector3(L / 2 + T + 0.3, H * 0.5, 0),
          new THREE.Vector3(-L / 2 - T - 0.3, H * 0.5, 0),
        ];
        origins.forEach((orig, idx) => {
          const cone = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.36, 8), arrowMat);
          cone.position.copy(orig);
          cone.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dirs[idx]);
          archGroup.add(cone);
        });
      }

      // Acoustic Source, Receiver & Reflection Lines
      if (mod === 'acoustics' && layers.acousticRays) {
        const sx = proj.acoustics.sourceXMm / 1000 - L / 2;
        const sz = proj.acoustics.sourceYMm / 1000 - W / 2;
        const rx = proj.acoustics.receiverXMm / 1000 - L / 2;
        const rz = proj.acoustics.receiverYMm / 1000 - W / 2;

        const srcMesh = new THREE.Mesh(
          new THREE.SphereGeometry(0.16, 16, 12),
          new THREE.MeshStandardMaterial({ color: 0x8b5cf6, roughness: 0.3 })
        );
        srcMesh.position.set(sx, 1.2, sz);
        srcMesh.userData.selectTarget = { kind: 'sound_source' } as SelectedElement;
        archGroup.add(srcMesh);
        selectableMeshes.push(srcMesh);

        const recMesh = new THREE.Mesh(
          new THREE.SphereGeometry(0.14, 16, 12),
          new THREE.MeshStandardMaterial({ color: 0x06b6d4, roughness: 0.3 })
        );
        recMesh.position.set(rx, 1.2, rz);
        recMesh.userData.selectTarget = { kind: 'sound_receiver' } as SelectedElement;
        archGroup.add(recMesh);
        selectableMeshes.push(recMesh);

        const lineMat = new THREE.LineBasicMaterial({ color: 0x8b5cf6 });
        for (const rp of state.acousticResult.reflectionPaths) {
          const bx = rp.bounceXMm / 1000 - L / 2;
          const bz = rp.bounceYMm / 1000 - W / 2;
          const lGeo = new THREE.BufferGeometry().setFromPoints([
            new THREE.Vector3(sx, 1.2, sz),
            new THREE.Vector3(bx, 1.2, bz),
            new THREE.Vector3(rx, 1.2, rz),
          ]);
          archGroup.add(new THREE.Line(lGeo, lineMat));
        }
      }

      // Wind 3D Streamline Tubes + Directional Arrow Cones
      if (mod === 'wind' && layers.airflowVectors) {
        const tubeMat = new THREE.MeshBasicMaterial({
          color: 0x06b6d4,
          transparent: true,
          opacity: 0.78,
        });
        const coneGeo = new THREE.ConeGeometry(0.09, 0.24, 8);
        const coneMat = new THREE.MeshBasicMaterial({ color: 0x0284c7 });

        for (const sl of state.windResult.streamlines) {
          if (sl.points.length < 2) continue;
          const pts3d = sl.points.map(
            (p) => new THREE.Vector3(p.x / 1000 - L / 2, H * 0.48, p.y / 1000 - W / 2)
          );
          const curve = new THREE.CatmullRomCurve3(pts3d);
          const radius = Math.max(0.025, Math.min(0.08, 0.025 + sl.velocityMs * 0.008));
          const tGeo = new THREE.TubeGeometry(curve, 20, radius, 8, false);
          archGroup.add(new THREE.Mesh(tGeo, tubeMat));

          const midPt = curve.getPoint(0.6);
          const tangent = curve.getTangent(0.6).normalize();
          const cone = new THREE.Mesh(coneGeo, coneMat);
          cone.position.copy(midPt);
          cone.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tangent);
          archGroup.add(cone);
        }
      }

      // Position Directional Sun Light & Sun Orb
      const altRad = (Math.max(4, state.solarResult.position.altitudeDeg) * Math.PI) / 180;
      const relAzRad =
        (((state.solarResult.position.azimuthDeg - room.orientationDeg) % 360) * Math.PI) / 180;
      const dist = 11;
      const sx = Math.sin(relAzRad) * Math.cos(altRad) * dist;
      const sy = Math.sin(altRad) * dist;
      const sz = -Math.cos(relAzRad) * Math.cos(altRad) * dist;

      sunLight.position.set(sx, sy, sz);
      sunLight.target.position.set(0, 0.8, 0);
      sunLight.target.updateMatrixWorld();
      sunLight.intensity = state.solarResult.position.isDaylight ? 2.4 : 0.25;
      sunOrb.position.set(sx * 0.75, sy * 0.75, sz * 0.75);
      sunOrb.visible = state.solarResult.position.isDaylight;
      sunRayLine.visible = layers.solarRays && state.solarResult.position.isDaylight;

      let targetX = 0;
      let targetY = 1.4;
      let targetZ = 0;
      if (room.windows[0]) {
        const wSpan = getOpeningSpanMm(room, room.windows[0]);
        targetX = wSpan.cx / 1000 - L / 2;
        targetZ = wSpan.cy / 1000 - W / 2;
        targetY = (room.windows[0].sillHeightMm + room.windows[0].heightMm * 0.5) / 1000;
      }
      sunRayGeo.setFromPoints([
        new THREE.Vector3(targetX + sx * 0.65, targetY + sy * 0.65, targetZ + sz * 0.65),
        new THREE.Vector3(targetX, targetY, targetZ),
      ]);

      windParticles.visible =
        mod === 'wind' && layers.airflowVectors && state.windResult.streamlines.length > 0;

      syncOverlayProjections();
    };

    const raycaster = new THREE.Raycaster();
    let pointerDownPos = { x: 0, y: 0 };

    type ActiveDrag = {
      meta: HandleMeta;
      plane: THREE.Plane;
      startHit: THREE.Vector3;
      origRoom: typeof liveRef.current.activeProject.room;
    } | null;

    let activeDrag: ActiveDrag = null;
    let lastHoverCheck = 0;

    const getNdc = (clientX: number, clientY: number) => {
      const rect = canvas.getBoundingClientRect();
      return new THREE.Vector2(
        ((clientX - rect.left) / rect.width) * 2 - 1,
        -((clientY - rect.top) / rect.height) * 2 + 1
      );
    };

    const buildDragPlane = (meta: HandleMeta): THREE.Plane => {
      const camDir = new THREE.Vector3();
      activeCamera.getWorldDirection(camDir);
      if (meta.action.kind === 'room_rotate') {
        return new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
      }
      if (meta.uAxisWorld && meta.vAxisWorld && meta.planeNormalWorld) {
        return new THREE.Plane().setFromNormalAndCoplanarPoint(meta.planeNormalWorld, meta.worldPos);
      }
      const axis = meta.uAxisWorld || meta.vAxisWorld || new THREE.Vector3(0, 1, 0);
      // Construct a plane containing `axis` whose normal faces the camera as squarely as possible
      const ortho = new THREE.Vector3().crossVectors(axis, camDir);
      if (ortho.lengthSq() < 1e-4) {
        const fallback = meta.planeNormalWorld || new THREE.Vector3(0, 1, 0);
        return new THREE.Plane().setFromNormalAndCoplanarPoint(fallback, meta.worldPos);
      }
      const normal = new THREE.Vector3().crossVectors(ortho, axis).normalize();
      return new THREE.Plane().setFromNormalAndCoplanarPoint(normal, meta.worldPos);
    };

    const onCanvasPointerDown = (e: PointerEvent) => {
      pointerDownPos = { x: e.clientX, y: e.clientY };

      if (liveRef.current.activeTool === 'measure' || e.button !== 0) return;

      const ndc = getNdc(e.clientX, e.clientY);
      raycaster.setFromCamera(ndc, activeCamera);

      // Prioritize gizmo handles!
      if (handleMeshes.length > 0) {
        const gizmoHits = raycaster.intersectObjects(handleMeshes, false);
        if (gizmoHits.length > 0) {
          const hitMesh = gizmoHits[0].object as THREE.Mesh;
          const meta = hitMesh.userData.gizmoMeta as HandleMeta | undefined;
          if (meta) {
            e.preventDefault();
            e.stopPropagation();
            e.stopImmediatePropagation();
            const dragPlane = buildDragPlane(meta);
            const startHit = new THREE.Vector3();
            if (raycaster.ray.intersectPlane(dragPlane, startHit)) {
              liveRef.current.snapshotHistory();
              activeControls.enabled = false;
              setIsDraggingGizmo(true);
              canvas.setPointerCapture?.(e.pointerId);
              activeDrag = {
                meta,
                plane: dragPlane,
                startHit,
                origRoom: JSON.parse(JSON.stringify(liveRef.current.activeProject.room)),
              };
            }
          }
        }
      }
    };

    const onCanvasPointerMove = (e: PointerEvent) => {
      const ndc = getNdc(e.clientX, e.clientY);
      raycaster.setFromCamera(ndc, activeCamera);

      if (activeDrag) {
        const curHit = new THREE.Vector3();
        if (!raycaster.ray.intersectPlane(activeDrag.plane, curHit)) return;
        const deltaWorld = curHit.clone().sub(activeDrag.startHit);
        const orig = activeDrag.origRoom;
        const action = activeDrag.meta.action;
        const snap50 = (v: number) => Math.round(v / 50) * 50;

        if (action.kind === 'room_rotate') {
          const angleRad = Math.atan2(curHit.x, curHit.z);
          const deg = ((Math.round((angleRad * 180) / Math.PI / 5) * 5) % 360 + 360) % 360;
          liveRef.current.updateRoom((r) => ({ ...r, orientationDeg: deg }), false);
          return;
        }

        if (action.kind === 'room_height') {
          const dMm = deltaWorld.y * 1000;
          const nextH = Math.max(2200, Math.min(5500, snap50(orig.ceilingHeightMm + dMm)));
          liveRef.current.updateRoom((r) => ({ ...r, ceilingHeightMm: nextH }), false);
          return;
        }

        if (action.kind === 'wall_span') {
          const uDeltaMm = activeDrag.meta.uAxisWorld
            ? deltaWorld.dot(activeDrag.meta.uAxisWorld) * 1000
            : 0;
          if (action.side === 'east' || action.side === 'west') {
            const nextL = Math.max(2500, Math.min(12000, snap50(orig.lengthMm + uDeltaMm * 2)));
            liveRef.current.updateRoom((r) => ({ ...r, lengthMm: nextL }), false);
          } else {
            const nextW = Math.max(2500, Math.min(10000, snap50(orig.widthMm + uDeltaMm * 2)));
            liveRef.current.updateRoom((r) => ({ ...r, widthMm: nextW }), false);
          }
          return;
        }

        const win = orig.windows.find((w) => w.id === action.windowId);
        if (!win) return;
        const wallLen = getWallLengthMm(orig, win.wall);
        const uMm = activeDrag.meta.uAxisWorld
          ? deltaWorld.dot(activeDrag.meta.uAxisWorld) * 1000
          : 0;
        const vMm = activeDrag.meta.vAxisWorld
          ? deltaWorld.dot(activeDrag.meta.vAxisWorld) * 1000
          : 0;

        liveRef.current.updateRoom((r) => ({
          ...r,
          windows: r.windows.map((w) => {
            if (w.id !== win.id) return w;
            if (action.kind === 'win_move') {
              const nextOffset = Math.max(
                100,
                Math.min(wallLen - win.widthMm - 100, snap50(win.offsetMm + uMm))
              );
              const nextSill = Math.max(
                100,
                Math.min(orig.ceilingHeightMm - win.heightMm - 100, snap50(win.sillHeightMm + vMm))
              );
              return { ...w, offsetMm: nextOffset, sillHeightMm: nextSill };
            }
            if (action.kind === 'win_width_start') {
              const oldEnd = win.offsetMm + win.widthMm;
              const nextStart = Math.max(100, Math.min(oldEnd - 500, snap50(win.offsetMm + uMm)));
              return { ...w, offsetMm: nextStart, widthMm: oldEnd - nextStart };
            }
            if (action.kind === 'win_width_end') {
              const nextW = Math.max(
                500,
                Math.min(wallLen - win.offsetMm - 100, snap50(win.widthMm + uMm))
              );
              return { ...w, widthMm: nextW };
            }
            if (action.kind === 'win_height_top') {
              const nextH = Math.max(
                400,
                Math.min(orig.ceilingHeightMm - win.sillHeightMm - 100, snap50(win.heightMm + vMm))
              );
              return { ...w, heightMm: nextH };
            }
            if (action.kind === 'win_sill_bottom') {
              const oldTop = win.sillHeightMm + win.heightMm;
              const nextSill = Math.max(100, Math.min(oldTop - 400, snap50(win.sillHeightMm + vMm)));
              return { ...w, sillHeightMm: nextSill, heightMm: oldTop - nextSill };
            }
            if (action.kind === 'oh_depth') {
              const nextD = Math.max(0, Math.min(2200, snap50(win.overhangDepthMm + uMm)));
              return { ...w, overhangDepthMm: nextD };
            }
            if (action.kind === 'oh_width') {
              const nextExt = Math.max(
                0,
                Math.min(1200, snap50((win.overhangWidthExtensionMm ?? 0) + uMm))
              );
              return { ...w, overhangWidthExtensionMm: nextExt };
            }
            if (action.kind === 'oh_height') {
              const nextHOff = Math.max(
                -100,
                Math.min(600, snap50((win.overhangHeightOffsetMm ?? 30) + vMm))
              );
              return { ...w, overhangHeightOffsetMm: nextHOff };
            }
            if (action.kind === 'oh_offset') {
              const nextOhOff = Math.max(
                -1500,
                Math.min(1500, snap50((win.overhangOffsetMm ?? 0) + uMm))
              );
              return { ...w, overhangOffsetMm: nextOhOff };
            }
            return w;
          }),
        }), false);
        return;
      }

      // Hover detection throttled to 30ms
      const now = performance.now();
      if (now - lastHoverCheck < 30) return;
      lastHoverCheck = now;

      if (handleMeshes.length > 0) {
        const gHits = raycaster.intersectObjects(handleMeshes, false);
        if (gHits.length > 0) {
          const meta = gHits[0].object.userData.gizmoMeta as HandleMeta | undefined;
          canvas.style.cursor = 'grab';
          setHoveredHandleLabel(meta?.label || null);
          return;
        }
      }
      setHoveredHandleLabel(null);
      const sHits = raycaster.intersectObjects(selectableMeshes, false);
      canvas.style.cursor = sHits.length > 0 ? 'pointer' : liveRef.current.navMode === 'pan' ? 'grab' : 'default';
    };

    const onCanvasPointerUp = (e: PointerEvent) => {
      if (activeDrag) {
        activeDrag = null;
        activeControls.enabled = true;
        setIsDraggingGizmo(false);
        canvas.releasePointerCapture?.(e.pointerId);
        requestRender();
        return;
      }

      const moved = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
      if (moved > 5) return;

      const ndc = getNdc(e.clientX, e.clientY);
      raycaster.setFromCamera(ndc, activeCamera);
      const hits = raycaster.intersectObjects(selectableMeshes, false);

      if (liveRef.current.activeTool === 'measure') {
        if (hits.length > 0) {
          const hitPt = hits[0].point.clone();
          measurePoints3D =
            measurePoints3D.length >= 2 ? [hitPt] : [...measurePoints3D, hitPt];
          updateMeasureVisuals();
          requestRender();
        }
        return;
      }

      if (hits.length > 0) {
        const target = hits[0].object.userData?.selectTarget as SelectedElement | undefined;
        if (target) {
          liveRef.current.setSelectedElement(target);
        }
      } else {
        liveRef.current.setSelectedElement(null);
      }
    };

    canvas.addEventListener('pointerdown', onCanvasPointerDown, true);
    canvas.addEventListener('pointermove', onCanvasPointerMove);
    canvas.addEventListener('pointerup', onCanvasPointerUp);

    let frameId = 0;
    let renderBusy = false;
    let renderDirty = false;
    let phase = 0;
    let lastTime = performance.now();

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        const status = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (status === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function requestRender() {
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = requestAnimationFrame(() => {
        renderDirty = false;
        activeControls.update();
        renderer.render(scene, activeCamera);
        syncOverlayProjections();
        const done = () => {
          renderBusy = false;
          if (renderDirty) requestRender();
        };
        if (isSoftwareGl) afterDraw(done);
        else done();
      });
    }

    function animateWindTick() {
      const now = performance.now();
      const dt = Math.min(0.1, (now - lastTime) / 1000);
      lastTime = now;
      const st = liveRef.current;

      if (
        st.activeModule === 'wind' &&
        st.activeProject.layers.airflowVectors &&
        st.windResult.streamlines.length > 0
      ) {
        phase = (phase + dt * Math.max(0.4, st.windResult.effectiveWindSpeedMs * 0.25)) % 1;
        const posAttr = particleGeo.getAttribute('position') as THREE.BufferAttribute;
        const L = st.activeProject.room.lengthMm / 1000;
        const W = st.activeProject.room.widthMm / 1000;
        const H = st.activeProject.room.ceilingHeightMm / 1000;
        const sls = st.windResult.streamlines;

        for (let i = 0; i < particleCount; i++) {
          const sl = sls[i % sls.length];
          const t = (phase + i / particleCount) % 1;
          const idxFloat = t * (sl.points.length - 1);
          const idx0 = Math.floor(idxFloat);
          const idx1 = Math.min(sl.points.length - 1, idx0 + 1);
          const frac = idxFloat - idx0;
          const px = sl.points[idx0].x + (sl.points[idx1].x - sl.points[idx0].x) * frac;
          const py = sl.points[idx0].y + (sl.points[idx1].y - sl.points[idx0].y) * frac;
          posAttr.setXYZ(i, px / 1000 - L / 2, H * (0.38 + (i % 3) * 0.12), py / 1000 - W / 2);
        }
        posAttr.needsUpdate = true;

        activeControls.update();
        renderer.render(scene, activeCamera);
        if (isSoftwareGl) afterDraw(animateWindTick);
        else frameId = requestAnimationFrame(animateWindTick);
      } else {
        frameId = 0;
      }
    }

    const applyCameraPreset = (preset: 'iso' | 'top' | 'south' | 'interior') => {
      const L = liveRef.current.activeProject.room.lengthMm / 1000;
      const W = liveRef.current.activeProject.room.widthMm / 1000;
      const H = liveRef.current.activeProject.room.ceilingHeightMm / 1000;
      const span = Math.max(L, W);
      if (preset === 'iso') {
        activeCamera.position.set(span * 1.35, Math.max(4.5, H * 1.85), span * 1.55);
        activeControls.target.set(0, H * 0.38, 0);
      } else if (preset === 'top') {
        activeCamera.position.set(0, span * 1.65, 0.01);
        activeControls.target.set(0, 0, 0);
      } else if (preset === 'south') {
        activeCamera.position.set(0, H * 0.8, W * 2.1);
        activeControls.target.set(0, H * 0.45, 0);
      } else {
        activeCamera.position.set(-L * 0.32, Math.min(H * 0.65, 1.65), -W * 0.28);
        activeControls.target.set(L * 0.2, Math.min(H * 0.5, 1.3), W * 0.35);
      }
      if (activeCamera === orthoCamera) {
        orthoCamera.zoom = 1;
        orthoCamera.updateProjectionMatrix();
      }
      activeControls.update();
      requestRender();
    };

    const zoomBy = (factor: number) => {
      if (activeCamera === orthoCamera) {
        orthoCamera.zoom = Math.max(0.35, Math.min(4.0, orthoCamera.zoom / factor));
        orthoCamera.updateProjectionMatrix();
      } else {
        const offset = activeCamera.position.clone().sub(activeControls.target);
        const nextLen = Math.max(
          perspControls.minDistance,
          Math.min(perspControls.maxDistance, offset.length() * factor)
        );
        offset.setLength(nextLen);
        activeCamera.position.copy(activeControls.target).add(offset);
      }
      activeControls.update();
      requestRender();
    };

    const setProjection = (mode: 'perspective' | 'orthographic') => {
      const prevCam = activeCamera;
      const prevCtrl = activeControls;
      const isOrtho = mode === 'orthographic';
      const nextCam = isOrtho ? orthoCamera : perspCamera;
      const nextCtrl = isOrtho ? orthoControls : perspControls;
      if (nextCam !== prevCam) {
        nextCam.position.copy(prevCam.position);
        nextCtrl.target.copy(prevCtrl.target);
        if (isOrtho) {
          orthoCamera.zoom = 1;
          orthoCamera.updateProjectionMatrix();
        } else {
          perspCamera.updateProjectionMatrix();
        }
        prevCtrl.enabled = false;
        nextCtrl.enabled = true;
        activeCamera = nextCam;
        activeControls = nextCtrl;
      }
      activeControls.update();
      renderer.render(scene, activeCamera);
      requestRender();
    };

    const setNavMode = (mode: 'orbit' | 'pan') => {
      const buttons =
        mode === 'pan'
          ? {
              LEFT: THREE.MOUSE.PAN,
              MIDDLE: THREE.MOUSE.DOLLY,
              RIGHT: THREE.MOUSE.ROTATE,
            }
          : {
              LEFT: THREE.MOUSE.ROTATE,
              MIDDLE: THREE.MOUSE.DOLLY,
              RIGHT: THREE.MOUSE.PAN,
            };
      perspControls.mouseButtons = buttons;
      orthoControls.mouseButtons = buttons;
    };

    const clearMeasurement = () => {
      measurePoints3D = [];
      updateMeasureVisuals();
      requestRender();
    };

    perspControls.addEventListener('change', requestRender);
    orthoControls.addEventListener('change', requestRender);

    const handleResize = () => {
      if (!container) return;
      const w = Math.max(320, container.clientWidth);
      const h = Math.max(240, container.clientHeight);
      const asp = w / h;
      perspCamera.aspect = asp;
      perspCamera.updateProjectionMatrix();
      orthoCamera.left = (-orthoFrustum * asp) / 2;
      orthoCamera.right = (orthoFrustum * asp) / 2;
      orthoCamera.top = orthoFrustum / 2;
      orthoCamera.bottom = -orthoFrustum / 2;
      orthoCamera.updateProjectionMatrix();
      renderer.setSize(w, h);
      activeControls.update();
      renderer.render(scene, activeCamera);
      requestRender();
    };
    const resizeObs = new ResizeObserver(handleResize);
    resizeObs.observe(container);

    sceneApiRef.current = {
      rebuildRoom: () => {
        rebuildRoom();
        if (
          liveRef.current.activeModule === 'wind' &&
          liveRef.current.activeProject.layers.airflowVectors &&
          !frameId
        ) {
          animateWindTick();
        } else {
          requestRender();
        }
      },
      applyCameraPreset,
      zoomBy,
      setProjection,
      setNavMode,
      clearMeasurement,
      requestRender,
    };

    rebuildRoom();
    setNavMode(liveRef.current.navMode);
    if (!isSoftwareGl) {
      renderer.compile(scene, activeCamera);
    }
    requestRender();

    return () => {
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObs.disconnect();
      perspControls.removeEventListener('change', requestRender);
      orthoControls.removeEventListener('change', requestRender);
      perspControls.dispose();
      orthoControls.dispose();
      canvas.removeEventListener('pointerdown', onCanvasPointerDown, true);
      canvas.removeEventListener('pointermove', onCanvasPointerMove);
      canvas.removeEventListener('pointerup', onCanvasPointerUp);
      canvas.removeEventListener('webglcontextlost', onContextLost);
      canvas.removeEventListener('webglcontextrestored', onContextRestored);
      disposeGroup(archGroup);
      disposeGroup(gizmoGroup);
      disposeGroup(measureGroup);
      disposeGroup(compassGroup);
      envTex.dispose();
      renderer.dispose();
      if (canvas.parentNode === container) container.removeChild(canvas);
      canvasRef.current = null;
    };
  }, [canvasRef]);

  useEffect(() => {
    sceneApiRef.current?.rebuildRoom();
  }, [
    activeProject,
    activeModule,
    selectedElement,
    theme,
    solarResult,
    windResult,
    thermalResult,
    daylightResult,
    acousticResult,
    displayMode,
  ]);

  useEffect(() => {
    sceneApiRef.current?.setProjection(projectionMode);
  }, [projectionMode]);

  useEffect(() => {
    sceneApiRef.current?.setNavMode(navMode);
  }, [navMode]);

  return (
    <div
      className="relative h-full w-full overflow-hidden bg-[var(--arch-bg)]"
      data-testid="viewport-3d"
      data-display-mode={displayMode}
      data-projection={projectionMode}
      data-dragging-gizmo={isDraggingGizmo ? 'true' : 'false'}
      data-handles={JSON.stringify(handleHints)}
    >
      <div ref={mountRef} className="h-full w-full" />

      {/* Live Projected Numerical Dimension Overlay while element selected / dragged */}
      {dimBadge && (
        <div
          data-testid="live-dimension-badge"
          style={{
            left: `${dimBadge.x}px`,
            top: `${dimBadge.y}px`,
            transform: 'translate(-50%, -100%)',
          }}
          className="pointer-events-none absolute z-30 border border-[#0284C7] bg-[var(--arch-surface)] px-2 py-1 shadow-sm"
        >
          <div className="text-[10px] font-semibold text-[#0284C7] whitespace-nowrap">
            {hoveredHandleLabel ? `${hoveredHandleLabel} · ${dimBadge.title}` : dimBadge.title}
          </div>
          <div className="font-mono text-[10px] text-[var(--arch-text)] tabular-nums whitespace-nowrap">
            {dimBadge.detail}
          </div>
        </div>
      )}

      {webglLost && (
        <div className="absolute inset-0 flex items-center justify-center bg-[var(--arch-surface)] p-6 text-center">
          <div className="max-w-sm border border-[var(--arch-border)] p-4">
            <p className="text-sm font-medium text-[var(--arch-text)]">3D WebGL context paused</p>
            <p className="mt-1 text-xs text-[var(--arch-text-secondary)]">
              Switch to Section View above, or reload to reinitialize WebGL.
            </p>
          </div>
        </div>
      )}

      {(activeTool === 'measure' || measureDistanceM !== null) && (
        <div className="absolute top-3 left-3 flex items-center gap-2 border border-[var(--arch-border)] bg-[var(--arch-surface)] px-2.5 py-1 font-mono text-[11px] text-[var(--arch-text)]">
          <span>
            {measureDistanceM !== null
              ? `3D Distance: ${measureDistanceM.toFixed(2)} m (${Math.round(measureDistanceM * 1000)} mm)`
              : 'Click 2 points on 3D geometry to measure'}
          </span>
          {measureDistanceM !== null && (
            <button
              type="button"
              onClick={() => sceneApiRef.current?.clearMeasurement()}
              className="border-l border-[var(--arch-border)] pl-2 text-[var(--arch-text-secondary)] hover:text-[var(--arch-text)] cursor-pointer"
            >
              Clear
            </button>
          )}
        </div>
      )}
    </div>
  );
};
