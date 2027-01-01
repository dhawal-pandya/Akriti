import { getCreatureBody, isCreatureBody, speciesOfRig } from '../../engine/creatures/creatureJoints';
import { StorageUnavailableError } from '../../persistence/database';
import { DocumentError, parseJsonText, parsePoseDocument, readProjectFile } from '../../persistence/migrations';
import { projectRepository } from '../../persistence/repositories/projectRepository';
import { MAX_FIGURES_IN_FILE, type ProjectDocument } from '../../persistence/schemas';
import { useFigureStore } from '../../store/figureStore';
import { figureLimit, figureSwap, useCompositionStore } from '../../store/compositionStore';
import { asHistoryStep, clearHistory, undo, useHistoryStore, withoutHistory } from '../../store/historyStore';
import { showNotice, useProjectStore } from '../../store/projectStore';
import { useWorkspaceStore } from '../../store/workspaceStore';
import { downloadJson, fileStem } from '../../export/download';
import { warnAboutMissingAssets } from '../accessories/attachmentActions';
import { solveOnFigure } from '../posing/contactActions';
import { applyPoseData } from '../posing/poseActions';
import { blankProject, capturePose, captureProject, createId, figureOfDocument, loadComposition, loadIntoStores, nowIso } from './projectDocument';
import { allFigures } from '../figures/compositionActions';
import { SCENE_TEMPLATE_MAP } from '../../data/scenes/sceneTemplates';
import { sceneDocument } from '../scenes/sceneDocument';

/**
 * Project lifecycle: boot/recovery, autosave, named projects, import/export.
 *
 * Autosave: any change to the composition (pose, hips, placement, body,
 * scene, name) marks the project dirty and is written to IndexedDB after a
 * short debounce, and immediately when the page is hidden. Camera moves are
 * saved too but do not bump "last modified". A brand-new project is not
 * stored until its first real change, so opening the app never litters the
 * project list.
 */

export const AUTOSAVE_MS = 600;
const LAST_PROJECT_KEY = 'akriti.lastProjectId';

let saveTimer: ReturnType<typeof setTimeout> | undefined;
let contentDirty = false;
let cameraDirty = false;
let loading = false;
let saveChain: Promise<void> = Promise.resolve();
let storageAvailable = true;
let installed = false;

const errorMessage = (e: unknown) => (e instanceof Error ? e.message : String(e));

function rememberLast(id: string | null) {
  try {
    if (id) localStorage.setItem(LAST_PROJECT_KEY, id);
    else localStorage.removeItem(LAST_PROJECT_KEY);
  } catch {
    /* preferences unavailable: recovery falls back to a new project */
  }
}

function readLast(): string | null {
  try {
    return localStorage.getItem(LAST_PROJECT_KEY);
  } catch {
    return null;
  }
}

function markDirty(content: boolean) {
  if (loading) return;
  if (content) contentDirty = true;
  else cameraDirty = true;
  const p = useProjectStore.getState();
  // Never store an untouched new project just because the camera settled.
  if (!p.persisted && !contentDirty) return;
  if (!storageAvailable) return;
  if (p.status !== 'saving') useProjectStore.setState({ status: 'unsaved' });
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => void saveNow(), AUTOSAVE_MS);
}

/** Writes pending changes now (also used before switching projects and on page hide). */
export function saveNow(): Promise<void> {
  clearTimeout(saveTimer);
  saveChain = saveChain.then(async () => {
    const p = useProjectStore.getState();
    if (!storageAvailable || (!contentDirty && !(cameraDirty && p.persisted))) return;
    if (contentDirty) useProjectStore.setState({ updatedAt: nowIso() });
    const doc = captureProject();
    contentDirty = false;
    cameraDirty = false;
    useProjectStore.setState({ status: 'saving' });
    try {
      await projectRepository.put(doc);
      // Only report "saved" if nothing changed while writing.
      const stillCurrent = useProjectStore.getState().id === doc.id;
      if (stillCurrent) {
        const pending = contentDirty || cameraDirty;
        useProjectStore.setState({ persisted: true, status: pending ? 'unsaved' : 'saved', statusMessage: null });
        rememberLast(doc.id);
        // A change that arrived mid-write (e.g. the camera settling during a
        // project's first save, which markDirty skips) still needs writing.
        if (pending) {
          clearTimeout(saveTimer);
          saveTimer = setTimeout(() => void saveNow(), AUTOSAVE_MS);
        }
      }
      await refreshProjectList();
    } catch (e) {
      contentDirty = true; // keep it pending so a later save retries
      const unavailable = e instanceof StorageUnavailableError;
      if (unavailable) storageAvailable = false;
      useProjectStore.setState({ status: unavailable ? 'unavailable' : 'error', statusMessage: errorMessage(e) });
    }
  });
  return saveChain;
}

