import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useStudioStore } from '../../state/useStudioStore';
import { LeftModuleSidebar } from './LeftModuleSidebar';
import { RightInspectorPanel } from './RightInspectorPanel';
import { BottomSimulationDock } from './BottomSimulationDock';
import { SunControlHud } from './SunControlHud';
import { MiniSectionPreview } from './MiniSectionPreview';
import { Viewport2D, type Viewport2DHandle } from '../viewport/Viewport2D';
import { Viewport3D, type Viewport3DHandle } from '../viewport/Viewport3D';
import {
  exportProjectJson,
  exportSvgElement,
  exportViewportPng,
  generatePdfReport,
  rasterizeSvgToPngDataUrl,
} from '../../storage/projectStorage';

export const StudioPage: React.FC = () => {
  const {
    activeProject,
    activeModule,
    viewportMode,
    displayMode3D,
    activeInspectorTab,
    setActiveInspectorTab,
    setActiveTool,
    canUndo,
    undo,
    redo,
    deleteSelectedElement,
    materialsById,
    notify,
    sunHudOpen,
    miniSectionOpen,
  } = useStudioStore();

  const studioRootRef = useRef<HTMLDivElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const viewport3DRef = useRef<Viewport3DHandle | null>(null);
  const viewport2DRef = useRef<Viewport2DHandle | null>(null);

  const [projectionMode, setProjectionMode] = useState<'perspective' | 'orthographic'>('perspective');
  const [navMode, setNavMode] = useState<'orbit' | 'pan'>('orbit');
  const [measureDistanceM, setMeasureDistanceM] = useState<number | null>(null);
  const [leftCollapsed, setLeftCollapsed] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [mobilePane, setMobilePane] = useState<'viewport' | 'modules' | 'inspector'>('viewport');

  // Open mobile inspector pane if an element is picked on smaller viewports
  useEffect(() => {
    if (activeInspectorTab && typeof window !== 'undefined' && window.innerWidth < 1024) {
      setMobilePane('inspector');
    }
  }, [activeInspectorTab]);

  // Sync browser fullscreen state
  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  // Keyboard shortcuts (Undo/Redo/Delete/Esc)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')
      ) {
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) redo();
        else if (canUndo) undo();
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        deleteSelectedElement();
      } else if (e.key === 'Escape') {
        setActiveTool('select');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [canUndo, undo, redo, deleteSelectedElement, setActiveTool]);

  const handleExportPng = useCallback(() => {
    const slug = activeProject.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    exportViewportPng(
      viewportMode === '3d' ? null : svgRef.current,
      viewportMode === '3d' ? canvasRef.current : null,
      `${slug}-${viewportMode}.png`
    );
    notify('Exported PNG drawing');
  }, [activeProject.name, viewportMode, notify]);

  const handleExportSvg = useCallback(() => {
    const slug = activeProject.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    if (viewportMode === '3d') {
      notify('Switch to Section View (or Plan/Elevation) for vector SVG export.');
      return;
    }
    exportSvgElement(svgRef.current, `${slug}-${viewportMode}.svg`);
    notify('Exported vector SVG drawing');
  }, [activeProject.name, viewportMode, notify]);

  const handleExportJson = useCallback(() => {
    exportProjectJson(activeProject);
    notify('Exported JSON project file');
  }, [activeProject, notify]);

  const handleExportPdf = useCallback(async () => {
    let imgUrl: string | undefined;
    if (viewportMode === '3d' && canvasRef.current) {
      imgUrl = canvasRef.current.toDataURL('image/png');
    } else if (svgRef.current) {
      imgUrl = await rasterizeSvgToPngDataUrl(svgRef.current);
    }
    generatePdfReport(activeProject, activeModule, materialsById, imgUrl);
    notify('Generated technical PDF report');
  }, [activeProject, activeModule, materialsById, viewportMode, notify]);

  // Listen to TopNav export menu events
  useEffect(() => {
    const onExportEvent = (e: Event) => {
      const detail = (e as CustomEvent<{ kind: 'png' | 'svg' | 'pdf' | 'json' }>).detail;
      if (!detail) return;
      if (detail.kind === 'png') handleExportPng();
      else if (detail.kind === 'svg') handleExportSvg();
      else if (detail.kind === 'pdf') void handleExportPdf();
      else if (detail.kind === 'json') handleExportJson();
    };
    window.addEventListener('archlab:export', onExportEvent);
    return () => window.removeEventListener('archlab:export', onExportEvent);
  }, [handleExportPng, handleExportSvg, handleExportPdf, handleExportJson]);

  const handleZoomIn = () => {
    if (viewportMode === '3d') viewport3DRef.current?.zoomBy(0.82);
    else viewport2DRef.current?.zoomBy(1.18);
  };

  const handleZoomOut = () => {
    if (viewportMode === '3d') viewport3DRef.current?.zoomBy(1.22);
    else viewport2DRef.current?.zoomBy(0.84);
  };

  const handleResetCamera = () => {
    if (viewportMode === '3d') {
      viewport3DRef.current?.resetCamera();
      viewport3DRef.current?.clearMeasurement();
      setMeasureDistanceM(null);
    } else {
      viewport2DRef.current?.resetView();
    }
  };

  const handleToggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement && studioRootRef.current?.requestFullscreen) {
        await studioRootRef.current.requestFullscreen();
        setIsFullscreen(true);
      } else if (document.fullscreenElement) {
        await document.exitFullscreen();
        setIsFullscreen(false);
      } else {
        setIsFullscreen((f) => !f);
      }
    } catch {
      setIsFullscreen((f) => !f);
    }
  };

  const showRightPanelDesktop = activeInspectorTab !== null;

  return (
    <div
      ref={studioRootRef}
      className={`flex flex-col bg-[var(--arch-bg)] ${
        isFullscreen ? 'fixed inset-0 z-50 h-screen w-screen' : 'h-[calc(100vh-86px)] md:h-[calc(100vh-48px)]'
      }`}
    >
      {/* Responsive Mobile/Tablet Pane Switcher (< lg screens) */}
      <div className="grid grid-cols-3 border-b border-[var(--arch-border)] bg-[var(--arch-surface)] lg:hidden">
        {(
          [
            { id: 'viewport', label: viewportMode === '3d' ? '3D View' : 'Drawing' },
            { id: 'modules', label: 'Model & Section' },
            { id: 'inspector', label: 'Properties' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => {
              setMobilePane(tab.id);
              if (tab.id === 'inspector' && activeInspectorTab === null) {
                setActiveInspectorTab('element');
              }
            }}
            className={`py-2 text-xs font-medium border-r last:border-r-0 border-[var(--arch-border)] ${
              mobilePane === tab.id
                ? 'bg-[var(--arch-text)] text-[var(--arch-surface)]'
                : 'text-[var(--arch-text-secondary)]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Main Workspace: Collapsible Left Panel + Large Central Viewport + Conditional Right Properties */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        <div
          className={`${mobilePane === 'modules' ? 'flex w-full' : 'hidden'} lg:flex shrink-0`}
        >
          <LeftModuleSidebar
            collapsed={leftCollapsed}
            onToggleCollapse={() => setLeftCollapsed((c) => !c)}
            onOpenInspector={() => {
              if (typeof window !== 'undefined' && window.innerWidth < 1024) {
                setMobilePane('inspector');
              }
            }}
          />
        </div>

        <main
          className={`relative min-w-0 flex-1 overflow-hidden ${
            mobilePane === 'viewport' ? 'block' : 'hidden lg:block'
          }`}
        >
          {viewportMode === '3d' ? (
            <>
              <Viewport3D
                canvasRef={canvasRef}
                controllerRef={viewport3DRef}
                projectionMode={projectionMode}
                navMode={navMode}
                displayMode={displayMode3D}
                onMeasureDistanceChange={setMeasureDistanceM}
              />
              {sunHudOpen && <SunControlHud />}
              {miniSectionOpen && <MiniSectionPreview />}
            </>
          ) : (
            <Viewport2D svgRef={svgRef} controllerRef={viewport2DRef} />
          )}
        </main>

        {/* Conditional Right Properties Panel (hidden on desktop until an object or setting is opened) */}
        <div
          className={`${mobilePane === 'inspector' ? 'flex w-full' : 'hidden'} ${
            showRightPanelDesktop ? 'lg:flex lg:w-76' : 'lg:hidden'
          } shrink-0`}
        >
          <RightInspectorPanel
            onClose={() => {
              if (typeof window !== 'undefined' && window.innerWidth < 1024) {
                setMobilePane('viewport');
              }
            }}
          />
        </div>
      </div>

      {/* Bottom View Controls & Measurement Strip */}
      <BottomSimulationDock
        projectionMode={projectionMode}
        onChangeProjection={(m) => {
          setProjectionMode(m);
          viewport3DRef.current?.setProjection(m);
        }}
        navMode={navMode}
        onChangeNavMode={(m) => {
          setNavMode(m);
          viewport3DRef.current?.setNavMode(m);
        }}
        measureDistanceM={measureDistanceM}
        onZoomIn={handleZoomIn}
        onZoomOut={handleZoomOut}
        onResetCamera={handleResetCamera}
        isFullscreen={isFullscreen}
        onToggleFullscreen={handleToggleFullscreen}
        onExportSvg={handleExportSvg}
        onExportPng={handleExportPng}
        onExportPdf={() => void handleExportPdf()}
      />
    </div>
  );
};
