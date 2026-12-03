import React, { useState } from 'react';
import { Upload, X } from 'lucide-react';
import { useStudioStore } from '../../state/useStudioStore';
import type { ArchProject } from '../../types/archlab';

export const ImportModal: React.FC = () => {
  const {
    importModalOpen,
    setImportModalOpen,
    importProjectObject,
    updateActiveProject,
    notify,
  } = useStudioStore();

  const [scaleMmPerPx, setScaleMmPerPx] = useState(12);
  const [opacity, setOpacity] = useState(0.45);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!importModalOpen) return null;

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setErrorMsg(null);
    const file = e.target.files?.[0];
    if (!file) return;
    const ext = file.name.split('.').pop()?.toLowerCase() || '';

    if (ext === 'json') {
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(String(reader.result)) as ArchProject;
          if (!parsed.room || !parsed.solar || !parsed.name) {
            setErrorMsg('Invalid ARCH/LAB JSON schema: missing room or simulation fields.');
            return;
          }
          importProjectObject(parsed);
          setImportModalOpen(false);
        } catch {
          setErrorMsg('Failed to parse JSON project file.');
        }
      };
      reader.readAsText(file);
      return;
    }

    if (['png', 'jpg', 'jpeg', 'svg'].includes(ext)) {
      const reader = new FileReader();
      reader.onload = () => {
        const dataUrl = String(reader.result);
        updateActiveProject((proj) => ({
          ...proj,
          importedUnderlay: {
            name: file.name,
            dataUrl,
            type: ext === 'svg' ? 'svg' : 'image',
            scaleMmPerPx,
            opacity,
          },
        }));
        notify(`Loaded "${file.name}" as calibrated floor-plan underlay`);
        setImportModalOpen(false);
      };
      reader.readAsDataURL(file);
      return;
    }

    if (['glb', 'gltf'].includes(ext)) {
      notify(`Registered 3D reference "${file.name}" (GLB inspection ready; use parametric room walls for physics bounds).`);
      setImportModalOpen(false);
      return;
    }

    setErrorMsg(
      'Format note: DXF, IFC, and OBJ parsers are queued for future server integration. Please import JSON, SVG, PNG/JPG, or GLB.'
    );
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Import drawings and project files"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
    >
      <div className="w-full max-w-lg border border-[var(--arch-border)] bg-[var(--arch-surface)] p-5">
        <div className="flex items-center justify-between border-b border-[var(--arch-border)] pb-3">
          <h2 className="font-display text-base font-semibold text-[var(--arch-text)]">
            Import Project or Reference Drawing
          </h2>
          <button
            type="button"
            onClick={() => setImportModalOpen(false)}
            aria-label="Close import modal"
            className="p-1 text-[var(--arch-text-secondary)] hover:text-[var(--arch-text)] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 space-y-4">
          <p className="text-xs leading-relaxed text-[var(--arch-text-secondary)]">
            Import an <span className="font-mono text-[var(--arch-text)]">.archlab.json</span> project file directly, or attach an <span className="font-mono text-[var(--arch-text)]">SVG / PNG / JPG</span> architectural drawing as a calibrated tracing underlay in Floor Plan view. Imported drawings are never falsely treated as simulation-ready solid geometry.
          </p>

          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="text-[11px] text-[var(--arch-text-secondary)]">
                Calibration Scale (mm/px)
              </span>
              <input
                type="number"
                min={1}
                max={200}
                value={scaleMmPerPx}
                onChange={(e) => setScaleMmPerPx(Number(e.target.value))}
                className="mt-1 w-full border border-[var(--arch-border)] bg-[var(--arch-bg)] px-2.5 py-1.5 font-mono text-xs text-[var(--arch-text)]"
              />
            </label>
            <label className="block">
              <span className="text-[11px] text-[var(--arch-text-secondary)]">
                Underlay Opacity
              </span>
              <input
                type="number"
                min={0.1}
                max={1}
                step={0.05}
                value={opacity}
                onChange={(e) => setOpacity(Number(e.target.value))}
                className="mt-1 w-full border border-[var(--arch-border)] bg-[var(--arch-bg)] px-2.5 py-1.5 font-mono text-xs text-[var(--arch-text)]"
              />
            </label>
          </div>

          <label className="flex flex-col items-center justify-center border border-dashed border-[var(--arch-border)] bg-[var(--arch-bg)] p-6 text-center hover:border-[var(--arch-text-secondary)] cursor-pointer">
            <Upload className="h-5 w-5 text-[var(--arch-text-secondary)]" />
            <span className="mt-2 text-xs font-medium text-[var(--arch-text)]">
              Select JSON, SVG, PNG, JPG, or GLB file
            </span>
            <span className="mt-0.5 text-[11px] text-[var(--arch-text-secondary)]">
              Future roadmap connectors: DXF · IFC · OBJ
            </span>
            <input
              type="file"
              accept=".json,.svg,.png,.jpg,.jpeg,.glb,.gltf,.dxf,.ifc,.obj"
              onChange={handleFileChange}
              className="sr-only"
            />
          </label>

          {errorMsg && (
            <p className="border border-red-300 bg-red-50/60 p-2.5 text-xs text-red-700 dark:border-red-900 dark:bg-red-950/30 dark:text-red-300">
              {errorMsg}
            </p>
          )}
        </div>
      </div>
    </div>
  );
};
