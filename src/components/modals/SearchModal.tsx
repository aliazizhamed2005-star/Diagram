import React, { useMemo, useState } from 'react';
import { Search, X } from 'lucide-react';
import { useStudioStore } from '../../state/useStudioStore';
import { DIAGRAM_LIBRARY } from '../../data/diagrams';
import { LEARNING_LESSONS } from '../../data/lessons';
import { RESEARCH_NOTES } from '../../data/research';

export const SearchModal: React.FC = () => {
  const {
    searchOpen,
    setSearchOpen,
    projects,
    allMaterials,
    setRoute,
    selectProject,
    setActiveModule,
    setSelectedDiagramId,
    setSelectedLessonId,
  } = useStudioStore();
  const [query, setQuery] = useState('');

  const results = useMemo(() => {
    const q = query.toLowerCase().trim();
    const diagHits = DIAGRAM_LIBRARY.filter(
      (d) => !q || d.title.toLowerCase().includes(q) || d.category.toLowerCase().includes(q)
    ).slice(0, 4);
    const lessonHits = LEARNING_LESSONS.filter(
      (l) => !q || l.title.toLowerCase().includes(q) || l.category.toLowerCase().includes(q)
    ).slice(0, 3);
    const projHits = projects
      .filter((p) => !q || p.name.toLowerCase().includes(q))
      .slice(0, 3);
    const matHits = allMaterials
      .filter((m) => !q || m.name.toLowerCase().includes(q) || m.category.toLowerCase().includes(q))
      .slice(0, 3);
    const resHits = RESEARCH_NOTES.filter(
      (r) => !q || r.title.toLowerCase().includes(q) || r.domain.toLowerCase().includes(q)
    ).slice(0, 2);

    return { diagHits, lessonHits, projHits, matHits, resHits };
  }, [query, projects, allMaterials]);

  if (!searchOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Search ARCH/LAB"
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/45 p-4 pt-16"
    >
      <div className="w-full max-w-2xl border border-[var(--arch-border)] bg-[var(--arch-surface)]">
        <div className="flex items-center gap-2 border-b border-[var(--arch-border)] px-4 py-3">
          <Search className="h-4 w-4 text-[var(--arch-text-secondary)]" />
          <input
            type="text"
            autoFocus
            placeholder="Search simulations, diagrams, materials, lessons, or projects..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="flex-1 bg-transparent text-sm text-[var(--arch-text)] focus:outline-none"
          />
          <button
            type="button"
            onClick={() => setSearchOpen(false)}
            aria-label="Close search"
            className="p-1 text-[var(--arch-text-secondary)] hover:text-[var(--arch-text)] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-[65vh] overflow-y-auto divide-y divide-[var(--arch-border)] p-4 space-y-3">
          <div>
            <div className="mb-1.5 text-[11px] font-medium text-[var(--arch-text-secondary)]">
              Interactive Diagrams
            </div>
            {results.diagHits.map((d) => (
              <button
                key={d.id}
                type="button"
                onClick={() => {
                  setSelectedDiagramId(d.id);
                  setRoute('library');
                  setSearchOpen(false);
                }}
                className="flex w-full items-center justify-between py-1.5 text-left text-xs text-[var(--arch-text)] hover:underline cursor-pointer"
              >
                <span>{d.title}</span>
                <span className="font-mono text-[10px] text-[var(--arch-text-secondary)]">{d.category}</span>
              </button>
            ))}
          </div>

          <div className="pt-3">
            <div className="mb-1.5 text-[11px] font-medium text-[var(--arch-text-secondary)]">
              Projects
            </div>
            {results.projHits.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => {
                  selectProject(p.id);
                  setRoute('studio');
                  setSearchOpen(false);
                }}
                className="flex w-full items-center justify-between py-1.5 text-left text-xs text-[var(--arch-text)] hover:underline cursor-pointer"
              >
                <span>{p.name}</span>
                <span className="font-mono text-[10px] text-[var(--arch-text-secondary)]">Open in Studio</span>
              </button>
            ))}
          </div>

          <div className="pt-3">
            <div className="mb-1.5 text-[11px] font-medium text-[var(--arch-text-secondary)]">
              Learning Lab & Research
            </div>
            {results.lessonHits.map((l) => (
              <button
                key={l.id}
                type="button"
                onClick={() => {
                  setSelectedLessonId(l.id);
                  setRoute('learning');
                  setSearchOpen(false);
                }}
                className="flex w-full items-center justify-between py-1.5 text-left text-xs text-[var(--arch-text)] hover:underline cursor-pointer"
              >
                <span>{l.title}</span>
                <span className="font-mono text-[10px] text-[var(--arch-text-secondary)]">Lesson</span>
              </button>
            ))}
            {results.resHits.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => {
                  setRoute('research');
                  setSearchOpen(false);
                }}
                className="flex w-full items-center justify-between py-1.5 text-left text-xs text-[var(--arch-text)] hover:underline cursor-pointer"
              >
                <span>{r.title}</span>
                <span className="font-mono text-[10px] text-[var(--arch-text-secondary)]">Paper</span>
              </button>
            ))}
          </div>

          <div className="pt-3">
            <div className="mb-1.5 text-[11px] font-medium text-[var(--arch-text-secondary)]">
              Materials
            </div>
            {results.matHits.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => {
                  setRoute('studio');
                  setActiveModule('materials');
                  setSearchOpen(false);
                }}
                className="flex w-full items-center justify-between py-1.5 text-left text-xs text-[var(--arch-text)] hover:underline cursor-pointer"
              >
                <span>{m.name}</span>
                <span className="font-mono text-[10px] text-[var(--arch-text-secondary)]">
                  λ={m.thermalConductivity} W/mK
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
