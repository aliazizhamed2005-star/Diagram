import React from 'react';
import { Maximize2, X } from 'lucide-react';
import { useStudioStore } from '../../state/useStudioStore';
import { getSectionCutGeometry } from '../../geometry/roomGeometry';
import { getProjectedSolarProfileAngleDeg } from '../../calculations/solar';

export const MiniSectionPreview: React.FC = () => {
  const {
    activeProject,
    solarResult,
    updateSectionCut,
    setViewportMode,
    setMiniSectionOpen,
    selectedElement,
  } = useStudioStore();

  const { room, sectionCut } = activeProject;
  const sec = getSectionCutGeometry(room, sectionCut);
  const H = room.ceilingHeightMm;
  const T = room.wallThicknessMm;
  const roofT = room.roofThicknessMm ?? 220;
  const floorT = room.floorThicknessMm ?? 200;
  const secW = sec.spanLengthMm;

  const endWin = sec.cutWindowsEnd[0] || room.windows.find((w) => w.wall === sec.endWallSide);
  const startWin = sec.cutWindowsStart[0] || room.windows.find((w) => w.wall === sec.startWallSide);
  const endPatch = endWin ? solarResult.windowPatches.find((p) => p.windowId === endWin.id) : undefined;
  const startPatch = startWin ? solarResult.windowPatches.find((p) => p.windowId === startWin.id) : undefined;
  const enterFromRight = Boolean(endWin && endPatch?.receivesDirectSun && solarResult.position.isDaylight);
  const enterFromLeft = Boolean(!enterFromRight && startWin && startPatch?.receivesDirectSun && solarResult.position.isDaylight);

  const projAltDeg = getProjectedSolarProfileAngleDeg(
    solarResult.position.altitudeDeg,
    solarResult.position.azimuthDeg,
    room.orientationDeg,
    sectionCut.axis
  );
  const tanA = Math.tan((Math.max(2, Math.min(86, projAltDeg)) * Math.PI) / 180);

  return (
    <section
      aria-label="Live section mini preview"
      data-testid="mini-section-preview"
      className="absolute bottom-3 right-3 z-20 w-56 sm:w-72 border border-[var(--arch-border)] bg-[var(--arch-surface)] shadow-sm"
    >
      <div className="flex items-center justify-between border-b border-[var(--arch-border)] px-2.5 py-1">
        <div className="flex items-center gap-1.5">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--arch-text)]">
            Live Section ({sectionCut.axis === 'ns' ? 'N–S' : 'E–W'})
          </span>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => updateSectionCut({ axis: sectionCut.axis === 'ns' ? 'ew' : 'ns' })}
            className="border border-[var(--arch-border)] px-1 py-0.5 font-mono text-[9px] text-[var(--arch-text-secondary)] hover:text-[var(--arch-text)] cursor-pointer"
          >
            {sectionCut.axis === 'ns' ? 'E–W' : 'N–S'}
          </button>
          <button
            type="button"
            onClick={() => setViewportMode('section')}
            aria-label="Open full section view"
            title="Open full section workspace"
            className="flex h-5 w-5 items-center justify-center text-[var(--arch-text-secondary)] hover:text-[var(--arch-text)] cursor-pointer"
          >
            <Maximize2 className="h-3 w-3" />
          </button>
          <button
            type="button"
            onClick={() => setMiniSectionOpen(false)}
            aria-label="Close live section preview"
            className="flex h-5 w-5 items-center justify-center text-[var(--arch-text-secondary)] hover:text-[var(--arch-text)] cursor-pointer"
          >
            <X className="h-3 w-3" />
          </button>
        </div>
      </div>

      <div className="p-2">
        <svg
          viewBox={`${-T - 900} ${-roofT - 550} ${secW + T * 2 + 1800} ${H + roofT + floorT + 1000}`}
          className="h-28 sm:h-36 w-full bg-[var(--arch-bg)]"
        >
          {/* Interior air */}
          <rect x={0} y={0} width={secW} height={H} fill="var(--arch-surface)" />

          {/* Floor & Roof */}
          <rect x={-500} y={H} width={secW + 1000} height={floorT} fill="var(--arch-surface-subtle)" stroke="var(--arch-text)" strokeWidth={24} />
          <rect x={-T} y={-roofT} width={secW + T * 2} height={roofT} fill="var(--arch-text)" fillOpacity={0.22} stroke="var(--arch-text)" strokeWidth={24} />

          {/* Live solar wedge */}
          {(enterFromRight || enterFromLeft) && (() => {
            const activeWin = enterFromRight ? endWin! : startWin!;
            const winBotY = H - activeWin.sillHeightMm;
            const winTopY = H - (activeWin.sillHeightMm + activeWin.heightMm);
            const ohTop = winTopY - (activeWin.overhangHeightOffsetMm ?? 30);
            if (enterFromRight) {
              const ohTipX = secW + T + activeWin.overhangDepthMm;
              const topHit = Math.max(0, Math.min(secW, ohTipX - (H - ohTop) / tanA));
              const botHit = Math.max(0, Math.min(secW, secW - activeWin.sillHeightMm / tanA));
              return (
                <g>
                  {botHit > topHit && (
                    <polygon
                      points={`${secW},${winTopY} ${topHit},${H} ${botHit},${H} ${secW},${winBotY}`}
                      fill="rgba(245, 158, 11, 0.35)"
                    />
                  )}
                  <line x1={ohTipX + 600} y1={ohTop - 600 * tanA} x2={topHit} y2={H} stroke="#F59E0B" strokeWidth={26} />
                </g>
              );
            }
            const ohTipX = -T - activeWin.overhangDepthMm;
            const topHit = Math.max(0, Math.min(secW, ohTipX + (H - ohTop) / tanA));
            const botHit = Math.max(0, Math.min(secW, activeWin.sillHeightMm / tanA));
            return (
              <g>
                {topHit > botHit && (
                  <polygon
                    points={`0,${winTopY} ${topHit},${H} ${botHit},${H} 0,${winBotY}`}
                    fill="rgba(245, 158, 11, 0.35)"
                  />
                )}
                <line x1={ohTipX - 600} y1={ohTop - 600 * tanA} x2={topHit} y2={H} stroke="#F59E0B" strokeWidth={26} />
              </g>
            );
          })()}

          {/* Cut walls */}
          <rect x={-T} y={0} width={T} height={H} fill="var(--arch-text)" fillOpacity={0.85} />
          <rect x={secW} y={0} width={T} height={H} fill="var(--arch-text)" fillOpacity={0.85} />

          {/* Cut Windows + Overhangs */}
          {sec.cutWindowsStart.map((w) => {
            const isSel = (selectedElement?.kind === 'window' || selectedElement?.kind === 'overhang') && selectedElement.id === w.id;
            const ohH = w.overhangThicknessMm ?? 80;
            const ohGap = w.overhangHeightOffsetMm ?? 30;
            const wy = H - w.sillHeightMm - w.heightMm;
            return (
              <g key={w.id}>
                <rect x={-T} y={wy} width={T} height={w.heightMm} fill="var(--arch-surface)" stroke="#0284C7" strokeWidth={isSel ? 40 : 24} />
                {w.overhangDepthMm > 0 && (
                  <rect x={-T - w.overhangDepthMm} y={wy - ohGap - ohH} width={w.overhangDepthMm} height={ohH} fill={isSel ? '#0284C7' : 'var(--arch-text)'} />
                )}
              </g>
            );
          })}
          {sec.cutWindowsEnd.map((w) => {
            const isSel = (selectedElement?.kind === 'window' || selectedElement?.kind === 'overhang') && selectedElement.id === w.id;
            const ohH = w.overhangThicknessMm ?? 80;
            const ohGap = w.overhangHeightOffsetMm ?? 30;
            const wy = H - w.sillHeightMm - w.heightMm;
            return (
              <g key={w.id}>
                <rect x={secW} y={wy} width={T} height={w.heightMm} fill="var(--arch-surface)" stroke="#0284C7" strokeWidth={isSel ? 40 : 24} />
                {w.overhangDepthMm > 0 && (
                  <rect x={secW + T} y={wy - ohGap - ohH} width={w.overhangDepthMm} height={ohH} fill={isSel ? '#0284C7' : 'var(--arch-text)'} />
                )}
              </g>
            );
          })}
        </svg>

        <div className="mt-1 flex items-center justify-between font-mono text-[10px] text-[var(--arch-text-secondary)] tabular-nums">
          <span>{sec.leftLabel} → {sec.rightLabel}</span>
          <span>H {(H / 1000).toFixed(2)}m · β {projAltDeg.toFixed(0)}°</span>
        </div>
      </div>
    </section>
  );
};
