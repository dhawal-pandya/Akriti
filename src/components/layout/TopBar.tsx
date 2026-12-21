import { BODY_MODELS } from '../../data/models/bodyModels';
import { useFigureStore } from '../../store/figureStore';
import { useWorkspaceStore } from '../../store/workspaceStore';
import { IconButton } from '../common/IconButton';

export function TopBar() {
  const theme = useWorkspaceStore((s) => s.theme);
  const toggleTheme = useWorkspaceStore((s) => s.toggleTheme);
  const inspectorOpen = useWorkspaceStore((s) => s.inspectorOpen);
  const setInspectorOpen = useWorkspaceStore((s) => s.setInspectorOpen);
  const bodyModelId = useFigureStore((s) => s.bodyModelId);
  const setBodyModel = useFigureStore((s) => s.setBodyModel);

  return (
    <header className="flex h-14 shrink-0 items-center gap-2 border-b border-line bg-surface px-2 pt-[env(safe-area-inset-top)] sm:px-3">
      <h1 className="flex items-baseline gap-2 px-1">
        <span className="font-display text-lg font-semibold tracking-wide text-fg">Akriti</span>
        <span className="hidden text-xs text-fg-subtle sm:inline">आकृति · figure studio</span>
      </h1>

      <div className="ml-auto flex items-center gap-1">
        <label className="sr-only" htmlFor="body-model">
          Body model
        </label>
        <select
          id="body-model"
          data-testid="body-model-select"
          value={bodyModelId}
          onChange={(e) => setBodyModel(e.target.value)}
          className="h-9 rounded-md border border-line bg-surface-raised px-2 text-sm text-fg focus-visible:outline-2 focus-visible:outline-accent"
        >
          {BODY_MODELS.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name}
            </option>
          ))}
        </select>
        <IconButton
          icon={theme === 'dark' ? 'sun' : 'moon'}
          label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
          onClick={toggleTheme}
          data-testid="theme-toggle"
        />
        <IconButton
          icon="inspect"
          label={inspectorOpen ? 'Close rig inspector' : 'Open rig inspector'}
          active={inspectorOpen}
          onClick={() => setInspectorOpen(!inspectorOpen)}
          data-testid="inspector-toggle"
        />
      </div>
    </header>
  );
}
