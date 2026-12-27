import { useEffect } from 'react';
import { NoticeToast } from '../components/common/NoticeToast';
import { SettingsDialog } from '../components/dialogs/SettingsDialog';
import { TopBar } from '../components/layout/TopBar';
import { WorkspaceViewport } from '../components/layout/WorkspaceViewport';
import { InspectorPanel } from '../components/panels/InspectorPanel';
import { LibraryPanel } from '../components/panels/LibraryPanel';
import '../store/selectionGuard';
import { handleShortcut } from './shortcuts';

/**
 * Shell: top bar + viewport + context panels. Desktop: library on the
 * left, inspector on the right. Mobile: one sheet at a time below the
 * viewport (docs/MOBILE_UX.md).
 */
export function App() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => void handleShortcut(e);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-surface text-fg">
      <TopBar />
      <main className="relative flex min-h-0 flex-1 flex-col md:flex-row">
        <LibraryPanel />
        <WorkspaceViewport />
        <InspectorPanel />
      </main>
      <SettingsDialog />
      <NoticeToast />
    </div>
  );
}
