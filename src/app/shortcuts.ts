import { deleteAttachment } from '../features/accessories/attachmentActions';
import { saveNow } from '../features/projects/projectService';
import { getFigureRuntime } from '../engine/scene/figureRuntime';
import { redo, undo } from '../store/historyStore';
import { useWorkspaceStore } from '../store/workspaceStore';

/** The laptop's keys (post-roadmap review #12), listed in Settings → View. */
export const SHORTCUTS: readonly { keys: string; does: string }[] = [
  { keys: 'E', does: 'Edit mode (pose)' },
  { keys: 'C', does: 'Camera mode (look around)' },
  { keys: 'F', does: 'Focus: centre the view on the selected part or item, else the figure' },
  { keys: 'Delete', does: 'Remove the selected item' },
  { keys: 'Esc', does: 'Clear the selection' },
  { keys: 'Ctrl Z', does: 'Undo' },
  { keys: 'Ctrl Shift Z  or  Ctrl Y', does: 'Redo' },
  { keys: 'Ctrl S', does: 'Save now' },
  { keys: '?', does: 'This list' },
];

const isTextField = (t: EventTarget | null) => {
  const el = t as HTMLElement | null;
  if (!el) return false;
  if (el.tagName === 'TEXTAREA' || el.isContentEditable) return true;
  return el.tagName === 'INPUT' && !['range', 'checkbox', 'radio', 'button'].includes((el as HTMLInputElement).type);
};

/** Centres the view on what is selected (a joint, an item) or, with nothing, on the figures. */
export function focusSelection(): void {
  const w = useWorkspaceStore.getState();
  const s = w.selection;
  const runtime = getFigureRuntime();
  let at: [number, number, number] | null = null;
  if (s?.kind === 'joint') at = runtime?.jointWorld?.(s.jointId, s.limbId) ?? null;
  else if (s?.kind === 'attachment') at = runtime?.attachmentWorld?.(s.id)?.position ?? null;
  w.requestFocus(at);
}

/** Handles a key press; true when it was a shortcut (and was used). */
export function handleShortcut(e: KeyboardEvent): boolean {
  const w = useWorkspaceStore.getState();
  const mod = e.metaKey || e.ctrlKey;
  const typing = isTextField(e.target);
  // A menu or a choice list keeps its own keys; so does an open dialog (Settings handles Escape).
  const inControl = !!(e.target as HTMLElement | null)?.closest?.('select, [role="menu"], [role="dialog"]');
  if (e.key === 'Escape' && !typing && !inControl) {
    w.select(null);
    return true;
  }
  const key = e.key.toLowerCase();
  if (mod) {
    if (key === 's') {
      e.preventDefault();
      void saveNow();
      return true;
    }
    if (typing) return false; // keep native text undo in text fields
    if (key === 'z' && !e.shiftKey) {
      e.preventDefault();
      undo();
      return true;
    }
    if ((key === 'z' && e.shiftKey) || key === 'y') {
      e.preventDefault();
      redo();
      return true;
    }
    return false;
  }
  if (typing || inControl || e.altKey || e.repeat) return false;
  if (key === 'e') w.setMode('edit');
  else if (key === 'c') w.setMode('camera');
  else if (key === 'f') focusSelection();
  else if ((e.key === 'Delete' || e.key === 'Backspace') && w.selection?.kind === 'attachment') deleteAttachment(w.selection.id);
  else if (e.key === '?') w.openSettings('view');
  else return false;
  e.preventDefault();
  return true;
}