export async function refreshProjectList(): Promise<void> {
  if (!storageAvailable) return;
  try {
    useProjectStore.setState({ projects: await projectRepository.list() });
  } catch (e) {
    if (e instanceof StorageUnavailableError) storageAvailable = false;
  }
}

/** Applies a document to the app without recording undo steps or autosaving it again. */
function openDocument(doc: ProjectDocument, options: { persisted: boolean; restoreCamera: boolean }) {
  clearTimeout(saveTimer);
  loading = true;
  try {
    withoutHistory(() => loadIntoStores(doc, options));
  } finally {
    loading = false;
  }
  contentDirty = false;
  cameraDirty = false;
  clearHistory();
  if (!storageAvailable) useProjectStore.setState({ status: 'unavailable' });
  warnAboutMissingAssets();
}

function installAutosave() {
  if (installed) return;
  installed = true;
  useFigureStore.subscribe((s, prev) => {
    if (figureSwap.active) return;
    if (
      s.pose !== prev.pose ||
      s.hips !== prev.hips ||
      s.transform !== prev.transform ||
      s.bodyModelId !== prev.bodyModelId ||
      s.limbs !== prev.limbs ||
      s.attachments !== prev.attachments ||
      s.sceneObjects !== prev.sceneObjects ||
      s.skin !== prev.skin ||
      s.shape !== prev.shape ||
      s.face !== prev.face ||
      s.colours !== prev.colours ||
      s.garments !== prev.garments ||
      s.wind !== prev.wind
    )
      markDirty(true);
  });
  // Which figure is being edited does not change the work; the figures themselves do.
  useCompositionStore.subscribe((s, prev) => {
    if (!figureSwap.active && (s.figures !== prev.figures || s.parked !== prev.parked || s.links !== prev.links || s.crowd !== prev.crowd)) markDirty(true);
  });
  useWorkspaceStore.subscribe((s, prev) => {
    if (
      s.showGrid !== prev.showGrid ||
      s.materialMode !== prev.materialMode ||
      s.lighting !== prev.lighting ||
      s.lightIntensity !== prev.lightIntensity ||
      s.background !== prev.background ||
      s.floor !== prev.floor ||
      s.finish !== prev.finish
    )
      markDirty(true);
    else if (s.camera !== prev.camera) markDirty(false);
  });
  if (typeof window !== 'undefined') {
    const flush = () => void saveNow();
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') flush();
    });
  }
}

/**
 * Boot: reopen the last project (recovery after refresh), or start a new one.
 * Never throws; storage problems become a visible status.
 */
export async function initProjects(): Promise<void> {
  installAutosave();
  try {
    await refreshProjectList();
    const lastId = readLast();
    if (lastId) {
      const doc = await projectRepository.get(lastId);
      if (doc) {
        openDocument(doc, { persisted: true, restoreCamera: true });
        return;
      }
    }
  } catch (e) {
    if (e instanceof StorageUnavailableError) {
      storageAvailable = false;
    } else {
      showNotice('error', `Couldn't reopen your last project. ${errorMessage(e)}`);
    }
  }
  openDocument(blankProject(), { persisted: false, restoreCamera: false });
}

export async function newProject(): Promise<void> {
  await saveNow();
  openDocument(blankProject(), { persisted: false, restoreCamera: false });
}

