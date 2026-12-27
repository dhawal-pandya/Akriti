import { BufferAttribute, Matrix3, Matrix4, Quaternion, SkinnedMesh, Vector3, type Bone, type Mesh, type Object3D, type ShaderMaterial } from 'three';
import { FUR_GLOSS, FUR_POINTS, FUR_ROOT, FUR_WIDTH, NECK_SHARE_ATTRIBUTE, furOf } from './apeHead';
import { followSkin } from './followSkin';
import { strandMesh } from './strandHair';

/**
 * A head built in place of the body's (Phase 13.5, the vanara's) is made in
 * the head's frame, but its collar sits on the body's neck: held rigidly by
 * the head, the collar would swing off the neck whenever the head tilts or
 * turns. So it is skinned like the body: each vertex shared between the head
 * bone and the bone the head turns from (the neck), half and half at the hide
 * line, and its bind position solved so that, with the head unturned on the
 * neck as it is, it sits exactly where it was built.
 */

const HEAD_FORM_SKIN = 'akritiHeadFormSkin';

/**
 * Skins the head form inside `item` (hung from `head`) to `body`'s skeleton:
 * the rigid mesh is hidden and a skinned copy added. Again when the item has
 * moved on the head since (its offset changed); a no-op otherwise.
 */
export function skinHeadForm(item: Object3D, body: SkinnedMesh, head: Bone, headRest: Quaternion): void {
  const mesh = findHeadForm(item);
  if (!mesh) return;
  const neckBone = head.parent as Bone | null;
  const skeleton = body.skeleton;
  const hi = skeleton.bones.indexOf(head);
  const ni = neckBone ? skeleton.bones.indexOf(neckBone) : -1;
  if (hi < 0 || ni < 0 || !neckBone) return;
  item.updateWorldMatrix(true, true);
  // The head form's place on the head bone (its offset as an item).
  const onHead = new Matrix4().copy(head.matrixWorld).invert().multiply(mesh.matrixWorld);
  const key = onHead.elements.map((v) => v.toFixed(5)).join(',');
  const old = item.getObjectByName(HEAD_FORM_SKIN) as SkinnedMesh | undefined;
  if (old && old.userData.key === key) return;
  if (old) {
    old.removeFromParent();
    old.geometry.dispose();
  }
  // The head unturned on its neck (the shape's own bone lengths and sizes).
  const unturned = new Matrix4().copy(neckBone.matrixWorld).multiply(new Matrix4().compose(head.position, headRest, head.scale));
  const place = unturned.clone().multiply(onHead);
  const bind = body.bindMatrix;
  const toHead = unturned.clone().multiply(skeleton.boneInverses[hi]!).multiply(bind);
  const toNeck = new Matrix4().copy(neckBone.matrixWorld).multiply(skeleton.boneInverses[ni]!).multiply(bind);

  const geometry = mesh.geometry.clone();
  const pos = geometry.getAttribute('position');
  const nor = geometry.getAttribute('normal');
  const share = geometry.getAttribute(NECK_SHARE_ATTRIBUTE);
  const n = pos.count;
  const skinIndex = new Uint16Array(n * 4);
  const skinWeight = new Float32Array(n * 4);
  const blend = new Matrix4();
  const inv = new Matrix4();
  const normalM = new Matrix3();
  const placeN = new Matrix3().getNormalMatrix(place);
  const p = new Vector3();
  const v = new Vector3();
  for (let i = 0; i < n; i++) {
    const w = share ? share.getX(i) : 0;
    skinIndex[i * 4] = hi;
    skinIndex[i * 4 + 1] = ni;
    skinWeight[i * 4] = 1 - w;
    skinWeight[i * 4 + 1] = w;
    // Where it should be (world, the head unturned), back through the blended bind.
    for (let k = 0; k < 16; k++) blend.elements[k] = toHead.elements[k]! * (1 - w) + toNeck.elements[k]! * w;
    inv.copy(blend).invert();
    p.fromBufferAttribute(pos, i).applyMatrix4(place).applyMatrix4(inv);
    pos.setXYZ(i, p.x, p.y, p.z);
    normalM.getNormalMatrix(inv);
    v.fromBufferAttribute(nor, i).applyMatrix3(placeN).applyMatrix3(normalM).normalize();
    nor.setXYZ(i, v.x, v.y, v.z);
  }
  geometry.setAttribute('skinIndex', new BufferAttribute(skinIndex, 4));
  geometry.setAttribute('skinWeight', new BufferAttribute(skinWeight, 4));
  const skinned = new SkinnedMesh(geometry, mesh.material);
  skinned.name = HEAD_FORM_SKIN;
  skinned.userData = { ...mesh.userData, key };
  skinned.castShadow = mesh.castShadow;
  skinned.receiveShadow = mesh.receiveShadow;
  skinned.frustumCulled = false;
  skinned.bind(skeleton, bind);
  item.add(skinned);
  mesh.visible = false;
}

/** The rigid head form inside an item (built by `buildApeHead`), if any. */
function findHeadForm(item: Object3D): Mesh | undefined {
  let found: Mesh | undefined;
  item.traverse((o) => {
    const m = o as Mesh;
    if (!found && m.isMesh && !(m as SkinnedMesh).isSkinnedMesh && m.userData.akritiHeadForm) found = m;
  });
  return found;
}

/** The skinned head form inside an item, if it has been skinned (its material is the one to set). */
export function headFormMeshes(item: Object3D): Mesh[] {
  const out: Mesh[] = [];
  item.traverse((o) => {
    if ((o as Mesh).isMesh && o.userData.akritiHeadForm) out.push(o as Mesh);
  });
  return out;
}

const OWN_FUR = 'akritiOwnFur';

/**
 * The head form's fur, this figure's own copy (the built item is shared by
 * every figure wearing it): its strands follow the skin round their roots,
 * so the fur on the jaw and the collar goes with the neck as the skin does.
 * In the colour the item's fur was given. Once per item instance.
 */
export function furOnSkin(item: Object3D): void {
  if (item.getObjectByName(OWN_FUR)) return;
  let shared: Mesh | undefined;
  item.traverse((o) => {
    if (!shared && (o as Mesh).isMesh && o.userData.akritiFur) shared = o as Mesh;
  });
  const fur = shared ? furOf(shared) : undefined;
  if (!shared || !fur) return;
  const colour = `#${(shared.material as ShaderMaterial).uniforms.uColor!.value.getHexString()}`;
  const own = strandMesh(fur.count, FUR_POINTS, FUR_WIDTH, fur.widths, colour, FUR_GLOSS, FUR_ROOT);
  own.update(fur.points);
  own.mesh.name = OWN_FUR;
  followSkin(own.mesh, fur.points, fur.count, FUR_POINTS, own.update);
  shared.parent!.add(own.mesh);
  shared.visible = false;
}
