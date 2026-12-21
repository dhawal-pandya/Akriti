import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app/App';
import { initProjects } from './features/projects/projectService';
import './index.css';

const container = document.getElementById('root');
if (!container) throw new Error('Root element #root not found');

createRoot(container).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// Reopen the last project (or start a new one). Storage failures surface as a
// visible save status; the editor works either way.
void initProjects();