/**
 * Starts a new project from a starter scene (Phase 6.5), for `?scene=` links:
 * following a link never replaces the work in hand. The scene is built afresh
 * from its template, so editing it never changes the template; it is saved
 * as the user's own project straight away. (The Presets gallery loads a scene
 * into the current project instead: `loadScene`.)
 */
export async function newProjectFromScene(sceneId: string): Promise<boolean> {
  const template = SCENE_TEMPLATE_MAP.get(sceneId);
  if (!template) {
    showNotice('error', 'That starter scene does not exist.');
    return false;
  }
  await saveNow();
  let doc: ProjectDocument;
  try {
    doc = sceneDocument(template);
  } catch (e) {
    showNotice('error', `Couldn't open the scene. ${errorMessage(e)}`);
    return false;
  }
  openDocument(doc, { persisted: false, restoreCamera: !!template.camera });
  markDirty(true);
  return true;
}

/**
 * Loads a starter scene into the project being worked on, replacing its
 * figures, contacts and scene, as one undo step (Undo brings the previous
 * figures back). The project keeps its id; an untitled one takes the scene's
 * name. The contacts are made once the figures load, amending the same step.
 */
export function loadScene(sceneId: string): boolean {
  const template = SCENE_TEMPLATE_MAP.get(sceneId);
  if (!template) {
    showNotice('error', 'That starter scene does not exist.');
    return false;
  }
  let doc: ProjectDocument;
  try {
    doc = sceneDocument(template);
  } catch (e) {
    showNotice('error', `Couldn't load the scene. ${errorMessage(e)}`);
    return false;
  }
  const before = useHistoryStore.getState().past.at(-1);
  asHistoryStep(() => loadComposition(doc, { restoreCamera: !!template.camera }));
  // The scene's own undo step (the contacts, solved later, amend it rather than add one).
  const step = useHistoryStore.getState().past.at(-1);
  // A scene without its own view is framed afresh, never left where the last one was.
  if (!template.camera) useWorkspaceStore.getState().requestCameraReset();
  const renamedFrom = useProjectStore.getState().name === blankProject().name ? blankProject().name : null;
  if (renamedFrom) renameProject(template.name);
  markDirty(true);
  warnAboutMissingAssets();
  // Undo offered right in the notice (post-roadmap review #7), while the scene is still the last step.
  const live = () => step !== before && useHistoryStore.getState().past.at(-1) === step;
  showNotice('info', `Loaded “${template.name}” into this project.`, {
    label: 'Undo',
    live,
    run: () => {
      if (!live()) return;
      undo();
      if (renamedFrom && useProjectStore.getState().name === template.name) renameProject(renamedFrom);
    },
  });
  return true;
}

/**
 * Adds a starter scene's figures to the ones already here (post-roadmap review
 * #8), as one undo step, instead of replacing them: they stand together to the
 * right of the figures here, keep their poses, items and contacts between
 * them, and the scene's free-standing items come too. The project's own
 * lighting, floor and background stay. Not on a phone (one figure at a time).
 */
