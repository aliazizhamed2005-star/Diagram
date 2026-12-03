import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  Download,
  FolderOpen,
  Menu,
  Moon,
  Redo2,
  Save,
  Search,
  Sun,
  Undo2,
  Upload,
  User,
} from 'lucide-react';
import { useStudioStore } from '../state/useStudioStore';
import type { AppRoute, ViewportMode } from '../types/archlab';

const SECONDARY_ROUTES: Array<{ id: AppRoute; label: string }> = [
  { id: 'explore', label: 'Explore' },
  { id: 'library', label: 'Diagram Library' },
  { id: 'projects', label: 'Projects' },
  { id: 'learning', label: 'Learning Lab' },
  { id: 'research', label: 'Research' },
];

const SECONDARY_VIEWS: Array<{ id: ViewportMode; label: string }> = [
  { id: 'plan', label: 'Floor Plan' },
  { id: 'elevation', label: 'Elevation' },
  { id: 'axon', label: 'Axonometric' },
];

export interface StudioTopExportHandlers {
  onExportPng: () => void;
  onExportSvg: () => void;
  onExportPdf: () => void;
  onExportJson: () => void;
}

export const TopNav: React.FC = () => {
  const {
    route,
    setRoute,
    theme,
    toggleTheme,
    setSearchOpen,
    setProfileOpen,
    setImportModalOpen,
    setMaterialModalOpen,
    setActiveInspectorTab,
    statusBanner,
    activeProject,
    activeModule,
    renameProject,
    saveNow,
    isDirty,
    canUndo,
    canRedo,
    undo,
    redo,
    viewportMode,
    setViewportMode,
    materialsById,
    notify,
  } = useStudioStore();

  const [exportOpen, setExportOpen] = useState(false);
  const [moreViewsOpen, setMoreViewsOpen] = useState(false);
  const [workspaceMenuOpen, setWorkspaceMenuOpen] = useState(false);

  const exportRef = useRef<HTMLDivElement | null>(null);
  const moreViewsRef = useRef<HTMLDivElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      const target = e.target as Node;
      if (exportRef.current && !exportRef.current.contains(target)) setExportOpen(false);
      if (moreViewsRef.current && !moreViewsRef.current.contains(target)) setMoreViewsOpen(false);
      if (menuRef.current && !menuRef.current.contains(target)) setWorkspaceMenuOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const triggerStudioExport = (kind: 'png' | 'svg' | 'pdf' | 'json') => {
    setExportOpen(false);
    // Dispatch a custom event handled by StudioPage (which holds SVG/Canvas refs)
    const ev = new CustomEvent('archlab:export', { detail: { kind, module: activeModule } });
    window.dispatchEvent(ev);
    if (route !== 'studio' && kind === 'json') {
      notify('Open Studio to export active viewport');
    }
  };

  if (route === 'studio') {
    const isSecondaryView =
      viewportMode === 'plan' || viewportMode === 'elevation' || viewportMode === 'axon';
    const secondaryViewLabel =
      SECONDARY_VIEWS.find((v) => v.id === viewportMode)?.label ?? 'More Views';

    return (
      <header className="sticky top-0 z-40 border-b border-[var(--arch-border)] bg-[var(--arch-surface)]">
        <div className="flex h-12 items-center justify-between gap-2 px-3 sm:px-4">
          {/* Left: Brand, Project Name, Save Status, Undo/Redo */}
          <div className="flex min-w-0 items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={() => setRoute('explore')}
              title="ARCH/LAB Overview"
              className="font-display text-sm font-bold tracking-tight text-[var(--arch-text)] whitespace-nowrap shrink-0 cursor-pointer"
            >
              ARCH/LAB
            </button>

            <div className="hidden sm:block h-4 w-[1px] bg-[var(--arch-border)] shrink-0" />

            <input
              type="text"
              aria-label="Project name"
              value={activeProject.name}
              onChange={(e) => renameProject(activeProject.id, e.target.value)}
              className="hidden sm:block w-36 lg:w-44 truncate border border-transparent bg-transparent px-1.5 py-1 text-xs font-semibold text-[var(--arch-text)] hover:border-[var(--arch-border)] focus:border-[var(--arch-text)] focus:outline-none"
            />

            <button
              type="button"
              onClick={saveNow}
              title={isDirty ? 'Unsaved edits — click to save' : 'All changes saved'}
              className={`flex items-center gap-1 border px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                isDirty
                  ? 'border-[var(--arch-text)] bg-[var(--arch-surface-subtle)] text-[var(--arch-text)]'
                  : 'border-[var(--arch-border)] text-[var(--arch-text-secondary)] hover:text-[var(--arch-text)]'
              }`}
            >
              <Save className="h-3 w-3 shrink-0" />
              <span className="hidden sm:inline">{isDirty ? 'Save *' : 'Saved'}</span>
            </button>

            <div className="flex items-center">
              <button
                type="button"
                onClick={undo}
                disabled={!canUndo}
                aria-label="Undo"
                title="Undo (Ctrl+Z)"
                className="flex h-7 w-7 shrink-0 items-center justify-center border border-[var(--arch-border)] text-[var(--arch-text)] disabled:opacity-35 hover:bg-[var(--arch-bg)] cursor-pointer"
              >
                <Undo2 className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={redo}
                disabled={!canRedo}
                aria-label="Redo"
                title="Redo (Ctrl+Shift+Z)"
                className="flex h-7 w-7 shrink-0 items-center justify-center border border-l-0 border-[var(--arch-border)] text-[var(--arch-text)] disabled:opacity-35 hover:bg-[var(--arch-bg)] cursor-pointer"
              >
                <Redo2 className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {/* Center: Primary Workspace Switcher (Desktop/Tablet >= md) */}
          <div className="hidden md:flex items-center gap-1.5 shrink-0">
            <div
              role="tablist"
              aria-label="Primary workspaces"
              className="flex items-center border border-[var(--arch-border)] bg-[var(--arch-bg)] p-0.5"
            >
              <button
                type="button"
                role="tab"
                aria-selected={viewportMode === '3d'}
                onClick={() => setViewportMode('3d')}
                className={`px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  viewportMode === '3d'
                    ? 'bg-[var(--arch-text)] text-[var(--arch-surface)]'
                    : 'text-[var(--arch-text-secondary)] hover:text-[var(--arch-text)]'
                }`}
              >
                3D View
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={viewportMode === 'section'}
                onClick={() => setViewportMode('section')}
                className={`px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  viewportMode === 'section'
                    ? 'bg-[var(--arch-text)] text-[var(--arch-surface)]'
                    : 'text-[var(--arch-text-secondary)] hover:text-[var(--arch-text)]'
                }`}
              >
                Section View
              </button>
            </div>

            {/* Optional Secondary 2D Views (Plan / Elevation / Axonometric) */}
            <div ref={moreViewsRef} className="relative">
              <button
                type="button"
                onClick={() => setMoreViewsOpen((o) => !o)}
                aria-expanded={moreViewsOpen}
                aria-label="Additional architectural views"
                className={`flex items-center gap-1 border px-2 py-1 text-xs whitespace-nowrap shrink-0 cursor-pointer ${
                  isSecondaryView
                    ? 'border-[var(--arch-text)] bg-[var(--arch-surface-subtle)] text-[var(--arch-text)] font-medium'
                    : 'border-[var(--arch-border)] text-[var(--arch-text-secondary)] hover:text-[var(--arch-text)]'
                }`}
              >
                <span>{isSecondaryView ? secondaryViewLabel : 'Views'}</span>
                <ChevronDown className="h-3 w-3" />
              </button>
              {moreViewsOpen && (
                <div className="absolute top-8 left-0 z-50 w-36 border border-[var(--arch-border)] bg-[var(--arch-surface)] p-1 shadow-sm">
                  {SECONDARY_VIEWS.map((vm) => (
                    <button
                      key={vm.id}
                      type="button"
                      onClick={() => {
                        setViewportMode(vm.id);
                        setMoreViewsOpen(false);
                      }}
                      className={`w-full px-2.5 py-1.5 text-left text-xs cursor-pointer ${
                        viewportMode === vm.id
                          ? 'bg-[var(--arch-surface-subtle)] font-semibold text-[var(--arch-text)]'
                          : 'text-[var(--arch-text)] hover:bg-[var(--arch-bg)]'
                      }`}
                    >
                      {vm.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Right: Status, Export, Theme, Workspace Overflow Menu */}
          <div className="flex items-center gap-1.5 shrink-0">
            {statusBanner && (
              <span
                role="status"
                className="hidden 2xl:inline-block border border-[var(--arch-border)] bg-[var(--arch-bg)] px-2 py-1 font-mono text-[10px] text-[var(--arch-text)] whitespace-nowrap"
              >
                {statusBanner}
              </span>
            )}

            <div ref={exportRef} className="relative">
              <button
                type="button"
                onClick={() => setExportOpen((o) => !o)}
                aria-expanded={exportOpen}
                className="flex items-center gap-1 bg-[var(--arch-text)] px-2.5 py-1 text-xs font-medium text-[var(--arch-surface)] hover:opacity-90 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Download className="h-3 w-3 shrink-0" />
                <span className="hidden sm:inline">Export</span>
                <ChevronDown className="h-3 w-3 shrink-0" />
              </button>

              {exportOpen && (
                <div className="absolute top-8 right-0 z-50 w-44 border border-[var(--arch-border)] bg-[var(--arch-surface)] p-1 shadow-sm">
                  <button
                    type="button"
                    onClick={() => triggerStudioExport('png')}
                    className="w-full px-2.5 py-1.5 text-left text-xs text-[var(--arch-text)] hover:bg-[var(--arch-bg)] cursor-pointer"
                  >
                    Export PNG Image
                  </button>
                  <button
                    type="button"
                    onClick={() => triggerStudioExport('svg')}
                    className="w-full px-2.5 py-1.5 text-left text-xs text-[var(--arch-text)] hover:bg-[var(--arch-bg)] cursor-pointer"
                  >
                    Export Vector SVG
                  </button>
                  <button
                    type="button"
                    onClick={() => triggerStudioExport('pdf')}
                    className="w-full px-2.5 py-1.5 text-left text-xs font-medium text-[var(--arch-text)] hover:bg-[var(--arch-bg)] cursor-pointer"
                  >
                    Export PDF Report
                  </button>
                  <div className="my-1 border-t border-[var(--arch-border)]" />
                  <button
                    type="button"
                    onClick={() => triggerStudioExport('json')}
                    className="w-full px-2.5 py-1.5 text-left text-xs text-[var(--arch-text-secondary)] hover:bg-[var(--arch-bg)] hover:text-[var(--arch-text)] cursor-pointer"
                  >
                    Export JSON Project
                  </button>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
              className="flex h-7 w-7 items-center justify-center border border-[var(--arch-border)] text-[var(--arch-text-secondary)] hover:text-[var(--arch-text)] cursor-pointer"
            >
              {theme === 'dark' ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
            </button>

            <div ref={menuRef} className="relative">
              <button
                type="button"
                onClick={() => setWorkspaceMenuOpen((o) => !o)}
                aria-expanded={workspaceMenuOpen}
                aria-label="Workspace menu"
                className="flex h-7 items-center gap-1 border border-[var(--arch-border)] px-2 text-xs text-[var(--arch-text-secondary)] hover:text-[var(--arch-text)] cursor-pointer whitespace-nowrap"
              >
                <Menu className="h-3.5 w-3.5" />
                <span className="hidden lg:inline">More</span>
              </button>

              {workspaceMenuOpen && (
                <div className="absolute top-8 right-0 z-50 w-52 border border-[var(--arch-border)] bg-[var(--arch-surface)] p-1 shadow-sm">
                  <div className="px-2.5 py-1 font-mono text-[10px] uppercase tracking-wider text-[var(--arch-text-secondary)]">
                    Views
                  </div>
                  {SECONDARY_VIEWS.map((vm) => (
                    <button
                      key={vm.id}
                      type="button"
                      onClick={() => {
                        setViewportMode(vm.id);
                        setWorkspaceMenuOpen(false);
                      }}
                      className="md:hidden w-full px-2.5 py-1.5 text-left text-xs text-[var(--arch-text)] hover:bg-[var(--arch-bg)] cursor-pointer"
                    >
                      {vm.label}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => {
                      setImportModalOpen(true);
                      setWorkspaceMenuOpen(false);
                    }}
                    className="flex w-full items-center gap-2 px-2.5 py-1.5 text-left text-xs text-[var(--arch-text)] hover:bg-[var(--arch-bg)] cursor-pointer"
                  >
                    <Upload className="h-3.5 w-3.5 text-[var(--arch-text-secondary)]" />
                    Import Project / Underlay
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMaterialModalOpen(true);
                      setWorkspaceMenuOpen(false);
                    }}
                    className="flex w-full items-center gap-2 px-2.5 py-1.5 text-left text-xs text-[var(--arch-text)] hover:bg-[var(--arch-bg)] cursor-pointer"
                  >
                    <FolderOpen className="h-3.5 w-3.5 text-[var(--arch-text-secondary)]" />
                    Material Library ({Object.keys(materialsById).length})
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveInspectorTab('settings');
                      setWorkspaceMenuOpen(false);
                    }}
                    className="w-full px-2.5 py-1.5 text-left text-xs text-[var(--arch-text)] hover:bg-[var(--arch-bg)] cursor-pointer"
                  >
                    Project Settings
                  </button>

                  <div className="my-1 border-t border-[var(--arch-border)]" />
                  <div className="px-2.5 py-1 font-mono text-[10px] uppercase tracking-wider text-[var(--arch-text-secondary)]">
                    Platform
                  </div>
                  {SECONDARY_ROUTES.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setRoute(item.id);
                        setWorkspaceMenuOpen(false);
                      }}
                      className="w-full px-2.5 py-1.5 text-left text-xs text-[var(--arch-text)] hover:bg-[var(--arch-bg)] cursor-pointer"
                    >
                      {item.label}
                    </button>
                  ))}
                  <div className="my-1 border-t border-[var(--arch-border)]" />
                  <button
                    type="button"
                    onClick={() => {
                      setSearchOpen(true);
                      setWorkspaceMenuOpen(false);
                    }}
                    className="flex w-full items-center gap-2 px-2.5 py-1.5 text-left text-xs text-[var(--arch-text-secondary)] hover:bg-[var(--arch-bg)] hover:text-[var(--arch-text)] cursor-pointer"
                  >
                    <Search className="h-3.5 w-3.5" /> Search Platform
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setProfileOpen(true);
                      setWorkspaceMenuOpen(false);
                    }}
                    className="flex w-full items-center gap-2 px-2.5 py-1.5 text-left text-xs text-[var(--arch-text-secondary)] hover:bg-[var(--arch-bg)] hover:text-[var(--arch-text)] cursor-pointer"
                  >
                    <User className="h-3.5 w-3.5" /> Researcher Profile
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Mobile (< md) 3D View / Section View Primary Switcher */}
        <div className="flex md:hidden items-center justify-between gap-2 border-t border-[var(--arch-border)] bg-[var(--arch-bg)] px-3 py-1.5">
          <div role="tablist" aria-label="Primary workspaces mobile" className="grid flex-1 grid-cols-2 border border-[var(--arch-border)] bg-[var(--arch-surface)] p-0.5">
            <button
              type="button"
              role="tab"
              aria-selected={viewportMode === '3d'}
              onClick={() => setViewportMode('3d')}
              className={`py-1 text-xs font-medium cursor-pointer ${
                viewportMode === '3d'
                  ? 'bg-[var(--arch-text)] text-[var(--arch-surface)]'
                  : 'text-[var(--arch-text-secondary)]'
              }`}
            >
              3D View
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={viewportMode === 'section'}
              onClick={() => setViewportMode('section')}
              className={`py-1 text-xs font-medium cursor-pointer ${
                viewportMode === 'section'
                  ? 'bg-[var(--arch-text)] text-[var(--arch-surface)]'
                  : 'text-[var(--arch-text-secondary)]'
              }`}
            >
              Section View
            </button>
          </div>
          <span className="max-w-[140px] truncate font-mono text-[10px] text-[var(--arch-text-secondary)]">
            {activeProject.name}
          </span>
        </div>
      </header>
    );
  }

  // Secondary Pages Header (Explore, Diagram Library, Projects, Learning Lab, Research)
  return (
    <header className="sticky top-0 z-40 border-b border-[var(--arch-border)] bg-[var(--arch-surface)]">
      <div className="mx-auto flex h-12 max-w-[1600px] items-center justify-between gap-4 px-4 sm:px-6">
        <button
          type="button"
          onClick={() => setRoute('studio')}
          className="font-display text-sm font-bold tracking-tight text-[var(--arch-text)] whitespace-nowrap shrink-0 cursor-pointer"
        >
          ARCH/LAB
        </button>

        <nav aria-label="Main navigation" className="hidden lg:flex items-center gap-5 text-xs font-medium">
          {SECONDARY_ROUTES.map((item) => {
            const active = route === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setRoute(item.id)}
                className={`relative py-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active
                    ? 'text-[var(--arch-text)] font-semibold'
                    : 'text-[var(--arch-text-secondary)] hover:text-[var(--arch-text)]'
                }`}
              >
                {item.label}
                {active && (
                  <span className="absolute right-0 bottom-0 left-0 h-[1.5px] bg-[var(--arch-text)]" />
                )}
              </button>
            );
          })}
        </nav>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setSearchOpen(true)}
            aria-label="Search platform"
            className="flex h-7 w-7 items-center justify-center border border-[var(--arch-border)] text-[var(--arch-text-secondary)] hover:text-[var(--arch-text)] cursor-pointer"
          >
            <Search className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            className="flex h-7 w-7 items-center justify-center border border-[var(--arch-border)] text-[var(--arch-text-secondary)] hover:text-[var(--arch-text)] cursor-pointer"
          >
            {theme === 'dark' ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
          </button>
          <button
            type="button"
            onClick={() => setProfileOpen(true)}
            aria-label="Researcher profile"
            className="flex h-7 w-7 items-center justify-center border border-[var(--arch-border)] text-[var(--arch-text-secondary)] hover:text-[var(--arch-text)] cursor-pointer"
          >
            <User className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setRoute('studio')}
            className="bg-[var(--arch-text)] px-3 py-1.5 text-xs font-medium text-[var(--arch-surface)] hover:opacity-90 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Open 3D Studio
          </button>
        </div>
      </div>

      <div className="flex lg:hidden items-center gap-4 overflow-x-auto border-t border-[var(--arch-border)] px-4 py-1.5 text-xs">
        {SECONDARY_ROUTES.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setRoute(item.id)}
            className={`whitespace-nowrap shrink-0 ${
              route === item.id
                ? 'font-semibold text-[var(--arch-text)] underline underline-offset-4'
                : 'text-[var(--arch-text-secondary)]'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>
    </header>
  );
};
