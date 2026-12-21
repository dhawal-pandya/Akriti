import { useEffect } from 'react';
import { InspectorPanel } from '../components/panels/InspectorPanel';
import { useWorkspaceStore } from '../store/workspaceStore';
import { TopBar } from '../components/layout/TopBar';
import { WorkspaceViewport } from '../components/layout/WorkspaceViewport';

/**
 * Shell: top bar + full-bleed viewport + context-sensitive inspector.
 * Desktop shows the inspector as a right sidebar; mobile as a bottom sheet
 * over the viewport (docs/MOBILE_UX.md).
 */
export function App() {
  // Esc clears the selection (when focus is not in a text field).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (e.key === 'Escape' && !(t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) useWorkspaceStore.getState().select(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-surface text-fg">
      <TopBar />
      <main className="relative flex min-h-0 flex-1 flex-col md:flex-row">
        <WorkspaceViewport />
        <InspectorPanel />
      </main>
    </div>
  );
}