export function addScene(sceneId: string): boolean {
  const template = SCENE_TEMPLATE_MAP.get(sceneId);
  if (!template) {
    showNotice('error', 'That starter scene does not exist.');
    return false;
  }
  const c = useCompositionStore.getState();
  if (figureLimit() === 1) {
    showNotice('info', 'Phones edit one figure at a time. Open this project on a laptop to add a scene’s figures to it.');
    return false;
  }
  if (c.figures.length + template.figures.length > MAX_FIGURES_IN_FILE) {
    showNotice('info', `A project holds up to ${MAX_FIGURES_IN_FILE} figures; “${template.name}” has ${template.figures.length} and this one ${c.figures.length}.`);
    return false;
  }
  let doc: ProjectDocument;
  try {
    doc = sceneDocument(template);
  } catch (e) {
    showNotice('error', `Couldn't add the scene. ${errorMessage(e)}`);
    return false;
  }
  // Beside the figures here: the scene's leftmost figure a step right of the rightmost one here.
  const here = allFigures().map((f) => f.data.transform.position);
  const xs = doc.figures.map((f) => f.transform.position[0]);
  const shift = Math.round((Math.max(...here.map((p) => p[0])) + 1.2 - Math.min(...xs)) * 1000) / 1000;
  const ids = new Map(doc.figures.map((f) => [f.id, createId()]));
  const added = doc.figures.map((f) => {
    const data = figureOfDocument(f);
    const [x, y, z] = data.transform.position;
    data.transform = { ...data.transform, position: [Math.round((x + shift) * 1000) / 1000, y, z] };
    return { id: ids.get(f.id)!, name: f.name, data };
  });
  const links = (doc.scene.links ?? []).map((l) => ({ ...structuredClone(l), id: createId(), from: ids.get(l.from) ?? l.from, to: ids.get(l.to) ?? l.to }));
  // Its crowds copy its own figures, shifted with them.
  const crowd = (doc.scene.crowd ?? []).map((g) => ({ ...structuredClone(g), id: createId(), of: g.of.map((id) => ids.get(id) ?? id), at: [Math.round((g.at[0] + shift) * 1000) / 1000, g.at[1]] as [number, number] }));
  const objects = doc.scene.objects.map((o) => {
    const copy = structuredClone(o);
    copy.id = createId();
    copy.transform.position = [Math.round((copy.transform.position[0] + shift) * 1000) / 1000, copy.transform.position[1], copy.transform.position[2]];
    return copy;
  });
  const before = useHistoryStore.getState().past.at(-1);
  asHistoryStep(() => {
    useCompositionStore.setState({
      figures: [...c.figures, ...added.map((a) => ({ id: a.id, name: a.name }))],
      parked: { ...c.parked, ...Object.fromEntries(added.map((a) => [a.id, a.data])) },
      links: [...c.links, ...links],
      crowd: [...c.crowd, ...crowd],
    });
    if (objects.length) useFigureStore.setState({ sceneObjects: [...useFigureStore.getState().sceneObjects, ...objects] });
  });
  const step = useHistoryStore.getState().past.at(-1);
  // Frame everything: the figures here and the ones added.
  useWorkspaceStore.getState().requestCameraReset();
  markDirty(true);
  warnAboutMissingAssets();
  const live = () => step !== before && useHistoryStore.getState().past.at(-1) === step;
  const count = added.length === 1 ? '1 figure' : `${added.length} figures`;
  showNotice('info', `Added “${template.name}” (${count}) beside the figures here.`, { label: 'Undo', live, run: () => live() && undo() });
  return true;
}

export async function openProject(id: string): Promise<void> {
  await saveNow();
  try {
    const doc = await projectRepository.get(id);
    if (!doc) {
      showNotice('error', 'That project no longer exists.');
      await refreshProjectList();
      return;
    }
    openDocument(doc, { persisted: true, restoreCamera: true });
    rememberLast(id);
  } catch (e) {
    showNotice('error', e instanceof DocumentError ? e.message : `Couldn't open the project. ${errorMessage(e)}`);
  }
}

export function renameProject(name: string): void {
  const trimmed = name.trim().slice(0, 200);
  if (!trimmed || trimmed === useProjectStore.getState().name) return;
  useProjectStore.setState({ name: trimmed });
  markDirty(true);
}

/** Copies a project (deeply — no shared state) under a new id. Returns the new id. */
export async function duplicateProject(id: string): Promise<string | null> {
  try {
    const current = useProjectStore.getState();
    const source = id === current.id ? captureProject() : await projectRepository.get(id);
    if (!source) throw new Error('Project not found.');
    const t = nowIso();
    const copy: ProjectDocument = {
      ...structuredClone(source),
      id: createId(),
      name: `${source.name} (copy)`.slice(0, 200),
      createdAt: t,
      updatedAt: t,
      figures: source.figures.map((f) => ({ ...structuredClone(f), id: createId() })),
    };
    await projectRepository.put(copy);
    await refreshProjectList();
    showNotice('info', `Created “${copy.name}”.`);
    return copy.id;
  } catch (e) {
    showNotice('error', `Couldn't duplicate the project. ${errorMessage(e)}`);
    return null;
  }
}

