import { Matrix4, Object3D, Quaternion, Vector3, type Material, type Mesh, type SkinnedMesh } from 'three';
import { ASSET_MAP } from '../../data/assets/catalogue';
import type { Attachment, JointRef, LimbInstance } from '../../types/figure';
import { instantiateAsset } from '../attachments/proceduralAssets';
import { hairMaterial } from '../attachments/assetKit';
import { HAIR_STYLES, hairSettings } from '../../data/assets/hairStyles';
import { drapeAvailable } from '../drape/drapeClient';
import type { HairQuality } from '../drape/hairGuides';
import { SOFT_DEFS, softKey, type SoftContext, type SoftPlan, type SoftRender } from '../drape/softParts';

/** A soft item's per-instance build (Phase 5.8): what to drape and how to redraw it. */
export interface SoftInstance {
  key: string;
  plan: SoftPlan;
  render: SoftRender;
}

/** Headwear that sits on the hair (the hair grows below it). */
const CROWNS = new Set(['crown-mukut', 'karanda-mukuta', 'headband']);
import { buildArmTemplate, LimbRig, type ArmTemplate, type JointHandle } from '../rigging/limbRig';
import type { RigBinding } from '../rigging/rigBinding';

/**
 * Scene-side state of one figure's modular parts: additional-arm rigs and
 * attachment anchors. Plain three.js objects, rebuilt from store data by
 * `syncLimbs` / `syncAttachments` — never the source of truth.
 */
export class FigureParts {
  readonly binding: RigBinding;
  readonly templates: Record<'L' | 'R', ArmTemplate | null>;
  readonly rigs = new Map<string, LimbRig>();
  readonly items = new Map<string, { anchor: Object3D; object: Object3D; assetId: string; missing: boolean; soft?: SoftInstance }>();
  /** How soft items are drawn ('solid': the static shapes, no drape). */
  hairQuality: HairQuality = 'medium';
  private readonly baseAnchors = new Map<string, Quaternion>();

  /** Body these parts' items are built for (fitted assets are shaped to it): the body id, or `<id>~<shape>`. */
  bodyModelId: string | undefined;
  /** The shape size of an item's joint (held items divide by it to keep their real size). */
  itemSize: (target: JointRef) => number = () => 1;

  constructor(binding: RigBinding, body: SkinnedMesh | null, bodyModelId?: string) {
    this.binding = binding;
    this.bodyModelId = bodyModelId;
    this.templates = {
      L: body ? buildArmTemplate(binding, body, 'L') : null,
      R: body ? buildArmTemplate(binding, body, 'R') : null,
    };
    const p = new Vector3();
    const s = new Vector3();
    for (const [id, m] of binding.restInRoot) {
      const q = new Quaternion();
      m.decompose(p, q, s);
      this.baseAnchors.set(id, q);
    }
  }

  /** Bone + frame data for a base or extra-arm joint. */
  resolve(ref: JointRef): JointHandle | null {
    if (ref.limbId) return this.rigs.get(ref.limbId)?.handle(ref.jointId) ?? null;
    const bone = this.binding.bones.get(ref.jointId);
    const P = this.binding.parentRestInRoot.get(ref.jointId);
    const anchor = this.baseAnchors.get(ref.jointId);
    return bone && P && anchor ? { bone, P, anchor } : null;
  }

  /** Creates, updates and removes arm rigs to match the store. Returns true if the set of rigs changed. */
  syncLimbs(limbs: readonly LimbInstance[], material: Material): boolean {
    let changed = false;
    const byId = new Map(limbs.map((l) => [l.id, l]));
    for (const [id, rig] of this.rigs) {
      const limb = byId.get(id);
      if (!limb || rig.template.side !== limb.side) {
        rig.dispose();
        this.rigs.delete(id);
        changed = true;
      }
    }
    for (const limb of limbs) {
      let rig = this.rigs.get(limb.id);
      if (!rig) {
        const template = this.templates[limb.side];
        if (!template) continue;
        rig = new LimbRig(template, material, limb.id);
        this.rigs.set(limb.id, rig);
        changed = true;
      }
      const parent = this.binding.bones.get(limb.attach.parentJoint);
      const parentRest = this.binding.restInRoot.get(limb.attach.parentJoint);
      if (!parent || !parentRest) continue;
      rig.mount(parent, parentRest);
      rig.setAttach(limb.attach);
      rig.applyPose(limb.pose);
      rig.setVisible(limb.visible);
      rig.setMaterial(material);
      rig.markBoundsDirty();
    }
    return changed;
  }

  markBoundsDirty(): void {
    for (const rig of this.rigs.values()) rig.markBoundsDirty();
  }

