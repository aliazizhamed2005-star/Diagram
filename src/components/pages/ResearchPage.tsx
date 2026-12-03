import React from 'react';
import { ArrowRight } from 'lucide-react';
import { RESEARCH_NOTES } from '../../data/research';
import { useStudioStore } from '../../state/useStudioStore';

export const ResearchPage: React.FC = () => {
  const { setRoute, setActiveModule } = useStudioStore();

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-8 sm:px-8 space-y-8">
      <div className="border-b border-[var(--arch-border)] pb-5">
        <h1 className="font-display text-3xl font-semibold text-[var(--arch-text)]">
          Research & Simulation Methodology
        </h1>
        <p className="mt-1.5 max-w-3xl text-sm text-[var(--arch-text-secondary)]">
          ARCH/LAB prioritizes scientific transparency. Every simulation module exposes its governing equations, simplified boundary assumptions, and physical limitations—never presenting educational estimates as validated CFD or licensed engineering sign-off.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {RESEARCH_NOTES.map((note) => (
          <article
            key={note.id}
            className="flex flex-col justify-between border border-[var(--arch-border)] bg-[var(--arch-surface)] p-6 space-y-5"
          >
            <div className="space-y-4">
              <div className="flex items-center justify-between font-mono text-[11px] text-[var(--arch-text-secondary)]">
                <span>{note.domain}</span>
                <span>{note.date}</span>
              </div>

              <h2 className="font-display text-xl font-semibold text-[var(--arch-text)]">
                {note.title}
              </h2>

              <p className="text-xs leading-relaxed text-[var(--arch-text-secondary)]">
                {note.abstract}
              </p>

              {/* Governing Equations */}
              <div className="space-y-2">
                <div className="text-xs font-semibold text-[var(--arch-text)]">
                  Governing Formulations
                </div>
                {note.equations.map((eq) => (
                  <div
                    key={eq.label}
                    className="border border-[var(--arch-border)] bg-[var(--arch-bg)] p-3"
                  >
                    <div className="text-[11px] font-medium text-[var(--arch-text-secondary)]">
                      {eq.label}
                    </div>
                    <div className="mt-1 font-mono text-xs font-semibold text-[var(--arch-text)]">
                      {eq.formula}
                    </div>
                    <div className="mt-1 font-mono text-[10px] text-[var(--arch-text-secondary)]">
                      {eq.variables}
                    </div>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 pt-1">
                <div>
                  <div className="text-xs font-semibold text-[var(--arch-text)]">
                    Model Assumptions
                  </div>
                  <ul className="mt-1.5 list-disc pl-4 space-y-1 text-xs text-[var(--arch-text-secondary)]">
                    {note.assumptions.map((a) => (
                      <li key={a}>{a}</li>
                    ))}
                  </ul>
                </div>
                <div>
                  <div className="text-xs font-semibold text-[var(--arch-text)]">
                    Explicit Limitations
                  </div>
                  <ul className="mt-1.5 list-disc pl-4 space-y-1 text-xs text-[var(--arch-text-secondary)]">
                    {note.limitations.map((l) => (
                      <li key={l}>{l}</li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between border-t border-[var(--arch-border)] pt-4">
              <span className="font-mono text-[11px] text-[var(--arch-text-secondary)]">
                {note.author}
              </span>
              <button
                type="button"
                onClick={() => {
                  setActiveModule(note.linkedModule);
                  setRoute('studio');
                }}
                className="flex items-center gap-1.5 bg-[var(--arch-text)] px-3.5 py-1.5 text-xs font-medium text-[var(--arch-surface)] cursor-pointer"
              >
                Inspect in Studio <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
};
