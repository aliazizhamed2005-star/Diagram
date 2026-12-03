import React, { useState } from 'react';
import { ArrowRight, Compass, Lightbulb, Sun, Thermometer, Volume2, Wind } from 'lucide-react';
import { useStudioStore } from '../../state/useStudioStore';
import { calculateSolarPosition } from '../../calculations/solar';
import { RESEARCH_NOTES } from '../../data/research';
import type { SimulationModule } from '../../types/archlab';

const FEATURED_EXPERIMENTS: Array<{
  id: string;
  module: SimulationModule;
  title: string;
  subtitle: string;
  accent: string;
  icon: React.FC<{ className?: string }>;
}> = [
  {
    id: 'exp_solar',
    module: 'solar',
    title: 'Solar penetration in a room',
    subtitle: 'Track astronomical sun altitude, floor sunlight polygons, and seasonal overhang cutoffs.',
    accent: '#F59E0B',
    icon: Sun,
  },
  {
    id: 'exp_wind',
    module: 'wind',
    title: 'Natural cross ventilation',
    subtitle: 'Inspect facade pressure coefficients (Cp), airflow streamlines, and air exchange rates.',
    accent: '#06B6D4',
    icon: Wind,
  },
  {
    id: 'exp_thermal',
    module: 'thermal',
    title: 'Thermal performance of a building envelope',
    subtitle: 'Compare wall assemblies, insulation thickness, U-values, and conductive heat balance.',
    accent: '#EF4444',
    icon: Thermometer,
  },
  {
    id: 'exp_daylight',
    module: 'daylight',
    title: 'Daylight distribution',
    subtitle: 'Evaluate workplane illuminance (lux), daylight factor uniformity, and glare zones.',
    accent: '#EAB308',
    icon: Lightbulb,
  },
  {
    id: 'exp_acoustics',
    module: 'acoustics',
    title: 'Acoustic behavior of an interior',
    subtitle: 'Trace 1st-order wall reflections, room axial modes, and Sabine RT60 decay.',
    accent: '#8B5CF6',
    icon: Volume2,
  },
];

