import { useCallback, useEffect, useState } from 'react';
import { NoticeToast } from '../components/common/NoticeToast';
import { ProjectsDialog } from '../components/dialogs/ProjectsDialog';
import { TopBar } from '../components/layout/TopBar';
import { WorkspaceViewport } from '../components/layout/WorkspaceViewport';
import { InspectorPanel } from '../components/panels/InspectorPanel';
import { LibraryPanel } from '../components/panels/LibraryPanel';
import { saveNow } from '../features/projects/projectService';
import { redo, undo } from '../store/historyStore';
import '../store/selectionGuard';
import { useWorkspaceStore } from '../store/workspaceStore';

const isTextField = (t: EventTarget | null) => {
  const el = t as HTMLElement | null;
  if (!el) return false;
  if (el.tagName === 'TEXTAREA' || el.isContentEditable) return true;
  return el.tagName === 'INPUT' && !['range', 'checkbox', 'radio', 'button'].includes((el as HTMLInputElement).type);
};

/**
 * Shell: top bar + viewport + context panels. Desktop: library on the
 * left, inspector on the right. Mobile: one sheet at a time below the
 * viewport (docs/MOBILE_UX.md).
 */
export function App() {
  const [projectsOpen, setProjectsOpen] = useState(false);
  const closeProjects = useCallback(() => setProjectsOpen(false), []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey;
      if (e.key === 'Escape' && !isTextField(e.target) && !(e.target as HTMLElement | null)?.closest?.('select')) {
        useWorkspaceStore.getState().select(null);
        return;
      }
      if (!mod) return;
      const key = e.key.toLowerCase();
      if (key === 's') {
        e.preventDefault();
        void saveNow();
        return;
      }
      if (isTextField(e.target)) return; // keep native text undo in text fields
      if (key === 'z' && !e.shiftKey) {
        e.preventDefault();
        undo();
      } else if ((key === 'z' && e.shiftKey) || key === 'y') {
        e.preventDefault();
        redo();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-surface text-fg">
      <TopBar onOpenProjects={() => setProjectsOpen(true)} />
      <main className="relative flex min-h-0 flex-1 flex-col md:flex-row">
        <LibraryPanel />
        <WorkspaceViewport />
        <InspectorPanel />
      </main>
      {projectsOpen && <ProjectsDialog onClose={closeProjects} />}
      <NoticeToast />
    </div>
  );
}
