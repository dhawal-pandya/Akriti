import { Color, Matrix4, Object3D, Quaternion, Vector3, type Material, type Mesh, type MeshStandardMaterial, type ShaderMaterial, type SkinnedMesh } from 'three';
import { ASSET_MAP } from '../../data/assets/catalogue';
import type { Attachment, JointRef, LimbInstance } from '../../types/figure';
import { assetReady, instantiateAsset, setItemMetal } from '../attachments/proceduralAssets';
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
const CROWNS = new Set(['crown-mukut', 'karanda-mukuta', 'kirita-mukuta', 'headband']);
import { buildArmTemplate, buildHeadTemplate, LimbRig, type ArmTemplate, type JointHandle } from '../rigging/limbRig';
import type { FaceExpressionId } from '../rigging/faceExpressions';
import type { RigBinding } from '../rigging/rigBinding';

/**
 * Scene-side state of one figure's modular parts: additional arms and heads,
 * and attachment anchors. Plain three.js objects, rebuilt from store data by
 * `syncLimbs` / `syncAttachments` — never the source of truth.
 */
export class FigureParts {
  readonly binding: RigBinding;
  readonly templates: Record<'L' | 'R', ArmTemplate | null>;
  /** The head template (with the eyes and brows), for additional heads. */
  readonly headTemplate: ArmTemplate | null;
  readonly rigs = new Map<string, LimbRig>();
  readonly items = new Map<string, { anchor: Object3D; object: Object3D; assetId: string; missing: boolean; soft?: SoftInstance; stale?: boolean }>();
  /** How soft items are drawn ('solid': the static shapes, no drape). */
  hairQuality: HairQuality = 'medium';
  private readonly baseAnchors = new Map<string, Quaternion>();

  /** Body these parts' items are built for (fitted assets are shaped to it): the body id, or `<id>~<shape>`. */
  bodyModelId: string | undefined;
  /** The shape size of an item's joint (held items divide by it to keep their real size). */
  itemSize: (target: JointRef) => number = () => 1;

