import { ASSET_MAP } from '../../data/assets/catalogue';
import {
  compatibleTargets,
  deleteAttachment,
  duplicateAttachment,
  resetAttachmentTransform,
  retargetAttachment,
  setAttachmentAxis,
  setAttachmentTransform,
  setAttachmentVisible,
} from '../../features/accessories/attachmentActions';
import { jointRefLabel } from '../../features/figures/labels';
import { useFigureStore } from '../../store/figureStore';
import { useWorkspaceStore } from '../../store/workspaceStore';
import { refKey } from '../../types/figure';
import { AxisSlider } from '../controls/AxisSlider';
import { Segmented } from '../controls/Segmented';

const POSITION_AXES = [
  { i: 1, label: 'Up / down' },
  { i: 2, label: 'Forward / back' },
  { i: 0, label: 'Left / right' },
] as const;
const ROTATION_AXES = [
  { i: 0, label: 'Tilt (X)' },
  { i: 1, label: 'Turn (Y)' },
  { i: 2, label: 'Roll (Z)' },
] as const;

const small = 'h-8 rounded-md border border-line px-2 text-xs text-fg hover:bg-surface-hover';

/** Placement of one attached item, relative to the joint it follows. */
export function AttachmentInspector({ id }: { id: string }) {
  const item = useFigureStore((s) => s.attachments.find((a) => a.id === id));
  const limbs = useFigureStore((s) => s.limbs);
  const gizmoMode = useWorkspaceStore((s) => s.figureGizmoMode);
  const setGizmoMode = useWorkspaceStore((s) => s.setFigureGizmoMode);
  if (!item) return null;
  const asset = ASSET_MAP.get(item.assetId);
  const targets = asset ? compatibleTargets(asset) : [item.target];
  if (!targets.some((t) => refKey(t) === refKey(item.target))) targets.unshift(item.target);
  const { transform } = item;

  return (
    <section aria-label="Item controls" data-testid="attachment-inspector" data-attachment={id}>
      <div className="mb-3 flex items-center justify-between gap-2">
        <h3 className="text-base font-semibold text-fg" data-testid="selected-item-label">
          {asset?.name ?? `Missing asset “${item.assetId}”`}
        </h3>
        <button type="button" data-testid="reset-item" onClick={() => resetAttachmentTransform(id)} className={small}>
          Reset placement
        </button>
      </div>
      <label className="mb-3 flex items-center justify-between gap-2 text-xs text-fg-muted">
        Attached to
        <select
          data-testid="item-target"
          value={refKey(item.target)}
          onChange={(e) => {
            const t = targets.find((x) => refKey(x) === e.target.value);
            if (t) retargetAttachment(id, t);
          }}
          className="h-8 max-w-[11rem] rounded-md border border-line bg-surface px-2 text-xs text-fg"
        >
          {targets.map((t) => (
            <option key={refKey(t)} value={refKey(t)}>
              {jointRefLabel(t, limbs)}
            </option>
          ))}
        </select>
      </label>
      <div className="mb-3">
        <Segmented
          label="Gizmo"
          value={gizmoMode}
          onChange={setGizmoMode}
          options={[
            { value: 'translate', label: 'Move', testId: 'item-gizmo-move' },
            { value: 'rotate', label: 'Rotate', testId: 'item-gizmo-rotate' },
          ]}
        />
      </div>
      <div className="space-y-2">
        {POSITION_AXES.map((a) => (
          <AxisSlider
            key={`p${a.i}`}
            testId={`item-position-${a.i}`}
            label={a.label}
            unit="m"
            step={0.005}
            min={-0.6}
            max={0.6}
            value={transform.position[a.i]}
            onChange={(v) => setAttachmentAxis(id, 'position', a.i, v)}
          />
        ))}
        {ROTATION_AXES.map((a) => (
          <AxisSlider
            key={`r${a.i}`}
            testId={`item-rotation-${a.i}`}
            label={a.label}
            min={-180}
            max={180}
            value={transform.rotation[a.i]}
            onChange={(v) => setAttachmentAxis(id, 'rotation', a.i, v)}
          />
        ))}
        <AxisSlider
          testId="item-scale"
          label="Size"
          unit="×"
          step={0.01}
          min={0.2}
          max={3}
          value={transform.scale}
          onChange={(v) => Number.isFinite(v) && v > 0 && setAttachmentTransform(id, { scale: v })}
        />
      </div>
      <div className="mt-3 flex flex-wrap gap-1">
        <button type="button" data-testid="item-toggle-visible" onClick={() => setAttachmentVisible(id, !item.visible)} className={small}>
          {item.visible ? 'Hide' : 'Show'}
        </button>
        <button type="button" data-testid="item-duplicate" onClick={() => duplicateAttachment(id)} className={small}>
          Duplicate
        </button>
        <button type="button" data-testid="item-delete" onClick={() => deleteAttachment(id)} className={`${small} text-danger`}>
          Delete
        </button>
      </div>
    </section>
  );
}
