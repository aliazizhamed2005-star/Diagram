import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRight, BookmarkPlus } from 'lucide-react';
import { LEARNING_LESSONS } from '../../data/lessons';
import { createInitialDemoProject } from '../../data/sampleProject';
import { runSolarSimulation } from '../../calculations/solar';
import { runWindSimulation } from '../../calculations/ventilation';
import { runThermalSimulation } from '../../calculations/thermal';
import { runAcousticSimulation } from '../../calculations/acoustics';
import { useStudioStore } from '../../state/useStudioStore';

export const LearningLabPage: React.FC = () => {
  const {
    materialsById,
    setRoute,
    setActiveModule,
    selectedLessonId,
    setSelectedLessonId,
    updateRoom,
    updateSolar,
    updateWind,
    saveDiagramSnapshot,
    notify,
  } = useStudioStore();

  const selectedLesson = useMemo(
    () => LEARNING_LESSONS.find((l) => l.id === selectedLessonId) || LEARNING_LESSONS[0],
    [selectedLessonId]
  );
  const [activeStepIdx, setActiveStepIdx] = useState(0);

  // Local isolated interactive lab room state so students can experiment freely before saving to Studio
  const [orientationDeg, setOrientationDeg] = useState(0);
  const [hourDecimal, setHourDecimal] = useState(12.0);
  const [month, setMonth] = useState(6);
  const [overhangDepthMm, setOverhangDepthMm] = useState(600);
  const [windDirectionDeg, setWindDirectionDeg] = useState(205);
  const [windowOpenPct, setWindowOpenPct] = useState(75);
  const [insulationThicknessMm, setInsulationThicknessMm] = useState(100);
  const [ceilingMaterialId, setCeilingMaterialId] = useState('mat_plaster_lime');

  const labProject = useMemo(() => {
    const base = createInitialDemoProject();
    return {
      ...base,
      room: {
        ...base.room,
        orientationDeg,
        insulationThicknessMm,
        ceilingMaterialId,
        windows: [
          {
            ...base.room.windows[0],
            overhangDepthMm,
            openPercentage: windowOpenPct,
          },
        ],
      },
      solar: { ...base.solar, month, day: 21, hourDecimal },
      wind: { ...base.wind, directionDeg: windDirectionDeg },
    };
  }, [
    orientationDeg,
    hourDecimal,
    month,
    overhangDepthMm,
    windDirectionDeg,
    windowOpenPct,
    insulationThicknessMm,
    ceilingMaterialId,
  ]);

  useEffect(() => {
    setActiveStepIdx(0);
    const firstPreset = selectedLesson.steps[0]?.applyPreset;
    if (firstPreset) {
      if (firstPreset.orientationDeg !== undefined) setOrientationDeg(firstPreset.orientationDeg);
      if (firstPreset.hourDecimal !== undefined) setHourDecimal(firstPreset.hourDecimal);
      if (firstPreset.month !== undefined) setMonth(firstPreset.month);
      if (firstPreset.overhangDepthMm !== undefined) setOverhangDepthMm(firstPreset.overhangDepthMm);
      if (firstPreset.windDirectionDeg !== undefined) setWindDirectionDeg(firstPreset.windDirectionDeg);
      if (firstPreset.windowOpenPct !== undefined) setWindowOpenPct(firstPreset.windowOpenPct);
      if (firstPreset.insulationThicknessMm !== undefined) setInsulationThicknessMm(firstPreset.insulationThicknessMm);
      if (firstPreset.ceilingMaterialId !== undefined) setCeilingMaterialId(firstPreset.ceilingMaterialId);
    }
  }, [selectedLesson]);

  const solarRes = useMemo(
    () => runSolarSimulation(labProject.room, labProject.solar, materialsById),
    [labProject, materialsById]
  );
  const windRes = useMemo(
    () => runWindSimulation(labProject.room, labProject.wind),
    [labProject]
  );
  const thermalRes = useMemo(
    () => runThermalSimulation(labProject.room, labProject.thermal, materialsById, solarRes.totalSolarGainW),
    [labProject, materialsById, solarRes.totalSolarGainW]
  );
  const acousticRes = useMemo(
    () => runAcousticSimulation(labProject.room, labProject.acoustics, materialsById),
    [labProject, materialsById]
  );

  // Orientation comparison curve (South 0°, SE -45°, West +90°, North 180°)
  const orientationComparison = useMemo(() => {
    return [
      { label: 'South (0°)', deg: 0 },
      { label: 'SE (-45°)', deg: 315 },
      { label: 'East (-90°)', deg: 270 },
      { label: 'West (+90°)', deg: 90 },
    ].map((o) => {
      const r = runSolarSimulation(
        { ...labProject.room, orientationDeg: o.deg },
        labProject.solar,
        materialsById
      );
      return {
        label: o.label,
        deg: o.deg,
        sunlitM2: r.totalSunlitFloorAreaM2,
        gainW: r.totalSolarGainW,
      };
    });
  }, [labProject, materialsById]);

  const applyStepPreset = (idx: number) => {
    setActiveStepIdx(idx);
    const step = selectedLesson.steps[idx];
    const p = step?.applyPreset;
    if (!p) return;
    if (p.orientationDeg !== undefined) setOrientationDeg(p.orientationDeg);
    if (p.hourDecimal !== undefined) setHourDecimal(p.hourDecimal);
    if (p.month !== undefined) setMonth(p.month);
    if (p.overhangDepthMm !== undefined) setOverhangDepthMm(p.overhangDepthMm);
    if (p.windDirectionDeg !== undefined) setWindDirectionDeg(p.windDirectionDeg);
    if (p.windowOpenPct !== undefined) setWindowOpenPct(p.windowOpenPct);
    if (p.insulationThicknessMm !== undefined) setInsulationThicknessMm(p.insulationThicknessMm);
    if (p.ceilingMaterialId !== undefined) setCeilingMaterialId(p.ceilingMaterialId);
  };

  const handleSaveExperimentToProject = () => {
    updateRoom((r) => ({
      ...r,
      orientationDeg,
      insulationThicknessMm,
      ceilingMaterialId,
      windows: r.windows.map((w, i) =>
        i === 0 ? { ...w, overhangDepthMm, openPercentage: windowOpenPct } : w
      ),
    }));
    updateSolar({ month, hourDecimal });
    updateWind({ directionDeg: windDirectionDeg });
    saveDiagramSnapshot(
      `Lab: ${selectedLesson.title}`,
      `Orientation ${orientationDeg}° · Gain ${solarRes.totalSolarGainW} W · ${windRes.estimatedAch.toFixed(1)} ACH`
    );
    notify('Saved Learning Lab experiment settings to active project');
  };

  const patch = solarRes.windowPatches[0];

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-8 sm:px-8 space-y-6">
      <div className="border-b border-[var(--arch-border)] pb-5">
        <h1 className="font-display text-3xl font-semibold text-[var(--arch-text)]">
          Learning Lab
        </h1>
        <p className="mt-1.5 max-w-2xl text-sm text-[var(--arch-text-secondary)]">
          Guided architectural physics experiments. Manipulate room orientation, time, openings, and envelope materials to verify principles directly.
        </p>
      </div>

      {/* Lesson Selector Strip */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-4">
        {LEARNING_LESSONS.map((lesson) => {
          const active = lesson.id === selectedLesson.id;
          return (
            <button
              key={lesson.id}
              type="button"
              onClick={() => {
                setSelectedLessonId(lesson.id);
              }}
              className={`border p-4 text-left transition-colors cursor-pointer ${
                active
                  ? 'border-[var(--arch-text)] bg-[var(--arch-surface)]'
                  : 'border-[var(--arch-border)] bg-[var(--arch-surface)] hover:border-[var(--arch-text-secondary)]'
              }`}
            >
              <div className="font-mono text-[10px] text-[var(--arch-text-secondary)]">
                {lesson.category} · {lesson.difficulty}
              </div>
              <div className="mt-1.5 text-sm font-semibold text-[var(--arch-text)]">{lesson.title}</div>
              <div className="mt-2 font-mono text-[11px] text-[var(--arch-text-secondary)]">
                {lesson.durationLabel}
              </div>
            </button>
          );
        })}
      </div>

      {/* Active Lesson Split Workspace */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Guided Steps & Case Study */}
        <div className="space-y-5 lg:col-span-5">
          <div className="border border-[var(--arch-border)] bg-[var(--arch-surface)] p-5 space-y-4">
            <div>
              <div className="font-mono text-[11px] text-[var(--arch-text-secondary)]">
                {selectedLesson.category}
              </div>
              <h2 className="mt-1 font-display text-xl font-semibold text-[var(--arch-text)]">
                {selectedLesson.title}
              </h2>
              <p className="mt-2 text-xs leading-relaxed text-[var(--arch-text-secondary)]">
                {selectedLesson.overview}
              </p>
            </div>

            <div className="space-y-2 border-t border-[var(--arch-border)] pt-4">
              <div className="text-xs font-semibold text-[var(--arch-text)]">Guided Steps</div>
              {selectedLesson.steps.map((step, idx) => {
                const isCur = idx === activeStepIdx;
                return (
                  <button
                    key={step.id}
                    type="button"
                    onClick={() => applyStepPreset(idx)}
                    className={`w-full border p-3 text-left transition-colors cursor-pointer ${
                      isCur
                        ? 'border-[var(--arch-text)] bg-[var(--arch-bg)]'
                        : 'border-[var(--arch-border)] hover:border-[var(--arch-text-secondary)]'
                    }`}
                  >
                    <div className="text-xs font-semibold text-[var(--arch-text)]">{step.title}</div>
                    <div className="mt-1 text-[11px] text-[var(--arch-text-secondary)]">
                      {step.instruction}
                    </div>
                    {isCur && (
                      <p className="mt-2 border-t border-[var(--arch-border)] pt-2 text-xs leading-relaxed text-[var(--arch-text)]">
                        {step.explanation}
                      </p>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Architectural Case Study */}
          <div className="border border-[var(--arch-border)] bg-[var(--arch-surface)] p-5">
            <div className="font-mono text-[10px] text-[var(--arch-text-secondary)]">
              Architectural Precedent · {selectedLesson.caseStudy.location}
            </div>
            <h3 className="mt-1 text-sm font-semibold text-[var(--arch-text)]">
              {selectedLesson.caseStudy.building}
            </h3>
            <div className="text-xs text-[var(--arch-text-secondary)]">
              {selectedLesson.caseStudy.architect}
            </div>
            <p className="mt-2 text-xs leading-relaxed text-[var(--arch-text)]">
              {selectedLesson.caseStudy.insight}
            </p>
          </div>
        </div>

        {/* Right: Interactive Room Plan & Comparison Lab */}
        <div className="border border-[var(--arch-border)] bg-[var(--arch-surface)] p-5 lg:col-span-7 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--arch-border)] pb-3">
            <div>
              <h3 className="text-sm font-semibold text-[var(--arch-text)]">
                Interactive Room Sandbox
              </h3>
              <p className="font-mono text-[11px] text-[var(--arch-text-secondary)]">
                Orientation {orientationDeg}° · {month === 6 ? 'June 21' : month === 12 ? 'Dec 21' : 'Mar 21'} · {Math.floor(hourDecimal)}:{String(Math.round((hourDecimal % 1) * 60)).padStart(2, '0')}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleSaveExperimentToProject}
                className="flex items-center gap-1.5 border border-[var(--arch-border)] px-3 py-1.5 text-xs font-medium text-[var(--arch-text)] hover:border-[var(--arch-text)] cursor-pointer"
              >
                <BookmarkPlus className="h-3.5 w-3.5" /> Save Experiment
              </button>
              <button
                type="button"
                onClick={() => {
                  handleSaveExperimentToProject();
                  setActiveModule(selectedLesson.module);
                  setRoute('studio');
                }}
                className="flex items-center gap-1.5 bg-[var(--arch-text)] px-3 py-1.5 text-xs font-medium text-[var(--arch-surface)] cursor-pointer"
              >
                Open in Studio <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {/* Live Floor Plan SVG showing rotated building & sun patch / airflow */}
          <svg viewBox="-1600 -1400 9200 7300" className="h-64 w-full border border-[var(--arch-border)] bg-[var(--arch-bg)]">
            <g transform={`rotate(${orientationDeg} 3000 2250)`}>
              <rect x={0} y={0} width={6000} height={4500} fill="var(--arch-surface)" stroke="var(--arch-text)" strokeWidth={180} />
              {/* Primary South Window */}
              <rect x={1400} y={4410} width={3200} height={180} fill="#0284C7" />
              {/* Sunlight Floor Patch */}
              {patch && patch.floorPolygonMm.length >= 3 && (
                <polygon
                  points={patch.floorPolygonMm.map((p) => `${p.x},${p.y}`).join(' ')}
                  fill="rgba(245, 158, 11, 0.38)"
                  stroke="#F59E0B"
                  strokeWidth={60}
                />
              )}
            </g>
            {/* True North marker */}
            <text x={3000} y={-850} textAnchor="middle" className="fill-[var(--arch-text-secondary)] font-mono text-[320px]">
              N (0°)
            </text>
          </svg>

          {/* Interactive Sliders */}
          <div className="grid grid-cols-1 gap-4 border border-[var(--arch-border)] bg-[var(--arch-bg)] p-4 sm:grid-cols-2">
            <label className="block">
              <div className="mb-1 flex justify-between text-xs text-[var(--arch-text-secondary)]">
                <span>Building Orientation</span>
                <span className="font-mono text-[var(--arch-text)]">{orientationDeg}°</span>
              </div>
              <input
                type="range"
                min={0}
                max={355}
                step={5}
                value={orientationDeg}
                onChange={(e) => setOrientationDeg(Number(e.target.value))}
                className="arch-slider w-full"
              />
            </label>

            <label className="block">
              <div className="mb-1 flex justify-between text-xs text-[var(--arch-text-secondary)]">
                <span>Time of Day</span>
                <span className="font-mono text-[var(--arch-text)]">{hourDecimal.toFixed(1)} h</span>
              </div>
              <input
                type="range"
                min={6}
                max={19}
                step={0.5}
                value={hourDecimal}
                onChange={(e) => setHourDecimal(Number(e.target.value))}
                className="arch-slider w-full"
              />
            </label>

            <label className="block">
              <div className="mb-1 flex justify-between text-xs text-[var(--arch-text-secondary)]">
                <span>Overhang Depth</span>
                <span className="font-mono text-[var(--arch-text)]">{overhangDepthMm} mm</span>
              </div>
              <input
                type="range"
                min={0}
                max={1600}
                step={50}
                value={overhangDepthMm}
                onChange={(e) => setOverhangDepthMm(Number(e.target.value))}
                className="arch-slider w-full"
              />
            </label>

            <label className="block">
              <div className="mb-1 flex justify-between text-xs text-[var(--arch-text-secondary)]">
                <span>Wall Insulation</span>
                <span className="font-mono text-[var(--arch-text)]">{insulationThicknessMm} mm</span>
              </div>
              <input
                type="range"
                min={0}
                max={220}
                step={20}
                value={insulationThicknessMm}
                onChange={(e) => setInsulationThicknessMm(Number(e.target.value))}
                className="arch-slider w-full"
              />
            </label>
          </div>

          {/* Live Readouts & Orientation Comparison Table */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 font-mono text-xs tabular-nums">
            <div className="border border-[var(--arch-border)] p-3">
              <div className="text-[10px] text-[var(--arch-text-secondary)]">Solar Gain</div>
              <div className="mt-1 text-base font-semibold text-[#F59E0B]">{solarRes.totalSolarGainW} W</div>
            </div>
            <div className="border border-[var(--arch-border)] p-3">
              <div className="text-[10px] text-[var(--arch-text-secondary)]">Ventilation</div>
              <div className="mt-1 text-base font-semibold text-[#06B6D4]">{windRes.estimatedAch.toFixed(1)} ACH</div>
            </div>
            <div className="border border-[var(--arch-border)] p-3">
              <div className="text-[10px] text-[var(--arch-text-secondary)]">Wall U-Value</div>
              <div className="mt-1 text-base font-semibold text-[#EF4444]">{thermalRes.opaqueWallUValueWm2K.toFixed(2)}</div>
            </div>
            <div className="border border-[var(--arch-border)] p-3">
              <div className="text-[10px] text-[var(--arch-text-secondary)]">Sabine RT60</div>
              <div className="mt-1 text-base font-semibold text-[#8B5CF6]">{acousticRes.rt60SabineSec.toFixed(2)} s</div>
            </div>
          </div>

          <div>
            <div className="mb-2 text-xs font-semibold text-[var(--arch-text)]">
              Orientation Comparison (at {hourDecimal.toFixed(1)} h)
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 font-mono text-[11px] tabular-nums">
              {orientationComparison.map((item) => (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => setOrientationDeg(item.deg)}
                  className={`border p-2.5 text-left cursor-pointer ${
                    orientationDeg === item.deg
                      ? 'border-[var(--arch-text)] bg-[var(--arch-bg)]'
                      : 'border-[var(--arch-border)]'
                  }`}
                >
                  <div className="font-semibold text-[var(--arch-text)]">{item.label}</div>
                  <div className="mt-1 text-[var(--arch-text-secondary)]">
                    Sunlit: {item.sunlitM2.toFixed(2)} m²
                  </div>
                  <div className="text-[#F59E0B]">{item.gainW} W</div>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
