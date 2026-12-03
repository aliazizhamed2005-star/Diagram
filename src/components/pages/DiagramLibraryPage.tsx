import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { DIAGRAM_LIBRARY } from '../../data/diagrams';
import { useStudioStore } from '../../state/useStudioStore';
import { InteractiveDiagramRenderer } from '../diagrams/InteractiveDiagramRenderer';
import type { DiagramCategory } from '../../types/archlab';

const CATEGORIES: Array<'All' | DiagramCategory> = [
  'All',
  'Solar architecture',
  'Natural ventilation',
  'Passive cooling',
  'Passive heating',
  'Thermal mass',
  'Building orientation',
  'Solar shading',
  'Daylight',
  'Acoustics',
  'Building envelope',
  'Water management',
  'Sustainable architecture',
];

export const DiagramLibraryPage: React.FC = () => {
  const { selectedDiagramId, setSelectedDiagramId, transferDiagramToStudio } = useStudioStore();
  const [selectedCategory, setSelectedCategory] = useState<'All' | DiagramCategory>('All');
  const [mode, setMode] = useState<'observe' | 'experiment' | 'understand'>('experiment');
  const [paramState, setParamState] = useState<Record<string, Record<string, number>>>(() =>
    Object.fromEntries(DIAGRAM_LIBRARY.map((d) => [d.id, { ...d.defaultParams }]))
  );

  const selectedDiagram = useMemo(
    () => DIAGRAM_LIBRARY.find((d) => d.id === selectedDiagramId) || DIAGRAM_LIBRARY[0],
    [selectedDiagramId]
  );

  useEffect(() => {
    if (selectedCategory !== 'All' && selectedDiagram.category !== selectedCategory) {
      setSelectedCategory('All');
    }
  }, [selectedDiagram.id, selectedDiagram.category, selectedCategory]);

  const filtered = useMemo(() => {
    if (selectedCategory === 'All') return DIAGRAM_LIBRARY;
    return DIAGRAM_LIBRARY.filter((d) => d.category === selectedCategory);
  }, [selectedCategory]);

  const currentParams = paramState[selectedDiagram.id] || selectedDiagram.defaultParams;

  const updateParam = (key: string, val: number) => {
    setParamState((prev) => ({
      ...prev,
      [selectedDiagram.id]: {
        ...(prev[selectedDiagram.id] || selectedDiagram.defaultParams),
        [key]: val,
      },
    }));
  };

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-8 sm:px-8 space-y-6">
      <div className="border-b border-[var(--arch-border)] pb-5">
        <h1 className="font-display text-3xl font-semibold text-[var(--arch-text)]">
          Interactive Diagram Library
        </h1>
        <p className="mt-1.5 max-w-2xl text-sm text-[var(--arch-text-secondary)]">
          Twelve architectural environmental phenomena. Switch between Observe, Experiment, and Understand modes to manipulate parameters and inspect physical responses.
        </p>
      </div>

      {/* Category Filter Bar */}
      <div className="flex flex-wrap items-center gap-1.5">
        {CATEGORIES.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => {
              setSelectedCategory(cat);
              const first = cat === 'All' ? DIAGRAM_LIBRARY[0] : DIAGRAM_LIBRARY.find((d) => d.category === cat);
              if (first) setSelectedDiagramId(first.id);
            }}
            className={`border px-2.5 py-1 text-xs cursor-pointer transition-colors ${
              selectedCategory === cat
                ? 'border-[var(--arch-text)] bg-[var(--arch-text)] text-[var(--arch-surface)] font-medium'
                : 'border-[var(--arch-border)] bg-[var(--arch-surface)] text-[var(--arch-text-secondary)] hover:text-[var(--arch-text)]'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left List of Diagrams */}
        <div className="space-y-2 lg:col-span-4">
          {filtered.map((diag) => {
            const active = diag.id === selectedDiagram.id;
            return (
              <button
                key={diag.id}
                type="button"
                onClick={() => setSelectedDiagramId(diag.id)}
                className={`w-full border p-3.5 text-left transition-colors cursor-pointer ${
                  active
                    ? 'border-[var(--arch-text)] bg-[var(--arch-surface)]'
                    : 'border-[var(--arch-border)] bg-[var(--arch-surface)] hover:border-[var(--arch-text-secondary)]'
                }`}
              >
                <div className="font-mono text-[10px] text-[var(--arch-text-secondary)]">
                  {diag.category}
                </div>
                <div className="mt-1 text-sm font-semibold text-[var(--arch-text)]">{diag.title}</div>
                <p className="mt-1 text-xs text-[var(--arch-text-secondary)] line-clamp-2">
                  {diag.shortDescription}
                </p>
              </button>
            );
          })}
        </div>

        {/* Right Interactive Diagram Workspace */}
        <div className="border border-[var(--arch-border)] bg-[var(--arch-surface)] p-5 lg:col-span-8 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--arch-border)] pb-4">
            <div>
              <div className="font-mono text-[11px] text-[var(--arch-text-secondary)]">
                {selectedDiagram.category}
              </div>
              <h2 className="mt-1 font-display text-xl font-semibold text-[var(--arch-text)]">
                {selectedDiagram.title}
              </h2>
              <p className="mt-1 text-xs text-[var(--arch-text-secondary)]">
                {selectedDiagram.principleSummary}
              </p>
            </div>

            {/* Three Modes: OBSERVE / EXPERIMENT / UNDERSTAND */}
            <div className="flex items-center border border-[var(--arch-border)] bg-[var(--arch-bg)] p-0.5">
              {(['observe', 'experiment', 'understand'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMode(m)}
                  className={`px-3 py-1.5 text-xs font-medium capitalize cursor-pointer ${
                    mode === m
                      ? 'bg-[var(--arch-text)] text-[var(--arch-surface)]'
                      : 'text-[var(--arch-text-secondary)] hover:text-[var(--arch-text)]'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>

          {/* Interactive SVG Diagram Canvas */}
          <InteractiveDiagramRenderer
            diagram={selectedDiagram}
            params={currentParams}
            observeAnimate={mode === 'observe'}
          />

          {/* Mode-Specific Interactive Controls or Technical Explanation */}
          {mode === 'observe' && (
            <div className="border border-[var(--arch-border)] bg-[var(--arch-bg)] p-4">
              <div className="text-xs font-semibold text-[var(--arch-text)]">
                Phenomenon Observation
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-[var(--arch-text-secondary)]">
                {selectedDiagram.shortDescription} Switch to <strong className="text-[var(--arch-text)]">Experiment</strong> mode to adjust physical variables directly, or <strong className="text-[var(--arch-text)]">Understand</strong> to inspect the governing principle.
              </p>
            </div>
          )}

          {mode === 'experiment' && (
            <div className="grid grid-cols-1 gap-4 border border-[var(--arch-border)] bg-[var(--arch-bg)] p-4 sm:grid-cols-2">
              {selectedDiagram.controls.map((ctrl) => {
                const val = currentParams[ctrl.key] ?? ctrl.min;
                return (
                  <label key={ctrl.key} className="block">
                    <div className="mb-1 flex justify-between text-xs text-[var(--arch-text-secondary)]">
                      <span>{ctrl.label}</span>
                      <span className="font-mono text-[var(--arch-text)] tabular-nums">
                        {val} {ctrl.unit}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={ctrl.min}
                      max={ctrl.max}
                      step={ctrl.step}
                      value={val}
                      onChange={(e) => updateParam(ctrl.key, Number(e.target.value))}
                      className="arch-slider w-full"
                    />
                  </label>
                );
              })}
            </div>
          )}

          {mode === 'understand' && (
            <div className="space-y-4 border border-[var(--arch-border)] bg-[var(--arch-bg)] p-4">
              <div>
                <div className="text-xs font-semibold text-[var(--arch-text)]">
                  Technical Explanation
                </div>
                <p className="mt-1 text-xs leading-relaxed text-[var(--arch-text-secondary)]">
                  {selectedDiagram.technicalExplanation}
                </p>
              </div>
              <div>
                <div className="text-xs font-semibold text-[var(--arch-text)]">
                  Suggested Experiments
                </div>
                <ul className="mt-1 list-disc pl-4 text-xs text-[var(--arch-text-secondary)] space-y-1">
                  {selectedDiagram.suggestedExperiments.map((s) => (
                    <li key={s}>{s}</li>
                  ))}
                </ul>
              </div>
              <div className="font-mono text-[11px] text-[var(--arch-text-secondary)]">
                Assumptions: {selectedDiagram.assumptions}
              </div>
            </div>
          )}

          {/* Footer Action */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--arch-border)] pt-4">
            <div className="font-mono text-[11px] text-[var(--arch-text-secondary)]">
              Related: {selectedDiagram.relatedPrinciples.join(' · ')}
            </div>
            <button
              type="button"
              onClick={() => {
                transferDiagramToStudio(selectedDiagram.id, currentParams);
              }}
              className="flex items-center gap-1.5 bg-[var(--arch-text)] px-4 py-2 text-xs font-medium text-[var(--arch-surface)] hover:opacity-90 cursor-pointer"
            >
              Test in Simulation Studio <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
