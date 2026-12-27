import { SHORTCUTS } from '../../app/shortcuts';
import { useEffect, useRef } from 'react';
import { LIGHTING_PRESETS } from '../../data/defaults/lighting';
import { enforceLimits } from '../../features/posing/poseActions';
import { usePreferences, type Defaults } from '../../store/preferences';
import { useWorkspaceStore, type FloorStyle, type InteractionMode, type SettingsTab } from '../../store/workspaceStore';
import { ExportSection } from './ExportSection';
import { IconButton } from '../common/IconButton';
import { Segmented } from '../controls/Segmented';
import { QualityControl } from '../panels/SoftItemControls';
import { RigInfo } from '../panels/RigInfo';
import { ProjectSection } from './ProjectSection';

const TABS: { id: SettingsTab; label: string }[] = [
  { id: 'project', label: 'Project' },
  { id: 'export', label: 'Export' },
  { id: 'view', label: 'View' },
  { id: 'defaults', label: 'Defaults' },
];

/**
 * Settings: everything used rarely, kept off the workspace. The project (save,
 * import, other projects), exports (image, 3D model), view options, and defaults
 * for new projects.
 * A sheet from the bottom on phones, a centred panel on wide screens.
 */
export function SettingsDialog() {
  const open = useWorkspaceStore((s) => s.settingsOpen);
  const openSettings = useWorkspaceStore((s) => s.openSettings);
  const close = useWorkspaceStore((s) => s.closeSettings);
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        close();
      }
    };
    window.addEventListener('keydown', onKey, true);
    panelRef.current?.focus();
    return () => window.removeEventListener('keydown', onKey, true);
  }, [open, close]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 md:items-start md:pt-16" onClick={close}>
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label="Settings"
        data-testid="settings-dialog"
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[88dvh] w-full flex-col rounded-t-xl border border-line bg-surface shadow-2xl outline-none md:max-w-lg md:rounded-xl"
      >
        <div className="flex items-center justify-between border-b border-line pl-2 pr-1">
          <div role="tablist" aria-label="Settings sections" className="flex">
            {TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={open === t.id}
                data-testid={`settings-tab-${t.id}`}
                onClick={() => openSettings(t.id)}
                className={`h-11 border-b-2 px-3 text-sm font-semibold ${open === t.id ? 'border-accent text-fg' : 'border-transparent text-fg-muted hover:text-fg'}`}
              >
                {t.label}
              </button>
            ))}
          </div>
          <IconButton icon="close" label="Close settings" onClick={close} data-testid="settings-close" />
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4 pb-[calc(1rem+env(safe-area-inset-bottom))]">
          {open === 'project' && <ProjectSection onClose={close} />}
          {open === 'export' && <ExportSection />}
          {open === 'view' && <ViewSection />}
          {open === 'defaults' && <DefaultsSection />}
        </div>
      </div>
    </div>
  );
}

const ROW = 'flex items-center justify-between gap-3 text-sm text-fg';
const HINT = 'block text-xs text-fg-subtle';

function Check({ testId, checked, onChange }: { testId: string; checked: boolean; onChange: (on: boolean) => void }) {
  return <input type="checkbox" data-testid={testId} className="h-5 w-5 shrink-0 accent-[var(--ak-accent)]" checked={checked} onChange={(e) => onChange(e.target.checked)} />;
}

