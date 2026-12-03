import React, { useState } from 'react';
import { Copy, Download, FileText, FolderOpen, Plus, Trash2, Upload } from 'lucide-react';
import { useStudioStore } from '../../state/useStudioStore';
import { exportProjectJson, generatePdfReport } from '../../storage/projectStorage';

export const ProjectsPage: React.FC = () => {
  const {
    projects,
    activeProject,
    selectProject,
    createProject,
    renameProject,
    duplicateProject,
    deleteProject,
    setRoute,
    activeModule,
    materialsById,
    saveCurrentAsAlternative,
    loadAlternativeIntoProject,
    setImportModalOpen,
  } = useStudioStore();

  const [newName, setNewName] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [altName, setAltName] = useState('');
  const [altDesc, setAltDesc] = useState('');

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    createProject(newName, newDesc || 'Custom environmental design study');
    setNewName('');
    setNewDesc('');
  };

  const handleSaveAlt = (e: React.FormEvent) => {
    e.preventDefault();
    saveCurrentAsAlternative(
      altName || `Scheme ${String.fromCharCode(65 + activeProject.alternatives.length)}`,
      altDesc || 'Captured studio variant'
    );
    setAltName('');
    setAltDesc('');
  };

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-8 sm:px-8 space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--arch-border)] pb-5">
        <div>
          <h1 className="font-display text-3xl font-semibold text-[var(--arch-text)]">
            Projects & Design Comparisons
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm text-[var(--arch-text-secondary)]">
            Organize architectural models, save multiple design alternatives, compare environmental performance side-by-side, and generate PDF technical reports.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setImportModalOpen(true)}
            className="flex items-center gap-1.5 border border-[var(--arch-border)] bg-[var(--arch-surface)] px-3.5 py-2 text-xs font-medium text-[var(--arch-text)] hover:border-[var(--arch-text)] cursor-pointer"
          >
            <Upload className="h-3.5 w-3.5" /> Import JSON / Drawing
          </button>
          <button
            type="button"
            onClick={() => generatePdfReport(activeProject, activeModule, materialsById)}
            className="flex items-center gap-1.5 bg-[var(--arch-text)] px-3.5 py-2 text-xs font-medium text-[var(--arch-surface)] cursor-pointer"
          >
            <FileText className="h-3.5 w-3.5" /> Export PDF Report
          </button>
        </div>
      </div>

      {/* Create New Project Bar */}
      <form
        onSubmit={handleCreate}
        className="grid grid-cols-1 gap-3 border border-[var(--arch-border)] bg-[var(--arch-surface)] p-4 sm:grid-cols-12"
      >
        <input
          type="text"
          required
          placeholder="New project title (e.g., Studio South Courtyard Study)"
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          className="border border-[var(--arch-border)] bg-[var(--arch-bg)] px-3 py-2 text-xs text-[var(--arch-text)] sm:col-span-4"
        />
        <input
          type="text"
          placeholder="Short experiment objective"
          value={newDesc}
          onChange={(e) => setNewDesc(e.target.value)}
          className="border border-[var(--arch-border)] bg-[var(--arch-bg)] px-3 py-2 text-xs text-[var(--arch-text)] sm:col-span-6"
        />
        <button
          type="submit"
          className="flex items-center justify-center gap-1.5 bg-[var(--arch-text)] px-4 py-2 text-xs font-medium text-[var(--arch-surface)] sm:col-span-2 cursor-pointer"
        >
          <Plus className="h-3.5 w-3.5" /> Create Project
        </button>
      </form>

      {/* Project List */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
        {projects.map((proj) => {
          const isCur = proj.id === activeProject.id;
          return (
            <div
              key={proj.id}
              className={`flex flex-col justify-between border p-5 ${
                isCur
                  ? 'border-[var(--arch-text)] bg-[var(--arch-surface)]'
                  : 'border-[var(--arch-border)] bg-[var(--arch-surface)]'
              }`}
            >
              <div>
                <div className="flex items-center justify-between font-mono text-[10px] text-[var(--arch-text-secondary)]">
                  <span>{isCur ? 'ACTIVE PROJECT' : 'ARCHIVED'}</span>
                  <span>{proj.updatedAt.slice(0, 10)}</span>
                </div>

                <input
                  type="text"
                  aria-label={`Rename ${proj.name}`}
                  value={proj.name}
                  onChange={(e) => renameProject(proj.id, e.target.value)}
                  className="mt-2 w-full border border-transparent bg-transparent text-base font-semibold text-[var(--arch-text)] hover:border-[var(--arch-border)] focus:border-[var(--arch-text)] focus:outline-none"
                />

                <p className="mt-1.5 text-xs leading-relaxed text-[var(--arch-text-secondary)]">
                  {proj.description}
                </p>

                <div className="mt-3 font-mono text-[11px] text-[var(--arch-text-secondary)] tabular-nums">
                  {proj.room.lengthMm}×{proj.room.widthMm}×{proj.room.ceilingHeightMm} mm ·{' '}
                  {proj.room.windows.length} window(s) · {proj.alternatives.length} schemes
                </div>
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--arch-border)] pt-3">
                <button
                  type="button"
                  onClick={() => {
                    selectProject(proj.id);
                    setRoute('studio');
                  }}
                  className="flex items-center gap-1 bg-[var(--arch-text)] px-3 py-1.5 text-xs font-medium text-[var(--arch-surface)] cursor-pointer"
                >
                  <FolderOpen className="h-3.5 w-3.5" /> Open Studio
                </button>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => exportProjectJson(proj)}
                    aria-label={`Export JSON for ${proj.name}`}
                    title="Export JSON"
                    className="border border-[var(--arch-border)] p-1.5 text-[var(--arch-text-secondary)] hover:text-[var(--arch-text)] cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => duplicateProject(proj.id)}
                    aria-label={`Duplicate ${proj.name}`}
                    title="Duplicate"
                    className="border border-[var(--arch-border)] p-1.5 text-[var(--arch-text-secondary)] hover:text-[var(--arch-text)] cursor-pointer"
                  >
                    <Copy className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteProject(proj.id)}
                    aria-label={`Delete ${proj.name}`}
                    title="Delete"
                    className="border border-[var(--arch-border)] p-1.5 text-[var(--arch-text-secondary)] hover:text-red-600 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Design Alternatives Comparison Matrix for Active Project */}
      <section className="border border-[var(--arch-border)] bg-[var(--arch-surface)] p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--arch-border)] pb-4">
          <div>
            <h2 className="font-display text-xl font-semibold text-[var(--arch-text)]">
              Design Alternatives Comparison — {activeProject.name}
            </h2>
            <p className="mt-1 text-xs text-[var(--arch-text-secondary)]">
              Capture the current studio geometry and compare environmental metrics across design iterations.
            </p>
          </div>
          <form onSubmit={handleSaveAlt} className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              placeholder="Scheme name"
              value={altName}
              onChange={(e) => setAltName(e.target.value)}
              className="border border-[var(--arch-border)] bg-[var(--arch-bg)] px-2.5 py-1.5 text-xs text-[var(--arch-text)]"
            />
            <input
              type="text"
              placeholder="Note"
              value={altDesc}
              onChange={(e) => setAltDesc(e.target.value)}
              className="border border-[var(--arch-border)] bg-[var(--arch-bg)] px-2.5 py-1.5 text-xs text-[var(--arch-text)]"
            />
            <button
              type="submit"
              className="bg-[var(--arch-text)] px-3 py-1.5 text-xs font-medium text-[var(--arch-surface)] cursor-pointer"
            >
              Snapshot Current State
            </button>
          </form>
        </div>

        {activeProject.alternatives.length === 0 ? (
          <div className="border border-[var(--arch-border)] bg-[var(--arch-bg)] p-6 text-center text-xs text-[var(--arch-text-secondary)]">
            No saved design alternatives yet. Click "Snapshot Current State" to record this configuration.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[var(--arch-border)] font-mono text-[11px] text-[var(--arch-text-secondary)]">
                <tr>
                  <th className="py-2 pr-4">Scheme</th>
                  <th className="py-2 px-3">Solar Load (kW)</th>
                  <th className="py-2 px-3">Ventilation (ACH)</th>
                  <th className="py-2 px-3">Wall U (W/m²K)</th>
                  <th className="py-2 px-3">Mean Daylight (lux)</th>
                  <th className="py-2 px-3">Sabine RT60 (s)</th>
                  <th className="py-2 pl-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--arch-border)] font-mono tabular-nums">
                {activeProject.alternatives.map((alt) => (
                  <tr key={alt.id}>
                    <td className="py-3 pr-4 font-sans">
                      <div className="font-semibold text-[var(--arch-text)]">{alt.name}</div>
                      <div className="text-[11px] text-[var(--arch-text-secondary)]">{alt.description}</div>
                    </td>
                    <td className="py-3 px-3 text-[#F59E0B]">{alt.metrics.solarExposureKwhM2.toFixed(2)}</td>
                    <td className="py-3 px-3 text-[#06B6D4]">{alt.metrics.ventilationAch.toFixed(1)}</td>
                    <td className="py-3 px-3 text-[#EF4444]">{alt.metrics.wallUValue.toFixed(2)}</td>
                    <td className="py-3 px-3 text-[#EAB308]">{alt.metrics.meanDaylightLux}</td>
                    <td className="py-3 px-3 text-[#8B5CF6]">{alt.metrics.rt60Sec.toFixed(2)}</td>
                    <td className="py-3 pl-3 text-right font-sans">
                      <button
                        type="button"
                        onClick={() => {
                          loadAlternativeIntoProject(alt.id);
                          setRoute('studio');
                        }}
                        className="border border-[var(--arch-border)] px-2.5 py-1 text-[11px] font-medium text-[var(--arch-text)] hover:border-[var(--arch-text)] cursor-pointer"
                      >
                        Load into Studio
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
