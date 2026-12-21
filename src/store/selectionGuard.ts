import { useFigureStore } from './figureStore';
import { useWorkspaceStore } from './workspaceStore';

/**
 * Keeps the selection valid whatever changes the figure — undo/redo, loading
 * a project, removing an arm: a selection pointing at an arm or item that no
 * longer exists is cleared instead of leaving a dangling reference.
 */
useFigureStore.subscribe((s, prev) => {
  if (s.limbs === prev.limbs && s.attachments === prev.attachments && s.sceneObjects === prev.sceneObjects) return;
  const sel = useWorkspaceStore.getState().selection;
  if (sel?.kind === 'joint' && sel.limbId && !s.limbs.some((l) => l.id === sel.limbId)) useWorkspaceStore.setState({ selection: null });
  if (sel?.kind === 'attachment' && !s.attachments.some((a) => a.id === sel.id) && !s.sceneObjects.some((o) => o.id === sel.id)) useWorkspaceStore.setState({ selection: null });
});
