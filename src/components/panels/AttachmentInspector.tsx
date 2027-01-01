import { ASSET_MAP, TRAPPING_COLOUR_NAMES, type AssetDef } from '../../data/assets/catalogue';
import type { Attachment } from '../../types/figure';
import {
  attachToJoint,
  compatibleTargets,
  deleteAttachment,
  detachToScene,
  duplicateAttachment,
  resetAttachmentTransform,
  setAttachmentAxis,
  setAttachmentTransform,
  setAttachmentVisible,
  setItemColour,
  setItemMetal,
  standOnProp,
} from '../../features/accessories/attachmentActions';
import { floatOnWater, yokeHorses } from '../../features/accessories/propActions';
import { jointRefLabel } from '../../features/figures/labels';
import { useFigureStore } from '../../store/figureStore';
import { useWorkspaceStore } from '../../store/workspaceStore';
import { refKey } from '../../types/figure';
import { AxisSlider } from '../controls/AxisSlider';
import { Segmented } from '../controls/Segmented';
import { FurControls, MaskControls, SoftItemControls } from './SoftItemControls';
import { SOFT_DEFS, softKey } from '../../engine/drape/softParts';

const isSoft = (source: string | undefined) => softKey(source) in SOFT_DEFS;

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

const SCENE = '__scene__';

/**
 * A creature's trapping (Phase 14): fitted to its body, so it has no placement to set, only its
 * cloth's colour, its metal, and whether it is shown.
 */
function TrappingInspector({ item, asset }: { item: Attachment; asset: AssetDef }) {
  const colours = asset.creature?.colours ?? [];
  const current = item.colour ?? null;
  return (
    <section aria-label="Item controls" data-testid="attachment-inspector" data-attachment={item.id}>
      <h3 className="mb-1 text-base font-semibold text-fg" data-testid="selected-item-label">
        {asset.name}
      </h3>
      <p className="mb-3 text-xs leading-snug text-fg-subtle">Fitted to the body; it moves as the animal moves.</p>
      {colours.length > 0 && (
        <fieldset className="mb-3">
          <legend className="mb-1 text-xs text-fg-muted">Colour</legend>
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              data-testid="item-colour-own"
              aria-pressed={current === null}
              onClick={() => setItemColour(item.id, null)}
              className={`${small} ${current === null ? 'border-accent ring-1 ring-accent' : ''}`}
            >
              Its own
            </button>
            {colours.map((c) => (
              <button
                key={c}
                type="button"
                data-testid={`item-colour-${c.slice(1)}`}
                aria-label={TRAPPING_COLOUR_NAMES[c] ?? c}
                title={TRAPPING_COLOUR_NAMES[c] ?? c}
                aria-pressed={current === c}
                onClick={() => setItemColour(item.id, c)}
                className={`h-8 w-8 rounded-md border ${current === c ? 'border-accent ring-2 ring-accent' : 'border-line'}`}
                style={{ backgroundColor: c }}
              />
            ))}
          </div>
        </fieldset>
      )}
      {asset.metal && (
        <div className="mb-3">
          <Segmented
            label="Metal"
            value={item.metal ?? 'gold'}
            onChange={(m) => setItemMetal(item.id, m)}
            options={[
              { value: 'gold', label: 'Gold', testId: 'item-metal-gold' },
              { value: 'silver', label: 'Silver', testId: 'item-metal-silver' },
            ]}
          />
        </div>
      )}
      <div className="flex flex-wrap gap-1">
        <button type="button" data-testid="item-toggle-visible" onClick={() => setAttachmentVisible(item.id, !item.visible)} className={small}>
          {item.visible ? 'Hide' : 'Show'}
        </button>
        <button type="button" data-testid="item-delete" onClick={() => deleteAttachment(item.id)} className={`${small} text-danger`}>
          Delete
        </button>
      </div>
    </section>
  );
}

/**
 * Placement of one item: attached to a joint (transform relative to the joint,
 * follows it) or standing free in the scene (world transform).
 */
