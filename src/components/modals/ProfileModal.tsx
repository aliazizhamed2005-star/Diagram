import React from 'react';
import { X } from 'lucide-react';
import { useStudioStore } from '../../state/useStudioStore';

export const ProfileModal: React.FC = () => {
  const {
    profileOpen,
    setProfileOpen,
    theme,
    toggleTheme,
    projects,
    activeProject,
    updateActiveProject,
    setRoute,
  } = useStudioStore();

  if (!profileOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Researcher profile and workspace preferences"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
    >
      <div className="w-full max-w-md border border-[var(--arch-border)] bg-[var(--arch-surface)] p-5">
        <div className="flex items-center justify-between border-b border-[var(--arch-border)] pb-3">
          <h2 className="font-display text-base font-semibold text-[var(--arch-text)]">
            Researcher Workspace Profile
          </h2>
          <button
            type="button"
            onClick={() => setProfileOpen(false)}
            aria-label="Close profile dialog"
            className="p-1 text-[var(--arch-text-secondary)] hover:text-[var(--arch-text)] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 space-y-4">
          <div className="border border-[var(--arch-border)] bg-[var(--arch-bg)] p-3">
            <div className="text-xs font-medium text-[var(--arch-text)]">
              Local Persistence Active
            </div>
            <p className="mt-1 text-xs text-[var(--arch-text-secondary)]">
              {projects.length} saved architectural project(s) stored in browser persistence. Cloud synchronization and multi-user authentication hooks are decoupled in the storage layer for future deployment.
            </p>
          </div>

          <label className="block">
            <span className="text-xs text-[var(--arch-text-secondary)]">Researcher / Author Name</span>
            <input
              type="text"
              value={activeProject.author}
              onChange={(e) =>
                updateActiveProject((p) => ({ ...p, author: e.target.value }), false)
              }
              className="mt-1 w-full border border-[var(--arch-border)] bg-[var(--arch-bg)] px-2.5 py-1.5 text-xs text-[var(--arch-text)]"
            />
          </label>

          <div className="flex items-center justify-between border-t border-[var(--arch-border)] pt-3">
            <span className="text-xs text-[var(--arch-text)]">Interface Theme</span>
            <button
              type="button"
              onClick={toggleTheme}
              className="border border-[var(--arch-border)] px-3 py-1 text-xs font-medium text-[var(--arch-text)] hover:bg-[var(--arch-bg)] cursor-pointer"
            >
              {theme === 'dark' ? 'Dark Charcoal' : 'Light Paper'} (Switch)
            </button>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => {
                setProfileOpen(false);
                setRoute('projects');
              }}
              className="border border-[var(--arch-border)] px-3 py-1.5 text-xs font-medium text-[var(--arch-text)] cursor-pointer"
            >
              Manage Projects
            </button>
            <button
              type="button"
              onClick={() => setProfileOpen(false)}
              className="bg-[var(--arch-text)] px-3.5 py-1.5 text-xs font-medium text-[var(--arch-surface)] cursor-pointer"
            >
              Done
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