export const ExplorePage: React.FC = () => {
  const {
    setRoute,
    setActiveModule,
    setViewportMode,
    projects,
    selectProject,
    activeProject,
    solarResult,
    windResult,
    thermalResult,
    daylightResult,
    acousticResult,
  } = useStudioStore();

  // Interactive Hero Micro-Sandbox state (linked directly to real solar math)
  const [heroHour, setHeroHour] = useState(11.5);
  const [heroMonth, setHeroMonth] = useState(6);
  const [heroOverhang, setHeroOverhang] = useState(600);
  const [heroWindAngle, setHeroWindAngle] = useState(205);

  const heroSun = calculateSolarPosition(47.37, 8.54, heroMonth, 21, heroHour);
  const tanAlt = Math.tan((Math.max(4, heroSun.altitudeDeg) * Math.PI) / 180);
  const winTopY = 82;
  const winBotY = 172;
  const floorY = 216;
  const wallX = 335;
  const ohPx = heroOverhang * 0.048;
  const topFloorX = Math.max(75, wallX + ohPx - (floorY - winTopY) / tanAlt);
  const botFloorX = Math.max(75, wallX - (floorY - winBotY) / tanAlt);

  const launchExperiment = (module: SimulationModule) => {
    setActiveModule(module);
    setViewportMode('plan');
    setRoute('studio');
  };

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-8 sm:px-8 space-y-14">
      {/* HERO SECTION */}
      <section className="grid grid-cols-1 items-stretch gap-8 border-b border-[var(--arch-border)] pb-12 lg:grid-cols-12">
        <div className="flex flex-col justify-between lg:col-span-6 space-y-6">
          <div>
            <div className="font-mono text-xs text-[var(--arch-text-secondary)]">
              ARCH/LAB · Environmental Architecture Research Platform
            </div>
            <h1 className="mt-3 max-w-xl font-display text-4xl font-semibold tracking-tight text-[var(--arch-text)] sm:text-5xl leading-[1.1] [text-wrap:balance]">
              Understand architecture through experimentation.
            </h1>
            <p className="mt-4 max-w-lg text-base leading-relaxed text-[var(--arch-text-secondary)]">
              Explore the relationship between space, climate, materials and environmental forces through interactive architectural simulations.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => launchExperiment('solar')}
              className="bg-[var(--arch-text)] px-5 py-2.5 text-sm font-medium text-[var(--arch-surface)] hover:opacity-90 transition-opacity cursor-pointer"
            >
              Start Experimenting
            </button>
            <button
              type="button"
              onClick={() => setRoute('studio')}
              className="border border-[var(--arch-border)] bg-[var(--arch-surface)] px-5 py-2.5 text-sm font-medium text-[var(--arch-text)] hover:border-[var(--arch-text)] transition-colors cursor-pointer"
            >
              Open Simulation Studio
            </button>
          </div>

          <div className="grid grid-cols-3 gap-4 border-t border-[var(--arch-border)] pt-5 font-mono text-xs tabular-nums">
            <div>
              <div className="text-[var(--arch-text-secondary)]">Default Chamber</div>
              <div className="mt-0.5 font-medium text-[var(--arch-text)]">6.0 × 4.5 × 3.0 m</div>
            </div>
            <div>
              <div className="text-[var(--arch-text-secondary)]">Active Modules</div>
              <div className="mt-0.5 font-medium text-[var(--arch-text)]">5 Physics Solvers</div>
            </div>
            <div>
              <div className="text-[var(--arch-text-secondary)]">Diagram Library</div>
              <div className="mt-0.5 font-medium text-[var(--arch-text)]">12 Categories</div>
            </div>
          </div>
        </div>

        {/* Live Interactive Hero Experiment Canvas */}
        <div className="flex flex-col justify-between border border-[var(--arch-border)] bg-[var(--arch-surface)] p-5 lg:col-span-6">
          <div className="flex items-center justify-between border-b border-[var(--arch-border)] pb-3">
            <div>
              <h2 className="text-sm font-semibold text-[var(--arch-text)]">
                Live Section Experiment — Solar & Wind Coupling
              </h2>
              <p className="font-mono text-[11px] text-[var(--arch-text-secondary)]">
                Zurich 47.4°N · {heroMonth === 6 ? 'June 21' : heroMonth === 12 ? 'Dec 21' : 'Mar 21'} · {Math.floor(heroHour)}:{String(Math.round((heroHour % 1) * 60)).padStart(2, '0')}
              </p>
            </div>
            <button
              type="button"
              onClick={() => launchExperiment('solar')}
              className="flex items-center gap-1 text-xs font-medium text-[var(--arch-text)] hover:underline cursor-pointer"
            >
              Full 3D Studio <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <svg viewBox="0 0 460 240" className="my-3 w-full border border-[var(--arch-border)] bg-[var(--arch-bg)]">
            {/* Room section outline */}
            <rect x="70" y="64" width="265" height="152" fill="var(--arch-surface)" stroke="var(--arch-text)" strokeWidth="2" />
            <rect x="64" y="54" width="277" height="12" fill="var(--arch-text)" fillOpacity="0.85" />
            {/* South window glazing */}
            <line x1={wallX} y1={winTopY} x2={wallX} y2={winBotY} stroke="#0284C7" strokeWidth="4" />
            {/* Adjustable overhang */}
            <rect x={wallX} y={winTopY - 6} width={ohPx} height="7" fill="var(--arch-text)" />
            {/* Sunlight penetration wedge */}
            {heroSun.isDaylight && botFloorX > topFloorX && (
              <polygon
                points={`${wallX},${winTopY} ${topFloorX},${floorY} ${botFloorX},${floorY} ${wallX},${winBotY}`}
                fill="rgba(245, 158, 11, 0.30)"
              />
            )}
            {heroSun.isDaylight && (
              <>
                <line
                  x1={wallX + ohPx + 70}
                  y1={winTopY - 70 * tanAlt}
                  x2={topFloorX}
                  y2={floorY}
                  stroke="#F59E0B"
                  strokeWidth="1.5"
                  strokeDasharray="4 3"
                />
                <circle cx={wallX + 85} cy={Math.max(20, winTopY - 65 * tanAlt)} r="7" fill="#F59E0B" />
              </>
            )}
            {/* Wind streamline */}
            <path
              d={`M 425 ${135 + Math.sin((heroWindAngle * Math.PI) / 180) * 18} C 310 120, 195 145, 35 125`}
              fill="none"
              stroke="#06B6D4"
              strokeWidth="2"
              strokeDasharray="7 5"
            />
            <text x="82" y="42" className="fill-[var(--arch-text)] font-mono text-[11px]">
              Sun Alt: {heroSun.altitudeDeg.toFixed(1)}° · Az: {heroSun.azimuthDeg.toFixed(0)}°
            </text>
          </svg>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <label className="block">
              <div className="mb-1 flex justify-between text-[11px] text-[var(--arch-text-secondary)]">
                <span>Time of Day</span>
                <span className="font-mono text-[var(--arch-text)] tabular-nums">{heroHour.toFixed(1)} h</span>
              </div>
              <input
                type="range"
                min={6}
                max={19}
                step={0.5}
                value={heroHour}
                onChange={(e) => setHeroHour(Number(e.target.value))}
                className="arch-slider w-full"
              />
            </label>

            <label className="block">
              <div className="mb-1 flex justify-between text-[11px] text-[var(--arch-text-secondary)]">
                <span>Overhang Depth</span>
                <span className="font-mono text-[var(--arch-text)] tabular-nums">{heroOverhang} mm</span>
              </div>
              <input
                type="range"
                min={0}
                max={1500}
                step={50}
                value={heroOverhang}
                onChange={(e) => setHeroOverhang(Number(e.target.value))}
                className="arch-slider w-full"
              />
            </label>

            <div>
              <div className="mb-1 text-[11px] text-[var(--arch-text-secondary)]">Season</div>
              <div className="grid grid-cols-3 gap-1">
                {[
                  { label: 'Summer', m: 6 },
                  { label: 'Equinox', m: 3 },
                  { label: 'Winter', m: 12 },
                ].map((s) => (
                  <button
                    key={s.label}
                    type="button"
                    onClick={() => setHeroMonth(s.m)}
                    className={`border py-1 text-[11px] cursor-pointer ${
                      heroMonth === s.m
                        ? 'border-[var(--arch-text)] bg-[var(--arch-text)] text-[var(--arch-surface)]'
                        : 'border-[var(--arch-border)] text-[var(--arch-text-secondary)]'
                    }`}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* FEATURED INTERACTIVE EXPERIMENTS */}
      <section className="space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="font-display text-2xl font-semibold text-[var(--arch-text)]">
              Featured Experiments
            </h2>
            <p className="mt-1 text-sm text-[var(--arch-text-secondary)]">
              Launch directly into any live environmental simulation using ROOM 01 geometry.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setRoute('library')}
            className="text-xs font-medium text-[var(--arch-text)] hover:underline cursor-pointer"
          >
            Browse all 12 interactive diagrams →
          </button>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-5">
          {FEATURED_EXPERIMENTS.map((exp) => {
            const Icon = exp.icon;
            return (
              <button
                key={exp.id}
                type="button"
                onClick={() => launchExperiment(exp.module)}
                className="group flex flex-col justify-between border border-[var(--arch-border)] bg-[var(--arch-surface)] p-4 text-left hover:border-[var(--arch-text)] transition-colors cursor-pointer"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span
                      className="flex h-8 w-8 items-center justify-center border border-[var(--arch-border)] bg-[var(--arch-bg)]"
                      style={{ color: exp.accent }}
                    >
                      <Icon className="h-4 w-4" />
                    </span>
                    <ArrowRight className="h-3.5 w-3.5 text-[var(--arch-text-secondary)] group-hover:text-[var(--arch-text)]" />
                  </div>
                  <h3 className="mt-3 text-sm font-semibold text-[var(--arch-text)]">{exp.title}</h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-[var(--arch-text-secondary)]">
                    {exp.subtitle}
                  </p>
                </div>
                <div className="mt-4 border-t border-[var(--arch-border)] pt-2.5 font-mono text-[11px] text-[var(--arch-text)]">
                  Open in Studio
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* ENVIRONMENTAL SYSTEMS — LIVE MODEL TELEMETRY PREVIEWS */}
      <section className="space-y-5 border-t border-[var(--arch-border)] pt-10">
        <div>
          <h2 className="font-display text-2xl font-semibold text-[var(--arch-text)]">
            Environmental Systems
          </h2>
          <p className="mt-1 text-sm text-[var(--arch-text-secondary)]">
            Current analytical readings computed live from "{activeProject.name}" (simplified models).
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <div className="border border-[var(--arch-border)] bg-[var(--arch-surface)] p-4">
            <div className="text-xs text-[var(--arch-text-secondary)]">Solar Radiation</div>
            <div className="mt-1 font-mono text-2xl font-semibold text-[#F59E0B] tabular-nums">
              {solarResult.position.altitudeDeg.toFixed(1)}°
            </div>
            <div className="mt-1 font-mono text-[11px] text-[var(--arch-text-secondary)]">
              Gain: {solarResult.totalSolarGainW} W · {solarResult.sunlitFloorPct.toFixed(0)}% sunlit floor
            </div>
          </div>

          <div className="border border-[var(--arch-border)] bg-[var(--arch-surface)] p-4">
            <div className="text-xs text-[var(--arch-text-secondary)]">Natural Airflow</div>
            <div className="mt-1 font-mono text-2xl font-semibold text-[#06B6D4] tabular-nums">
              {windResult.estimatedAch.toFixed(1)} ACH
            </div>
            <div className="mt-1 font-mono text-[11px] text-[var(--arch-text-secondary)]">
              ΔP: {windResult.pressureDifferencePa.toFixed(1)} Pa · {windResult.ventilationMode.replace('_', ' ')}
            </div>
          </div>

          <div className="border border-[var(--arch-border)] bg-[var(--arch-surface)] p-4">
            <div className="text-xs text-[var(--arch-text-secondary)]">Envelope Thermal</div>
            <div className="mt-1 font-mono text-2xl font-semibold text-[#EF4444] tabular-nums">
              {thermalResult.opaqueWallUValueWm2K.toFixed(2)}
            </div>
            <div className="mt-1 font-mono text-[11px] text-[var(--arch-text-secondary)]">
              W/(m²·K) · Net {Math.round(thermalResult.netThermalBalanceW)} W
            </div>
          </div>

          <div className="border border-[var(--arch-border)] bg-[var(--arch-surface)] p-4">
            <div className="text-xs text-[var(--arch-text-secondary)]">Daylight Illuminance</div>
            <div className="mt-1 font-mono text-2xl font-semibold text-[#EAB308] tabular-nums">
              {daylightResult.meanLux} lx
            </div>
            <div className="mt-1 font-mono text-[11px] text-[var(--arch-text-secondary)]">
              DF: {daylightResult.meanDaylightFactorPct.toFixed(1)}% · Uniformity {daylightResult.uniformityRatio.toFixed(2)}
            </div>
          </div>

          <div className="border border-[var(--arch-border)] bg-[var(--arch-surface)] p-4">
            <div className="text-xs text-[var(--arch-text-secondary)]">Room Acoustics</div>
            <div className="mt-1 font-mono text-2xl font-semibold text-[#8B5CF6] tabular-nums">
              {acousticResult.rt60SabineSec.toFixed(2)} s
            </div>
            <div className="mt-1 font-mono text-[11px] text-[var(--arch-text-secondary)]">
              Sabine RT60 · {acousticResult.speechClarityRating}
            </div>
          </div>
        </div>
      </section>

      {/* RECENT EXPERIMENTS & FEATURED RESEARCH */}
      <section className="grid grid-cols-1 gap-8 border-t border-[var(--arch-border)] pt-10 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-6">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-xl font-semibold text-[var(--arch-text)]">
              Recent Experiments
            </h2>
            <button
              type="button"
              onClick={() => setRoute('projects')}
              className="text-xs font-medium text-[var(--arch-text)] hover:underline cursor-pointer"
            >
              All projects →
            </button>
          </div>
          <div className="divide-y divide-[var(--arch-border)] border border-[var(--arch-border)] bg-[var(--arch-surface)]">
            {projects.slice(0, 4).map((proj) => (
              <div key={proj.id} className="flex items-center justify-between gap-4 p-4">
                <div className="min-w-0">
                  <div className="truncate text-sm font-semibold text-[var(--arch-text)]">
                    {proj.name}
                  </div>
                  <div className="mt-0.5 font-mono text-[11px] text-[var(--arch-text-secondary)]">
                    {proj.room.lengthMm}×{proj.room.widthMm}×{proj.room.ceilingHeightMm} mm ·{' '}
                    {proj.alternatives.length} alternatives
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    selectProject(proj.id);
                    setRoute('studio');
                  }}
                  className="shrink-0 border border-[var(--arch-border)] px-3 py-1.5 text-xs font-medium text-[var(--arch-text)] hover:border-[var(--arch-text)] cursor-pointer"
                >
                  Open
                </button>
              </div>
            ))}
          </div>
        </div>

        <div className="space-y-4 lg:col-span-6">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-xl font-semibold text-[var(--arch-text)]">
              Featured Architectural Research
            </h2>
            <button
              type="button"
              onClick={() => setRoute('research')}
              className="text-xs font-medium text-[var(--arch-text)] hover:underline cursor-pointer"
            >
              Methodology & Equations →
            </button>
          </div>
          <div className="divide-y divide-[var(--arch-border)] border border-[var(--arch-border)] bg-[var(--arch-surface)]">
            {RESEARCH_NOTES.slice(0, 3).map((note) => (
              <div key={note.id} className="p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[11px] text-[var(--arch-text-secondary)]">
                    {note.domain} · {note.date}
                  </span>
                  <button
                    type="button"
                    onClick={() => setRoute('research')}
                    className="text-xs font-medium text-[var(--arch-text)] hover:underline cursor-pointer"
                  >
                    Read Note
                  </button>
                </div>
                <h3 className="mt-1 text-sm font-semibold text-[var(--arch-text)]">{note.title}</h3>
                <p className="mt-1 text-xs leading-relaxed text-[var(--arch-text-secondary)]">
                  {note.abstract}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Quiet Footer */}
      <footer className="flex flex-wrap items-center justify-between gap-4 border-t border-[var(--arch-border)] pt-6 text-xs text-[var(--arch-text-secondary)]">
        <div className="flex items-center gap-2">
          <Compass className="h-3.5 w-3.5" />
          <span>ARCH/LAB — Architectural Environmental Experimentation Platform</span>
        </div>
        <div>All simulations use transparent, explicitly simplified physical models.</div>
      </footer>
    </div>
  );
};
