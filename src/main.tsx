import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app/App';
import { initProjects, newProjectFromScene } from './features/projects/projectService';
import { installLinkKeeper } from './features/scenes/linkActions';
import './index.css';

const container = document.getElementById('root');
if (!container) throw new Error('Root element #root not found');

createRoot(container).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// Reopen the last project (or start a new one). Storage failures surface as a
// visible save status; the editor works either way. A link with ?scene=<id>
// then starts a new project from that starter scene (once: the parameter is
// dropped so a refresh reopens the project, not a second copy).
void initProjects().then(() => {
  const url = new URL(window.location.href);
  const scene = url.searchParams.get('scene');
  if (!scene) return;
  url.searchParams.delete('scene');
  window.history.replaceState(null, '', url);
  void newProjectFromScene(scene);
});
// Keep contacts between figures when bodies, placements or held items change (Phase 6.5).
installLinkKeeper();
