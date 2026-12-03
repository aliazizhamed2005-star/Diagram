import React, { useState } from 'react';
import { ChevronDown, ChevronUp, Pause, Play, Sun, X } from 'lucide-react';
import { useStudioStore } from '../../state/useStudioStore';
import { formatCompassLabel } from '../../geometry/roomGeometry';

const PRESET_LOCATIONS = [
  { name: 'Zurich, Switzerland', lat: 47.37, lon: 8.54, tz: 1 },
  { name: 'London, United Kingdom', lat: 51.51, lon: -0.13, tz: 0 },
  { name: 'Cairo, Egypt', lat: 30.04, lon: 31.24, tz: 2 },
  { name: 'Phoenix, Arizona', lat: 33.45, lon: -112.07, tz: -7 },
  { name: 'Singapore', lat: 1.35, lon: 103.82, tz: 8 },
  { name: 'Tokyo, Japan', lat: 35.68, lon: 139.65, tz: 9 },
];

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function formatClock(hourDecimal: number): string {
  const h = Math.floor(hourDecimal);
  const m = Math.round((hourDecimal - h) * 60);
  return `${String(h).padStart(2, '0')}:${String(m === 60 ? 0 : m).padStart(2, '0')}`;
}

export const SunControlHud: React.FC = () => {
  const {
    activeProject,
    updateSolar,
    updateRoom,
    snapshotHistory,
    solarResult,
    isPlaying,
    setIsPlaying,
    setPlaybackMode,
    setSunHudOpen,
  } = useStudioStore();

  const [expanded, setExpanded] = useState(false);
  const { solar, room } = activeProject;

  return (
    <section
      aria-label="Compact sun control HUD"
      data-testid="sun-control-hud"
      className="absolute top-3 left-3 z-20 w-[264px] sm:w-[292px] max-w-[calc(100vw-24px)] border border-[var(--arch-border)] bg-[var(--arch-surface)] shadow-sm"
    >
      {/* Compact Header Row */}
      <div className="flex items-center justify-between border-b border-[var(--arch-border)] px-2.5 py-1.5">
        <div className="flex items-center gap-1.5 min-w-0">
          <Sun className="h-3.5 w-3.5 text-[#F59E0B] shrink-0" />
          <span className="text-[11px] font-semibold text-[var(--arch-text)] whitespace-nowrap">
            Sun &amp; Shadows
          </span>
        </div>
        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            onClick={() => setExpanded((e) => !e)}
            aria-label={expanded ? 'Collapse sun details' : 'Expand sun details'}
            className="flex h-5 w-5 items-center justify-center text-[var(--arch-text-secondary)] hover:text-[var(--arch-text)] cursor-pointer"
          >
            {expanded ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
          </button>
          <button
            type="button"
            onClick={() => setSunHudOpen(false)}
            aria-label="Close sun HUD"
            className="flex h-5 w-5 items-center justify-center text-[var(--arch-text-secondary)] hover:text-[var(--arch-text)] cursor-pointer"
          >
            <X className="h-3 w-3" />
          </button>
        </div>
      </div>

      {/* Essential Instant Controls (Always Visible) */}
      <div className="space-y-2 p-2 sm:p-2.5">
        <div className="flex items-center justify-between font-mono text-[10px] text-[var(--arch-text-secondary)] tabular-nums whitespace-nowrap">
          <span>ALT {solarResult.position.altitudeDeg.toFixed(0)}°</span>
          <span>
            AZ {Math.round(solarResult.position.azimuthDeg)}°{' '}
            {formatCompassLabel(solarResult.position.azimuthDeg)}
          </span>
        </div>
        {/* Season Presets + Date */}
        <div className="grid grid-cols-3 gap-1">
          {[
            { label: 'Summer', month: 6, day: 21 },
            { label: 'Equinox', month: 3, day: 21 },
            { label: 'Winter', month: 12, day: 21 },
          ].map((preset) => (
            <button
              key={preset.label}
              type="button"
              onClick={() => updateSolar({ month: preset.month, day: preset.day }, true)}
              className={`border px-1.5 py-0.5 text-[10px] font-medium cursor-pointer whitespace-nowrap ${
                solar.month === preset.month && solar.day === preset.day
                  ? 'border-[var(--arch-text)] bg-[var(--arch-text)] text-[var(--arch-surface)]'
                  : 'border-[var(--arch-border)] bg-[var(--arch-bg)] text-[var(--arch-text-secondary)] hover:text-[var(--arch-text)]'
              }`}
            >
              {preset.label}
            </button>
          ))}
        </div>

        {/* Time Slider + Play */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setPlaybackMode('solar_day');
              setIsPlaying((p) => !p);
            }}
            aria-label={isPlaying ? 'Pause solar day' : 'Play solar day'}
            className="flex h-6 w-6 shrink-0 items-center justify-center border border-[var(--arch-border)] bg-[var(--arch-bg)] text-[var(--arch-text)] hover:border-[var(--arch-text)] cursor-pointer"
          >
            {isPlaying ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
          </button>
          <div className="min-w-0 flex-1">
            <div className="mb-0.5 flex justify-between font-mono text-[10px] tabular-nums">
              <span className="text-[var(--arch-text-secondary)]">
                {MONTHS[Math.max(0, Math.min(11, solar.month - 1))]} {solar.day}
              </span>
              <span className="font-semibold text-[var(--arch-text)]">
                {formatClock(solar.hourDecimal)}
              </span>
            </div>
            <input
              type="range"
              aria-label="HUD Solar Time"
              min={5.5}
              max={20.5}
              step={0.25}
              value={solar.hourDecimal}
              onPointerDown={() => snapshotHistory()}
              onChange={(e) => {
                setIsPlaying(false);
                updateSolar({ hourDecimal: Number(e.target.value) }, false);
              }}
              className="arch-slider w-full"
            />
          </div>
        </div>

        {/* Expanded Location, Date & Building Orientation */}
        {expanded && (
          <div className="space-y-2 border-t border-[var(--arch-border)] pt-2">
            <div className="grid grid-cols-2 gap-1.5">
              <label className="block">
                <span className="text-[10px] text-[var(--arch-text-secondary)]">Month</span>
                <select
                  aria-label="Solar month"
                  value={solar.month}
                  onChange={(e) => updateSolar({ month: Number(e.target.value) }, true)}
                  className="mt-0.5 w-full border border-[var(--arch-border)] bg-[var(--arch-bg)] px-1.5 py-1 font-mono text-[10px] text-[var(--arch-text)]"
                >
                  {MONTHS.map((m, idx) => (
                    <option key={m} value={idx + 1}>
                      {m}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="text-[10px] text-[var(--arch-text-secondary)]">Day</span>
                <input
                  type="number"
                  aria-label="Solar day"
                  min={1}
                  max={28}
                  value={solar.day}
                  onChange={(e) =>
                    updateSolar({ day: Math.max(1, Math.min(28, Number(e.target.value) || 1)) }, true)
                  }
                  className="mt-0.5 w-full border border-[var(--arch-border)] bg-[var(--arch-bg)] px-1.5 py-1 font-mono text-[10px] text-[var(--arch-text)]"
                />
              </label>
            </div>

            <label className="block">
              <span className="text-[10px] text-[var(--arch-text-secondary)]">Geographic Location</span>
              <select
                aria-label="Solar city preset"
                value={solar.locationName}
                onChange={(e) => {
                  const loc = PRESET_LOCATIONS.find((c) => c.name === e.target.value);
                  if (loc) {
                    updateSolar(
                      {
                        locationName: loc.name,
                        latitude: loc.lat,
                        longitude: loc.lon,
                        timezoneOffsetHours: loc.tz,
                      },
                      true
                    );
                  }
                }}
                className="mt-0.5 w-full border border-[var(--arch-border)] bg-[var(--arch-bg)] px-1.5 py-1 text-[10px] text-[var(--arch-text)]"
              >
                {PRESET_LOCATIONS.map((c) => (
                  <option key={c.name} value={c.name}>
                    {c.name} ({c.lat.toFixed(1)}°)
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <div className="mb-0.5 flex justify-between text-[10px] text-[var(--arch-text-secondary)]">
                <span>Sun Direction / Orientation</span>
                <span className="font-mono text-[var(--arch-text)] tabular-nums">
                  {room.orientationDeg}°
                </span>
              </div>
              <input
                type="range"
                aria-label="HUD Building orientation"
                min={0}
                max={355}
                step={5}
                value={room.orientationDeg}
                onPointerDown={() => snapshotHistory()}
                onChange={(e) =>
                  updateRoom((r) => ({ ...r, orientationDeg: Number(e.target.value) }), false)
                }
                className="arch-slider w-full"
              />
            </label>
          </div>
        )}

        {/* Instant Live Solar Performance Readout */}
        <div className="grid grid-cols-3 border-t border-[var(--arch-border)] pt-1.5 font-mono text-[10px] tabular-nums">
          <div>
            <div className="text-[var(--arch-text-secondary)]">SUNLIT</div>
            <div className="font-semibold text-[var(--arch-text)]">
              {solarResult.sunlitFloorPct.toFixed(0)}%
            </div>
          </div>
          <div>
            <div className="text-[var(--arch-text-secondary)]">SHADED</div>
            <div className="font-semibold text-[var(--arch-text)]">
              {solarResult.shadingPerformancePct.toFixed(0)}%
            </div>
          </div>
          <div>
            <div className="text-[var(--arch-text-secondary)]">GAIN</div>
            <div className="font-semibold text-[#F59E0B]">{solarResult.totalSolarGainW} W</div>
          </div>
        </div>
      </div>
    </section>
  );
};