  /** `headPieces`: the figure's other meshes a head carries (the eyes, the brows). */
  constructor(binding: RigBinding, body: SkinnedMesh | null, bodyModelId?: string, headPieces: readonly SkinnedMesh[] = []) {
    this.binding = binding;
    this.bodyModelId = bodyModelId;
    this.templates = {
      L: body ? buildArmTemplate(binding, body, 'L') : null,
      R: body ? buildArmTemplate(binding, body, 'R') : null,
    };
    this.headTemplate = body ? buildHeadTemplate(binding, body, headPieces) : null;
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

  /** Creates, updates and removes limb rigs to match the store. Returns true if the set of rigs changed. */
  syncLimbs(limbs: readonly LimbInstance[], material: Material): boolean {
    let changed = false;
    const byId = new Map(limbs.map((l) => [l.id, l]));
    for (const [id, rig] of this.rigs) {
      const limb = byId.get(id);
      if (!limb || rig.side !== limb.side || rig.template.kind !== limb.template) {
        rig.dispose();
        this.rigs.delete(id);
        changed = true;
      }
    }
    for (const limb of limbs) {
      let rig = this.rigs.get(limb.id);
      if (!rig) {
        const template = limb.template === 'head' ? this.headTemplate : this.templates[limb.side];
        if (!template) continue;
        rig = new LimbRig(template, material, limb.id, limb.side);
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

  /** Every additional head takes the figure's expression. */
  setFace(expression: FaceExpressionId | null, amount: number): void {
    for (const rig of this.rigs.values()) if (rig.template.kind === 'head') rig.setFace(expression, amount);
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
    // Which heads wear a crown (the body's: ''; an extra head's: its id): the hair grows below it.
    const crowned = new Set(attachments.filter((a) => a.visible && a.target.jointId === 'head' && CROWNS.has(a.assetId)).map((a) => a.target.limbId ?? ''));
    for (const a of attachments) {
      let item = this.items.get(a.id);
      const def = ASSET_MAP.get(a.assetId);
      const source = def?.source;
      const soft = this.hairQuality !== 'solid' && drapeAvailable() ? SOFT_DEFS[softKey(source)] : undefined;
      const limb = a.target.limbId ? limbs.find((l) => l.id === a.target.limbId) : undefined;
      const ctx: SoftContext = {
        bodyKey: this.bodyModelId ?? '',
        hair: a.hair,
        underCrown: crowned.has(a.target.limbId ?? '') && a.target.jointId === 'head',
        quality: this.hairQuality,
        side: limb ? limb.side : a.target.jointId.endsWith('.R') ? 'R' : 'L',
      };
      // A soft item is built for its settings; a change of settings builds it again.
      const buildKey = JSON.stringify([a.assetId, soft ? ctx : null, a.hair?.colour ?? null, a.metal ?? null]);
      // An item built off the main thread (the ape head, the mask) is made when its build arrives; until then
      // the one it replaces is kept (none: nothing drawn yet).
      const ready = !!soft || assetReady(source, this.bodyModelId);
      if (item && (item.object.userData.buildKey !== buildKey || item.stale) && ready) {
        this.drop(item);
        item = undefined;
      }
      if (!item && !ready) continue;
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
          setItemMetal(object, a.metal);
          // Solid hair takes its colour too.
          const style = HAIR_STYLES[a.assetId];
          if (a.hair?.colour || style) {
            const colour = hairSettings(a.assetId, a.hair).colour;
            object.traverse((o) => {
              const mesh = o as Mesh;
              const was = mesh.material as MeshStandardMaterial;
              // A painted mesh (the mask) keeps its paint over the new colour.
              if (mesh.isMesh && was.name === 'hair') mesh.material = hairMaterial(colour, !!was.vertexColors);
            });
          }
          // Strand hair drawn solid (a beard): its own copy of the shader in its colour.
          if (a.hair?.colour)
            object.traverse((o) => {
              const mesh = o as Mesh;
              const shader = mesh.material as ShaderMaterial;
              if (!mesh.isMesh || shader.name !== 'strand-hair') return;
              const own = shader.clone();
              own.uniforms.uColor!.value = new Color(a.hair!.colour);
              mesh.material = own;
              mesh.userData.ownMaterial = true;
            });
        }
        object.userData.buildKey = buildKey;
        const anchor = new Object3D();
        anchor.name = `attachment-anchor:${a.id}`;
        object.name = `attachment:${a.id}`;
        object.userData.attachmentId = a.id;
        // What it is, for exports (a rigged GLB names an item's parts after it).
        object.userData.assetId = a.assetId;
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
      // Held objects keep their real size on a lengthened/shortened arm; a head's crown grows with the head.
      item.anchor.scale.setScalar(limb && limb.template === 'arm' ? 1 / limb.attach.scale : 1);
      const { position, rotation, scale } = a.transform;
      item.object.position.set(...position);
      item.object.rotation.set(rotation[0] * DEG, rotation[1] * DEG, rotation[2] * DEG, 'XYZ');
      item.object.scale.setScalar(scale / this.itemSize(a.target));
      // Built for the left side: a sided piece on the right is its mirror image.
      if (def?.sided && a.target.jointId.endsWith('.R')) item.object.scale.x *= -1;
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

  /**
   * Drops every built item, so the next sync builds them again. With `keep`
   * (new fits for the same body arrived), each is kept until its new build is
   * ready, so an item built off the main thread does not vanish meanwhile.
   */
  rebuildItems(keep = false): void {
    if (keep) {
      for (const item of this.items.values()) item.stale = true;
      return;
    }
    for (const item of this.items.values()) this.drop(item);
    this.items.clear();
  }

  /** Whether an item of this asset is built. */
  wears(assetId: string): boolean {
    for (const item of this.items.values()) if (item.assetId === assetId) return true;
    return false;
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
    else
      item.anchor.traverse((o) => {
        if (o.userData.ownMaterial) ((o as Mesh).material as Material).dispose();
        if (o.userData.ownGeometry) (o as Mesh).geometry.dispose();
      });
  }

  dispose(): void {
    for (const rig of this.rigs.values()) rig.dispose();
    this.rigs.clear();
    for (const item of this.items.values()) this.drop(item);
    this.items.clear();
    for (const t of [this.templates.L, this.templates.R, this.headTemplate]) {
      t?.geometry.dispose();
      for (const p of t?.pieces ?? []) p.geometry.dispose();
    }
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
