import { create } from 'zustand';
import type { ProjectSummary } from '../persistence/repositories/projectRepository';

/**
 * new:         a fresh project with no changes yet (not stored until edited)
 * unsaved:     changes waiting for the autosave debounce
 * saving/saved
 * error:       the last save failed (statusMessage says why); work is still in memory
 * unavailable: storage is blocked in this browser session; export to keep work
 */
export type SaveStatus = 'new' | 'unsaved' | 'saving' | 'saved' | 'error' | 'unavailable';

export interface Notice {
  id: number;
  kind: 'info' | 'error';
  message: string;
}

interface ProjectState {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
  figureId: string;
  /** Whether this project exists in IndexedDB. */
  persisted: boolean;
  status: SaveStatus;
  statusMessage: string | null;
  projects: ProjectSummary[];
  notice: Notice | null;
}

export const useProjectStore = create<ProjectState>()(() => ({
  id: '',
  name: 'Untitled project',
  createdAt: '',
  updatedAt: '',
  figureId: '',
  persisted: false,
  status: 'new',
  statusMessage: null,
  projects: [],
  notice: null,
}));

let noticeId = 0;
export function showNotice(kind: Notice['kind'], message: string): void {
  useProjectStore.setState({ notice: { id: ++noticeId, kind, message } });
}
export function dismissNotice(): void {
  useProjectStore.setState({ notice: null });
}
