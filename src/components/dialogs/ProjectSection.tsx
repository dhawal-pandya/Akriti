import { useEffect, useState } from 'react';
import {
  deleteProject,
  duplicateProject,
  exportProjectFile,
  exportPoseFile,
  importPoseText,
  importProjectText,
  newProject,
  openProject,
  renameProject,
} from '../../features/projects/projectService';
import { useProjectStore } from '../../store/projectStore';
import { useWorkspaceStore } from '../../store/workspaceStore';
import { Button } from '../common/Button';
import { pickJsonFile } from '../common/FilePicker';
import { SaveStatusText } from '../layout/TopBar';

function formatWhen(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
}

const confirmDelete = (name: string) => window.confirm(`Delete “${name}”? This cannot be undone. Export it first if you may want it later.`);

/** Project management: rename, save, new, open, duplicate, delete, import/export (Settings → Project). */
export function ProjectSection({ onClose }: { onClose: () => void }) {
  const currentId = useProjectStore((s) => s.id);
  const currentName = useProjectStore((s) => s.name);
  const persisted = useProjectStore((s) => s.persisted);
  const projects = useProjectStore((s) => s.projects);
  const [draftName, setDraftName] = useState(currentName);

  useEffect(() => setDraftName(currentName), [currentName, currentId]);

  const commitName = () => {
    if (draftName.trim()) renameProject(draftName);
    else setDraftName(currentName);
  };

  const others = projects.filter((p) => p.id !== currentId);

  return (
        <div className="space-y-5" data-testid="projects-dialog">
          <section className="space-y-2" aria-label="Current project">
            <label className="block text-xs text-fg-muted" htmlFor="project-name-input">
              Current project
            </label>
            <input
              id="project-name-input"
              data-testid="project-name-input"
              value={draftName}
              maxLength={200}
              onChange={(e) => setDraftName(e.target.value)}
              onBlur={commitName}
              onKeyDown={(e) => {
                if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
              }}
              className="h-10 w-full rounded-md border border-line bg-surface-raised px-3 text-sm text-fg focus-visible:outline-2 focus-visible:outline-accent"
            />
            <SaveStatusText className="block" />
            <div className="flex flex-wrap gap-1.5 pt-1">
              <Button data-testid="export-project" onClick={exportProjectFile} title="Download the whole project as a .akriti.json file">
                Export
              </Button>
              <Button data-testid="duplicate-current" onClick={() => void duplicateProject(currentId)}>
                Duplicate
              </Button>
              {persisted && (
                <Button
                  variant="danger"
                  data-testid="delete-current"
                  onClick={() => {
                    if (confirmDelete(currentName)) void deleteProject(currentId);
                  }}
                >
                  Delete
                </Button>
              )}
            </div>
          </section>

          <section className="flex flex-wrap gap-1.5 border-t border-line pt-4">
            <Button
              variant="primary"
              data-testid="new-project"
              onClick={async () => {
                await newProject();
                onClose();
              }}
            >
              New project
            </Button>
            <Button data-testid="start-from-scene" title="Start a new project from a ready-made scene" onClick={() => useWorkspaceStore.getState().showScenePresets()}>
              Start from a scene…
            </Button>
            <Button
              data-testid="import-project"
              title="Open a .akriti.json file as a new project"
              onClick={async () => {
                const text = await pickJsonFile();
                if (text !== null && (await importProjectText(text))) onClose();
              }}
            >
              Import project…
            </Button>
          </section>

          <section className="space-y-2 border-t border-line pt-4" aria-label="Pose files">
            <h3 className="text-xs text-fg-muted">Pose of the figure being edited</h3>
            <div className="flex flex-wrap gap-1.5">
              <Button data-testid="export-pose" onClick={exportPoseFile} title="Download this pose as a .pose.json file">
                Export pose
              </Button>
              <Button
                data-testid="import-pose"
                title="Apply a .pose.json file to the figure being edited"
                onClick={async () => {
                  const text = await pickJsonFile();
                  if (text !== null && importPoseText(text)) onClose();
                }}
              >
                Import pose…
              </Button>
            </div>
          </section>

          <section className="space-y-2 border-t border-line pt-4" aria-label="Saved projects">
            <h3 className="text-xs text-fg-muted">Saved in this browser</h3>
            {others.length === 0 && <p className="text-sm text-fg-subtle">No other projects yet.</p>}
            <ul className="space-y-1" data-testid="project-list">
              {others.map((p) => (
                <li key={p.id} className="flex items-center gap-1 rounded-md hover:bg-surface-hover" data-testid="project-item" data-project-id={p.id}>
                  <button
                    type="button"
                    disabled={!!p.damaged}
                    title={p.damaged}
                    onClick={async () => {
                      await openProject(p.id);
                      onClose();
                    }}
                    className="min-w-0 flex-1 px-3 py-2 text-left disabled:opacity-60"
                  >
                    <span className="block truncate text-sm text-fg">{p.name}</span>
                    <span className="block text-xs text-fg-subtle">{p.damaged ? 'Damaged — cannot be opened' : formatWhen(p.updatedAt)}</span>
                  </button>
                  {!p.damaged && (
                    <button type="button" className="h-9 rounded px-2 text-xs text-fg-muted hover:text-fg" onClick={() => void duplicateProject(p.id)}>
                      Duplicate
                    </button>
                  )}
                  <button
                    type="button"
                    className="h-9 rounded px-2 text-xs text-danger"
                    onClick={() => {
                      if (confirmDelete(p.name)) void deleteProject(p.id);
                    }}
                  >
                    Delete
                  </button>
                </li>
              ))}
            </ul>
          </section>



          <p className="text-xs leading-relaxed text-fg-subtle">
            Projects are saved automatically in this browser only. Export a project to keep a copy or move it to another device.
          </p>
        </div>
  );
}