export function AttachmentInspector({ id }: { id: string }) {
  const attached = useFigureStore((s) => s.attachments.find((a) => a.id === id));
  const free = useFigureStore((s) => s.sceneObjects.find((o) => o.id === id));
  const limbs = useFigureStore((s) => s.limbs);
  const gizmoMode = useWorkspaceStore((s) => s.itemGizmoMode);
  const setGizmoMode = useWorkspaceStore((s) => s.setItemGizmoMode);
  const item = attached ?? free;
  if (!item) return null;
  const asset = ASSET_MAP.get(item.assetId);
  if (attached && asset?.creature) return <TrappingInspector item={attached} asset={asset} />;
  const targets = asset ? compatibleTargets(asset) : attached ? [attached.target] : [];
  if (attached && !targets.some((t) => refKey(t) === refKey(attached.target))) targets.unshift(attached.target);
  const { transform } = item;
  const range = attached ? 0.6 : 3;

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
        {attached ? 'Attached to' : 'Placed'}
        <select
          data-testid="item-target"
          value={attached ? refKey(attached.target) : SCENE}
          onChange={(e) => {
            if (e.target.value === SCENE) {
              detachToScene(id);
              return;
            }
            const t = targets.find((x) => refKey(x) === e.target.value);
            if (t) attachToJoint(id, t);
          }}
          className="h-8 max-w-[11rem] rounded-md border border-line bg-surface px-2 text-xs text-fg"
        >
          {targets.map((t) => (
            <option key={refKey(t)} value={refKey(t)}>
              {jointRefLabel(t, limbs)}
            </option>
          ))}
          <option value={SCENE}>Free in the scene (detached)</option>
        </select>
      </label>
      {asset?.metal && (
        <div className="mb-3">
          <Segmented
            label="Metal"
            value={item.metal ?? 'gold'}
            onChange={(m) => setItemMetal(id, m)}
            options={[
              { value: 'gold', label: 'Gold', testId: 'item-metal-gold' },
              { value: 'silver', label: 'Silver', testId: 'item-metal-silver' },
            ]}
          />
        </div>
      )}
      <div className="mb-3">
        <Segmented
          label="Gizmo"
          value={gizmoMode}
          onChange={setGizmoMode}
          options={[
            { value: 'translate', label: 'Move', testId: 'item-gizmo-move' },
            { value: 'rotate', label: 'Rotate', testId: 'item-gizmo-rotate' },
            { value: 'scale', label: 'Resize', testId: 'item-gizmo-scale' },
          ]}
        />
      </div>
      <div className="space-y-2">
        <AxisSlider
          testId="item-scale"
          label="Size"
          unit="×"
          step={0.01}
          min={0.1}
          max={5}
          value={transform.scale}
          onChange={(v) => Number.isFinite(v) && v > 0 && setAttachmentTransform(id, { scale: v })}
        />
        {POSITION_AXES.map((a) => (
          <AxisSlider
            key={`p${a.i}`}
            testId={`item-position-${a.i}`}
            label={a.label}
            unit="m"
            step={0.005}
            min={-range}
            max={range}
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
        {free && asset?.surface && (
          <button type="button" data-testid="item-stand-on" onClick={() => standOnProp(id)} title="Moves the figure in hand onto its top, facing its front" className={small}>
            Stand the figure on it
          </button>
        )}
        {free && asset?.id === 'ratha' && (
          <button type="button" data-testid="item-yoke-horses" onClick={() => yokeHorses(id)} title="Four white horses in their harness, at the yoke" className={small}>
            Yoke four horses
          </button>
        )}
        {free && asset?.id === 'nauka' && (
          <button type="button" data-testid="item-float" onClick={() => floatOnWater(id)} title="Out onto the set’s water, at its level, with whoever stands in it" className={small}>
            Float it on the water
          </button>
        )}
      </div>
      {attached && isSoft(asset?.source) && <SoftItemControls item={attached} />}
      {attached && attached.assetId === 'mask-vanara' && <MaskControls item={attached} />}
      {attached && (attached.assetId === 'vanara-head' || attached.assetId === 'vanara-fur') && <FurControls item={attached} />}
    </section>
  );
}