  /** Anchors each attachment to its joint (frame = figure axes carried by the joint) and applies its transform. */
  syncAttachments(attachments: readonly Attachment[], limbs: readonly LimbInstance[]): void {
    const live = new Set(attachments.map((a) => a.id));
    for (const [id, item] of this.items) {
      if (!live.has(id)) {
        this.drop(item);
        this.items.delete(id);
      }
    }
    const crowned = attachments.some((a) => a.visible && !a.target.limbId && a.target.jointId === 'head' && CROWNS.has(a.assetId));
    for (const a of attachments) {
      let item = this.items.get(a.id);
      const source = ASSET_MAP.get(a.assetId)?.source;
      const soft = this.hairQuality !== 'solid' && drapeAvailable() ? SOFT_DEFS[softKey(source)] : undefined;
      const limb = a.target.limbId ? limbs.find((l) => l.id === a.target.limbId) : undefined;
      const ctx: SoftContext = {
        bodyKey: this.bodyModelId ?? '',
        hair: a.hair,
        underCrown: crowned && a.target.jointId === 'head',
        quality: this.hairQuality,
        side: limb ? limb.side : a.target.jointId.endsWith('.R') ? 'R' : 'L',
      };
      // A soft item is built for its settings; a change of settings builds it again.
      const buildKey = JSON.stringify([a.assetId, soft ? ctx : null, a.hair?.colour ?? null]);
      if (item && item.object.userData.buildKey !== buildKey) {
        this.drop(item);
        item = undefined;
      }
      if (!item) {
        let object: Object3D;
        let missing = false;
        let instance: SoftInstance | undefined;
        if (soft) {
          const plan = soft.plan(ctx);
          const render = soft.render(ctx, plan);
          object = render.object;
          instance = { key: softKey(source), plan, render };
        } else {
          ({ object, missing } = instantiateAsset(source, this.bodyModelId));
          // Solid hair takes its colour too.
          const style = HAIR_STYLES[a.assetId];
          if (a.hair?.colour || style) {
            const m = hairMaterial(hairSettings(a.assetId, a.hair).colour);
            object.traverse((o) => {
              const mesh = o as Mesh;
              if (mesh.isMesh && (mesh.material as Material).name === 'hair') mesh.material = m;
            });
          }
        }
        object.userData.buildKey = buildKey;
        const anchor = new Object3D();
        anchor.name = `attachment-anchor:${a.id}`;
        object.name = `attachment:${a.id}`;
        object.userData.attachmentId = a.id;
        anchor.add(object);
        item = { anchor, object, assetId: a.assetId, missing, soft: instance };
        this.items.set(a.id, item);
      }
      const handle = this.resolve(a.target);
      if (!handle) {
        item.anchor.removeFromParent();
        continue;
      }
      if (item.anchor.parent !== handle.bone) handle.bone.add(item.anchor);
      item.anchor.quaternion.copy(handle.anchor).invert();
      // Held objects keep their real size on a lengthened/shortened arm.
      item.anchor.scale.setScalar(limb ? 1 / limb.attach.scale : 1);
      const { position, rotation, scale } = a.transform;
      item.object.position.set(...position);
      item.object.rotation.set(rotation[0] * DEG, rotation[1] * DEG, rotation[2] * DEG, 'XYZ');
      item.object.scale.setScalar(scale / this.itemSize(a.target));
      item.object.visible = a.visible;
    }
  }

  /** Switches the body key items are built for; rebuilds them when it changes. Returns whether it changed. */
  setBodyKey(bodyKey: string): boolean {
    if (bodyKey === this.bodyModelId) return false;
    this.bodyModelId = bodyKey;
    this.rebuildItems();
    return true;
  }

  /** Drops every built item, so the next sync builds them again (new fits for the body arrived). */
  rebuildItems(): void {
    for (const item of this.items.values()) this.drop(item);
    this.items.clear();
  }

  /** Sets how soft items are drawn; they are built again on the next sync. */
  setHairQuality(quality: HairQuality): boolean {
    if (quality === this.hairQuality) return false;
    this.hairQuality = quality;
    return true;
  }

  /** Soft items attached and shown, for the drape. */
  softItems(): { id: string; object: Object3D; soft: SoftInstance }[] {
    const out: { id: string; object: Object3D; soft: SoftInstance }[] = [];
    for (const [id, item] of this.items) if (item.soft && item.anchor.parent && item.object.visible) out.push({ id, object: item.object, soft: item.soft });
    return out;
  }

  /** Removes an item; a soft item's own geometry is freed (catalogue items share theirs). */
  private drop(item: { anchor: Object3D; soft?: SoftInstance }): void {
    item.anchor.removeFromParent();
    if (item.soft) item.soft.render.dispose();
  }

  dispose(): void {
    for (const rig of this.rigs.values()) rig.dispose();
    this.rigs.clear();
    for (const item of this.items.values()) this.drop(item);
    this.items.clear();
    this.templates.L?.geometry.dispose();
    this.templates.R?.geometry.dispose();
  }
}

const DEG = Math.PI / 180;

/** The body mesh that carries the arms: the largest skinned mesh skinned to the left upper arm. */
export function findBodyMesh(meshes: readonly SkinnedMesh[], binding: RigBinding): SkinnedMesh | null {
  const upper = binding.bones.get('upperArm.L');
  const candidates = meshes.filter((m) => m.isSkinnedMesh && upper && m.skeleton.bones.includes(upper));
  candidates.sort((a, b) => b.geometry.getAttribute('position').count - a.geometry.getAttribute('position').count);
  return candidates[0] ?? null;
}

/** World matrix of an attachment's anchor (for the gizmo). */
export function anchorWorld(parts: FigureParts, id: string, target = new Matrix4()): Matrix4 | null {
  const item = parts.items.get(id);
  if (!item?.anchor.parent) return null;
  item.anchor.updateWorldMatrix(true, false);
  return target.copy(item.anchor.matrixWorld);
}