function ViewSection() {
  const w = useWorkspaceStore();
  return (
    <div className="space-y-4" data-testid="settings-view">
      <label className={ROW}>
        <span>
          Anatomical limits
          <span className={HINT}>Joints stay in range and body parts stay out of the body. Turn off for stylised or impossible poses.</span>
        </span>
        <Check
          testId="limits-toggle"
          checked={w.limitsEnabled}
          onChange={(on) => {
            w.setLimitsEnabled(on);
            if (on) enforceLimits();
          }}
        />
      </label>
      <div className={ROW}>
        <span>
          Joint handle
          <span className={HINT}>In a corner panel (easy on a phone), or on the body.</span>
        </span>
        <Segmented
          label="Joint handle"
          value={w.gizmoPlacement}
          onChange={w.setGizmoPlacement}
          options={[
            { value: 'corner', label: 'Corner', testId: 'gizmo-placement-corner' },
            { value: 'body', label: 'On body', testId: 'gizmo-placement-body' },
          ]}
        />
      </div>
      <div className={ROW}>
        <span>Handle axes</span>
        <Segmented
          label="Handle axes"
          value={w.gizmoSpace}
          onChange={w.setGizmoSpace}
          options={[
            { value: 'local', label: 'Joint', testId: 'gizmo-space-local' },
            { value: 'world', label: 'World', testId: 'gizmo-space-world' },
          ]}
        />
      </div>
      <label className={ROW}>
        <span>Show skeleton</span>
        <Check testId="skeleton-toggle" checked={w.showSkeleton} onChange={() => w.toggleSkeleton()} />
      </label>
      <label className={ROW}>
        <span>Show grid</span>
        <Check testId="grid-toggle" checked={w.showGrid} onChange={(on) => w.setShowGrid(on)} />
      </label>
      <div className="space-y-3 border-t border-line pt-4">
        <label className={ROW}>
          <span>
            Light drawing
            <span className={HINT}>For older or slower phones: fewer pixels, no shadows or reflections on items, the least hair. Saved on this device.</span>
          </span>
          <Check testId="light-drawing-toggle" checked={w.lightDrawing} onChange={(on) => w.setLightDrawing(on)} />
        </label>
        <QualityControl />
      </div>
      <div className="border-t border-line pt-4">
        <RigInfo />
      </div>
      <div className="hidden border-t border-line pt-4 sm:block" data-testid="shortcuts-list">
        <h3 className="mb-2 text-sm font-semibold text-fg">Keyboard shortcuts</h3>
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-xs">
          {SHORTCUTS.map((k) => (
            <div key={k.keys} className="contents">
              <dt className="font-mono whitespace-pre text-fg">{k.keys}</dt>
              <dd className="text-fg-muted">{k.does}</dd>
            </div>
          ))}
        </dl>
      </div>
    </div>
  );
}

function DefaultsSection() {
  const d = usePreferences((s) => s.defaults);
  const setDefault = usePreferences((s) => s.setDefault);
  const resetDefaults = usePreferences((s) => s.resetDefaults);
  return (
    <div className="space-y-4" data-testid="settings-defaults">
      <p className="text-xs text-fg-subtle">For new projects and when Akriti opens. Projects you already have keep their own settings.</p>
      <label className={ROW}>
        <span>Lighting</span>
        <select
          data-testid="default-lighting"
          value={d.lighting}
          onChange={(e) => setDefault('lighting', e.target.value as Defaults['lighting'])}
          className="h-9 rounded-md border border-line bg-surface-raised px-2 text-sm text-fg"
        >
          {LIGHTING_PRESETS.map((p) => (
            <option key={p.id} value={p.id}>
              {p.label}
            </option>
          ))}
        </select>
      </label>
      <div className={ROW}>
        <span>Floor</span>
        <Segmented<FloorStyle>
          label="Default floor"
          value={d.floor}
          onChange={(v) => setDefault('floor', v)}
          options={[
            { value: 'shadow', label: 'Shadows', testId: 'default-floor-shadow' },
            { value: 'solid', label: 'Solid', testId: 'default-floor-solid' },
            { value: 'none', label: 'None', testId: 'default-floor-none' },
          ]}
        />
      </div>
      <div className={ROW}>
        <span>Open in</span>
        <Segmented<InteractionMode>
          label="Start mode"
          value={d.startMode}
          onChange={(v) => setDefault('startMode', v)}
          options={[
            { value: 'camera', label: '📷 Camera', testId: 'default-mode-camera' },
            { value: 'edit', label: '✋ Edit', testId: 'default-mode-edit' },
          ]}
        />
      </div>
      <button type="button" data-testid="defaults-reset" onClick={resetDefaults} className="text-xs text-fg-muted underline hover:text-fg">
        Back to the original defaults
      </button>
    </div>
  );
}