export async function deleteProject(id: string): Promise<void> {
  try {
    await projectRepository.delete(id);
    if (id === useProjectStore.getState().id) {
      rememberLast(null);
      contentDirty = false;
      cameraDirty = false;
      openDocument(blankProject(), { persisted: false, restoreCamera: false });
    }
    await refreshProjectList();
  } catch (e) {
    showNotice('error', `Couldn't delete the project. ${errorMessage(e)}`);
  }
}

// ---- files -----------------------------------------------------------------

export function exportProjectFile(): void {
  const doc = captureProject();
  downloadJson(`${fileStem(doc.name)}.akriti.json`, doc);
}

export function exportPoseFile(): void {
  const doc = capturePose();
  downloadJson(`${fileStem(doc.name ?? 'pose')}.pose.json`, doc);
}

/**
 * Imports a project file as a new saved project and opens it. A project whose
 * id already exists here is imported as a separate copy — never overwritten.
 */
export async function importProjectText(text: string): Promise<boolean> {
  let doc: ProjectDocument;
  let repairs: string[];
  try {
    ({ doc, repairs } = readProjectFile(parseJsonText(text)));
  } catch (e) {
    showNotice('error', e instanceof DocumentError ? e.message : `Couldn't read the file. ${errorMessage(e)}`);
    return false;
  }
  await saveNow();
  let persisted = false;
  if (storageAvailable) {
    try {
      if (await projectRepository.exists(doc.id)) {
        doc = { ...doc, id: createId(), name: `${doc.name} (imported)`.slice(0, 200) };
      }
      doc = { ...doc, updatedAt: nowIso() };
      await projectRepository.put(doc);
      persisted = true;
    } catch (e) {
      if (e instanceof StorageUnavailableError) storageAvailable = false;
    }
  }
  openDocument(doc, { persisted, restoreCamera: true });
  if (persisted) rememberLast(doc.id);
  await refreshProjectList();
  if (repairs.length) showNotice('info', `Opened “${doc.name}”, with repairs: ${repairs.join('; ')}.`);
  else showNotice('info', `Opened “${doc.name}”.`);
  return true;
}

/** Applies a pose file to the current figure (one undo step). */
export function importPoseText(text: string): boolean {
  try {
    const doc = parsePoseDocument(parseJsonText(text));
    // A pose is for one kind of body: a horse's on a horse, a human's on a man or woman (Phase 14).
    const forSpecies = speciesOfRig(doc.rig);
    const body = useFigureStore.getState().bodyModelId;
    const here = isCreatureBody(body) ? body : null;
    if (forSpecies !== here) {
      const what = (s: string | null) => (s ? `a ${getCreatureBody(s)?.name.toLowerCase() ?? s}` : 'a human figure');
      throw new DocumentError('invalid', `This pose is for ${what(forSpecies)}; the figure being edited is ${what(here)}.`);
    }
    // Contacts the pose made on its source body are re-made on this figure's body.
    const joints = solveOnFigure(doc.pose.joints, doc.pose.hips, doc.contacts);
    const skipped = applyPoseData({ joints, hips: doc.pose.hips }, { limbPoses: doc.limbPoses, ground: doc.grounded });
    const name = doc.name ? `pose “${doc.name}”` : 'pose';
    showNotice(
      'info',
      skipped > 0 ? `Applied ${name}. ${skipped} arm pose${skipped === 1 ? '' : 's'} had no matching arm on this figure and ${skipped === 1 ? 'was' : 'were'} skipped.` : `Applied ${name}.`,
    );
    return true;
  } catch (e) {
    showNotice('error', e instanceof DocumentError ? e.message : `Couldn't read the file. ${errorMessage(e)}`);
    return false;
  }
}

/** Test seam: forget module state between tests. */
export function __resetProjectServiceForTests(): void {
  clearTimeout(saveTimer);
  contentDirty = false;
  cameraDirty = false;
  loading = false;
  storageAvailable = true;
  saveChain = Promise.resolve();
}
