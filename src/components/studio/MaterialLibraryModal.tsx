import React, { useMemo, useState } from 'react';
import { Plus, Search, X } from 'lucide-react';
import { useStudioStore } from '../../state/useStudioStore';
import type { MaterialCategory } from '../../types/archlab';

const CATEGORIES: Array<'All' | MaterialCategory> = [
  'All',
  'Concrete',
  'Brick',
  'Stone',
  'Timber',
  'Glass',
  'Metal',
  'Insulation',
  'Plaster',
  'Acoustic materials',
];

export const MaterialLibraryModal: React.FC = () => {
  const {
    materialModalOpen,
    setMaterialModalOpen,
    allMaterials,
    activeProject,
    updateRoom,
    addCustomMaterial,
    notify,
  } = useStudioStore();

  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<'All' | MaterialCategory>('All');
  const [targetSlot, setTargetSlot] = useState<'wall' | 'insulation' | 'floor' | 'ceiling' | 'glass'>('wall');
  const [showCustomForm, setShowCustomForm] = useState(false);

  // Custom material form fields
  const [cName, setCName] = useState('');
  const [cCat, setCCat] = useState<MaterialCategory>('Brick');
  const [cCond, setCCond] = useState(0.55);
  const [cDensity, setCDensity] = useState(1450);
  const [cSpecHeat, setCSpecHeat] = useState(900);
  const [cNrc, setCNrc] = useState(0.15);

  const filtered = useMemo(() => {
    const q = query.toLowerCase().trim();
    return allMaterials.filter((m) => {
      if (category !== 'All' && m.category !== category) return false;
      if (!q) return true;
      return (
        m.name.toLowerCase().includes(q) ||
        m.category.toLowerCase().includes(q) ||
        m.description.toLowerCase().includes(q)
      );
    });
  }, [allMaterials, category, query]);

  if (!materialModalOpen) return null;

  const applyMaterial = (matId: string, matName: string) => {
    updateRoom((r) => {
      if (targetSlot === 'wall') return { ...r, wallMaterialId: matId };
      if (targetSlot === 'insulation') return { ...r, insulationMaterialId: matId };
      if (targetSlot === 'floor') return { ...r, floorMaterialId: matId };
      if (targetSlot === 'ceiling') return { ...r, ceilingMaterialId: matId };
      return {
        ...r,
        windows: r.windows.map((w, i) => (i === 0 ? { ...w, materialId: matId } : w)),
      };
    });
    notify(`Applied "${matName}" to ${targetSlot}`);
  };

  const handleCreateCustom = (e: React.FormEvent) => {
    e.preventDefault();
    if (!cName.trim()) return;
    addCustomMaterial({
      name: cName.trim(),
      category: cCat,
      description: 'User-entered custom architectural material specification.',
      thermalConductivity: cCond,
      density: cDensity,
      specificHeat: cSpecHeat,
      reflectance: 0.45,
      shgc: cCat === 'Glass' ? 0.55 : undefined,
      visibleTransmittance: cCat === 'Glass' ? 0.72 : undefined,
      acousticAbsorption: { hz125: cNrc * 0.6, hz500: cNrc, hz2000: cNrc * 1.1, nrc: cNrc },
      colorHex: '#9FA4A8',
      sourceNote: 'User-defined custom entry (unverified)',
    });
    setCName('');
    setShowCustomForm(false);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Architectural Material Library"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
    >
      <div className="flex max-h-[86vh] w-full max-w-5xl flex-col border border-[var(--arch-border)] bg-[var(--arch-surface)]">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[var(--arch-border)] px-5 py-3.5">
          <div>
            <h2 className="font-display text-base font-semibold text-[var(--arch-text)]">
              Architectural Material Library
            </h2>
            <p className="text-xs text-[var(--arch-text-secondary)]">
              Search verified reference assemblies or define custom properties. Active slot: {targetSlot}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setMaterialModalOpen(false)}
            aria-label="Close material library"
            className="p-1.5 text-[var(--arch-text-secondary)] hover:text-[var(--arch-text)] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Search & Slot Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--arch-border)] bg-[var(--arch-bg)] px-5 py-3">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="pointer-events-none absolute top-2.5 left-2.5 h-3.5 w-3.5 text-[var(--arch-text-secondary)]" />
            <input
              type="text"
              placeholder="Search concrete, brick, timber, low-E glass, acoustic..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="w-full border border-[var(--arch-border)] bg-[var(--arch-surface)] py-1.5 pr-3 pl-8 text-xs text-[var(--arch-text)] focus:border-[var(--arch-text)] focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-2">
            <span className="text-[11px] text-[var(--arch-text-secondary)]">Assign to:</span>
            <select
              value={targetSlot}
              onChange={(e) => setTargetSlot(e.target.value as typeof targetSlot)}
              className="border border-[var(--arch-border)] bg-[var(--arch-surface)] px-2.5 py-1.5 text-xs text-[var(--arch-text)]"
            >
              <option value="wall">Wall Core</option>
              <option value="insulation">Insulation</option>
              <option value="floor">Floor Finish</option>
              <option value="ceiling">Ceiling Finish</option>
              <option value="glass">Window Glazing</option>
            </select>

            <button
              type="button"
              onClick={() => setShowCustomForm((s) => !s)}
              className="flex items-center gap-1 border border-[var(--arch-border)] bg-[var(--arch-surface)] px-3 py-1.5 text-xs font-medium text-[var(--arch-text)] hover:border-[var(--arch-text)] cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" /> Add Custom
            </button>
          </div>
        </div>

        {/* Category Filter Tabs */}
        <div className="flex items-center gap-1 overflow-x-auto border-b border-[var(--arch-border)] px-5 py-2">
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`px-2.5 py-1 text-xs whitespace-nowrap shrink-0 cursor-pointer ${
                category === cat
                  ? 'bg-[var(--arch-text)] text-[var(--arch-surface)] font-medium'
                  : 'text-[var(--arch-text-secondary)] hover:text-[var(--arch-text)]'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        {/* Custom Material Form */}
        {showCustomForm && (
          <form
            onSubmit={handleCreateCustom}
            className="grid grid-cols-2 sm:grid-cols-6 gap-2 border-b border-[var(--arch-border)] bg-[var(--arch-bg)] px-5 py-3"
          >
            <input
              type="text"
              required
              placeholder="Material name"
              value={cName}
              onChange={(e) => setCName(e.target.value)}
              className="col-span-2 border border-[var(--arch-border)] bg-[var(--arch-surface)] px-2 py-1 text-xs text-[var(--arch-text)]"
            />
            <select
              value={cCat}
              onChange={(e) => setCCat(e.target.value as MaterialCategory)}
              className="border border-[var(--arch-border)] bg-[var(--arch-surface)] px-2 py-1 text-xs text-[var(--arch-text)]"
            >
              {CATEGORIES.filter((c) => c !== 'All').map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
            <input
              type="number"
              step="0.01"
              value={cCond}
              onChange={(e) => setCCond(Number(e.target.value))}
              placeholder="λ W/mK"
              className="border border-[var(--arch-border)] bg-[var(--arch-surface)] px-2 py-1 font-mono text-xs text-[var(--arch-text)]"
            />
            <input
              type="number"
              step="0.05"
              min={0.01}
              max={0.99}
              value={cNrc}
              onChange={(e) => setCNrc(Number(e.target.value))}
              placeholder="NRC"
              className="border border-[var(--arch-border)] bg-[var(--arch-surface)] px-2 py-1 font-mono text-xs text-[var(--arch-text)]"
            />
            <button
              type="submit"
              className="bg-[var(--arch-text)] px-3 py-1 text-xs font-medium text-[var(--arch-surface)] cursor-pointer"
            >
              Save
            </button>
          </form>
        )}

        {/* Material Grid */}
        <div className="flex-1 overflow-y-auto p-5">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {filtered.map((mat) => {
              const isAssigned =
                (targetSlot === 'wall' && activeProject.room.wallMaterialId === mat.id) ||
                (targetSlot === 'insulation' && activeProject.room.insulationMaterialId === mat.id) ||
                (targetSlot === 'floor' && activeProject.room.floorMaterialId === mat.id) ||
                (targetSlot === 'ceiling' && activeProject.room.ceilingMaterialId === mat.id) ||
                (targetSlot === 'glass' && activeProject.room.windows[0]?.materialId === mat.id);

              return (
                <div
                  key={mat.id}
                  className={`flex flex-col justify-between border p-3.5 ${
                    isAssigned
                      ? 'border-[var(--arch-text)] bg-[var(--arch-surface-subtle)]'
                      : 'border-[var(--arch-border)] bg-[var(--arch-surface)]'
                  }`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span
                          className="inline-block h-3.5 w-3.5 shrink-0 border border-[var(--arch-border)]"
                          style={{ backgroundColor: mat.colorHex }}
                        />
                        <h3 className="text-sm font-semibold text-[var(--arch-text)]">{mat.name}</h3>
                      </div>
                      <span className="font-mono text-[10px] text-[var(--arch-text-secondary)]">
                        {mat.category} · {mat.provenance}
                      </span>
                    </div>
                    <p className="mt-1.5 text-xs text-[var(--arch-text-secondary)]">{mat.description}</p>
                  </div>

                  <div className="mt-3 flex items-end justify-between border-t border-[var(--arch-border)] pt-2.5">
                    <div className="font-mono text-[11px] text-[var(--arch-text)] tabular-nums">
                      λ {mat.thermalConductivity} W/mK · ρ {mat.density} kg/m³ · NRC {mat.acousticAbsorption.nrc.toFixed(2)}
                    </div>
                    <button
                      type="button"
                      onClick={() => applyMaterial(mat.id, mat.name)}
                      className={`px-2.5 py-1 text-xs font-medium cursor-pointer ${
                        isAssigned
                          ? 'border border-[var(--arch-text)] text-[var(--arch-text)]'
                          : 'bg-[var(--arch-text)] text-[var(--arch-surface)]'
                      }`}
                    >
                      {isAssigned ? 'Assigned' : 'Apply'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
