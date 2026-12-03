/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { StudioProvider, useStudioStore } from './state/useStudioStore';
import { TopNav } from './components/TopNav';
import { ExplorePage } from './components/pages/ExplorePage';
import { StudioPage } from './components/studio/StudioPage';
import { DiagramLibraryPage } from './components/pages/DiagramLibraryPage';
import { LearningLabPage } from './components/pages/LearningLabPage';
import { ResearchPage } from './components/pages/ResearchPage';
import { ProjectsPage } from './components/pages/ProjectsPage';
import { MaterialLibraryModal } from './components/studio/MaterialLibraryModal';
import { ImportModal } from './components/studio/ImportModal';
import { SearchModal } from './components/modals/SearchModal';
import { ProfileModal } from './components/modals/ProfileModal';

const AppShell: React.FC = () => {
  const { route } = useStudioStore();

  return (
    <div className="min-h-screen bg-[var(--arch-bg)] text-[var(--arch-text)]">
      <TopNav />
      {route === 'explore' && <ExplorePage />}
      {route === 'studio' && <StudioPage />}
      {route === 'library' && <DiagramLibraryPage />}
      {route === 'learning' && <LearningLabPage />}
      {route === 'research' && <ResearchPage />}
      {route === 'projects' && <ProjectsPage />}

      <MaterialLibraryModal />
      <ImportModal />
      <SearchModal />
      <ProfileModal />
    </div>
  );
};

export default function App() {
  return (
    <StudioProvider>
      <AppShell />
    </StudioProvider>
  );
}
