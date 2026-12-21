import { RigInspectorPanel } from '../components/panels/RigInspectorPanel';
import { TopBar } from '../components/layout/TopBar';
import { WorkspaceViewport } from '../components/layout/WorkspaceViewport';

/**
 * Phase 0 shell: top bar + full-bleed viewport + optional inspector.
 * Desktop shows the inspector as a right sidebar; mobile as a bottom sheet
 * over the viewport (docs/MOBILE_UX.md).
 */
export function App() {
  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-surface text-fg">
      <TopBar />
      <main className="relative flex min-h-0 flex-1">
        <WorkspaceViewport />
        <RigInspectorPanel />
      </main>
    </div>
  );
}
