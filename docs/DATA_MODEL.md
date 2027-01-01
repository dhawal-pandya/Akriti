# Akriti — Data Model

Only what exists is documented here. The Zod schemas in
`src/persistence/schemas.ts` are the authority; this page explains them.

## Canonical joint

Defined in `src/engine/rigging/canonicalRig.ts` (ADR 0002).

```ts
interface CanonicalJointDef {
  id: string;            // 'upperArm.L', 'index2.R', 'spine3', …
  label: string;         // user-facing joint name: 'Left shoulder'
  parent: string | null; // canonical hierarchy
  side: 'L' | 'R' | 'C';
  group: 'root' | 'torso' | 'head' | 'arm' | 'hand' | 'leg' | 'foot';
  required: boolean;     // models lacking a required joint are unsupported
}
```

53 joints: root, pelvis, spine1–3, neck, head; per side: clavicle, upperArm,
forearm, hand, 15 finger joints (thumb/index/middle/ring/pinky × 3), thigh,
shin, foot, toes.

**ID conventions:** `<segment>[N][.L|.R]`. `L`/`R` are the *figure's* left and right.
IDs name the bone segment; labels name the joint the user perceives.

## Pose

```ts
type Pose = Partial<Record<CanonicalJointId, { x: number; y: number; z: number }>>;
```

- Degrees, **offset from the rig's rest pose**, sparse (a joint at rest has no key; `{}` is the rest pose).
- **Anatomical and side-symmetric** ([ADR 0005](decisions/0005-joint-frames.md)):
  each axis has a per-joint meaning and positive direction, identical on L and R.

| Joint | x | y | z |
|---|---|---|---|
| pelvis | Tilt forward / back | Turn left / right | Lean left / right |
| spine1–3, neck, head | Bend forward / back | Turn left / right | Tilt left / right |
| clavicle | Twist | Forward / back | Shrug up / down |
| upperArm (shoulder) | Twist | Swing forward / back | Raise / lower |
| forearm (elbow) | Twist | Bend / straighten | Side bend |
| hand (wrist) | Twist | Tilt towards thumb / little finger | Flex / extend |
| thigh (hip) | Swing forward / back | Twist | Out / in |
| shin (knee) | Bend / straighten | Twist | Side bend |
| foot (ankle) | Point / flex | Turn out / in | Roll |
| fingers | Twist | Spread | Curl / extend |

Limits per axis live in `src/engine/rigging/jointFrames.ts`.

### Pose data (joints + hips)

```ts
interface PoseData { joints: Pose; hips: [x, y, z] }  // hips: pelvis offset from rest, metres, figure space
```
The hips offset lets a pose kneel, sit or crouch without touching the
figure's placement ([ADR 0007](decisions/0007-undo-history-and-hips.md)).
Presets, pose files, mirroring and undo all work on `PoseData`.

**Pose presets** (`src/data/presets/poses.ts`) are bundled data: `pose`
(authored on the default body) plus optional `bodies: { [bodyModelId]: Pose }`
joint overrides, merged by `presetPoseData(preset, bodyModelId)` when applied.
Bodies differ in proportions, so contact poses (palms together, hands on
thighs) need per-body values. Grounded presets also store a fallback hips
height per body (`FALLBACK_HIPS_Y`). Applying a preset copies plain
`PoseData` into the figure; saved projects never reference presets.

**Mirror:** side joints swap L↔R with values unchanged (they are
side-symmetric). Centre joints keep X and negate Y and Z. Hips X is negated.

## Figure transform

```ts
interface FigureTransform { position: [x, y, z]; rotation: [x, y, z]; scale?: number } // metres, degrees (XYZ), size
```
Whole-figure placement, stored separately from the pose and never mixed with
joint rotations. `scale` (Phase 6, 0.25–4) is a uniform size of the whole
figure, applied above the rig, so joint data, contacts and the floor contact
are unaffected. It is absent when 1. When figures are selected together, a move
or turn of the edited figure carries the others rigidly; a size change applies
to each figure in place.

## Additional arms and heads (`figure.limbs`)

```ts
interface LimbInstance {
  id: string; template: 'arm' | 'head'; side: 'L' | 'R';
  attach: { parentJoint: 'spine3' | 'spine2' | 'spine1';
            offset: [out, up, forward];        // metres, from the natural shoulder (a head: from the base of the neck)
            rotation: [twist, swing, raise];   // degrees, upper-arm axes (ADR 0005 table); a head: [nod, turn out, tilt out]
            scale: number };                   // arm length/proportion, 0.25–3; a head's size
  visible: boolean;
  pose: Pose;   // an arm: only this side's arm-chain ids, upperArm.L … pinky3.L; a head: `neck` and `head`
}
```

**Heads** (Roadmap 2, Phase 11, [ADR 0019](decisions/0019-extra-heads-fits-and-facial-hair.md)):
an extra head is the body's own head and neck, cut from the mesh, on a neck
of its own grown from the shoulders. It takes the figure's face expression
and colours. Items on it are attachments with its `limbId` and the joint
`head` or `neck`; *Dress like the first* copies the base head's and neck's
items to every extra head. Limits: 24 extra arms, 12 extra heads.

Attach values are side-symmetric, like pose values. Mirroring flips `side`
and re-keys `pose` L↔R; nothing else changes. Pose values on an extra arm mean
the same as on a natural arm, measured in the arm's mounted frame
([ADR 0004](decisions/0004-multi-arm-architecture.md)).

Display names are derived, not stored: "Left arm 2", "Left arm 3"… in list
order per side (the natural arm is 1).

## Attachments (`figure.attachments`)

```ts
interface Attachment {
  id: string; assetId: string;                     // catalogue id, e.g. 'trishul'
  target: { jointId: string; limbId?: string };    // a base joint, or a joint of an extra arm
  transform: { position: Vec3 /* m */; rotation: Vec3 /* °, XYZ */; scale: number };
  visible: boolean;
  hair?: HairParams;                               // hair and facial hair items only (Phase 5.8, 11)
  metal?: 'gold' | 'silver';                       // jewellery only (Phase 11); missing = gold
}

interface HairParams {                             // every field optional: missing = the style's default
  length?: number;    // 0.2–2.5 × the style's length
  volume?: number;    // 0–1
  curl?: number;      // 0–1 (a tail: how far its tip turns over)
  wave?: number;      // 0–1 (a tail: its lash, Phase 13.9)
  swing?: number;     // −1–1, tails only (Phase 13.9): swept to the figure's right (−) or left (+)
  parting?: 'centre' | 'left' | 'right' | 'none';
  colour?: string;    // #rrggbb
  flyaways?: number;  // 0–1
  tie?: number;       // 0–1, tie height of tied styles
}
```

Hair settings change how the hair is grown and draped
([ADR 0013](decisions/0013-hair-and-flowing-items.md)); the drape itself is
never saved, because it is recomputed from the composition.

The transform is in the joint's attachment frame: figure axes carried by the
joint, origin at the joint, turned by the mount on extra arms
([ADR 0008](decisions/0008-attachments-and-asset-catalogue.md)).

On read, every reference must resolve:

- ids are unique;
- `limbId` names an extra limb in the same figure;
- `jointId` belongs to that arm's side (an arm), or is `head` or `neck` (a head).

Unknown `assetId`s are kept and drawn as placeholders.

## Scene objects (`scene.objects`, Phase 5)

Items detached from the body stand free in the scene:

```ts
interface SceneObject {
  id: string; assetId: string;
  transform: { position: Vec3 /* m, world */; rotation: Vec3 /* °, XYZ */; scale: number };
  visible: boolean;
}
```

Detaching keeps the item exactly where it was (its world placement is read
from the renderer). Scenery (Phase 13.9: bushes) has no mounts and is only
ever a scene object: the library stands it on the ground 1.5 m in front of
the figure, turned to face it. Attaching it again places it at the joint's default.
Ids are unique across attachments *and* scene objects, so an item keeps its id
(and its selection) when it moves between the two.

## Asset catalogue entry (bundled data)

`src/data/assets/catalogue.ts`:

```ts
interface AssetDef {
  id: string; name: string;
  category: 'hair' | 'facial-hair' | 'markings' | 'headwear' | 'jewellery' | 'ornament' | 'weapon' | 'handheld' | 'scenery' | 'prop';
  source: 'procedural:<builder>';
  mounts: ('head' | 'chest' | 'hand')[];          // chest = spine3; [] for scenery and props, which stand on their own
  defaults: { [mount]: transform (left side) };
  hold?: 'grip' | 'open' | 'point' | 'none';       // how a hand holds it (default grip; point: on a raised index finger)
  handPoint?: 'grip' | 'palm' | 'tip';             // what the hand default is measured from
  points?: { [name]: { at: Vec3; radius?: number } };  // named points (Phase 6.5): tip, face, nock;
                                                   // every striking weapon has `strike`
  tags?: string[];                                  // search words: Sanskrit names, deities
  slot?: string;                                    // one item per head in this slot (Phase 11): 'forehead', 'fangs', 'chest-paint'
  surface?: {                                       // a prop's top (Phase 15.7): where a figure stands on it
    height: number; at: [x, z];                     //   metres, in the prop's frame
    lie?: { feet: [x, z]; depth: number };          //   the bed of arrows: lying along it, the feet here
  };
  licence: string; description: string;
}
```

Hair, facial hair and marks are chosen in Body (Hair, Face, Skin), not
Items. One head of hair and one beard or moustache per head; items sharing a
`slot` replace each other on the same head (a forehead mark, the chest paint).

**Hand placement is per body.** `HAND_POINTS[body]` holds three points in the
left hand's frame:

- `grip`: the axis of a 14 mm shaft in that body's Grip shape;
- `palm`: the palm's centre;
- `tip`: the index fingertip.

A hand default is an offset from one of them. `defaultTransform(asset, joint,
body)` adds the point and mirrors the result for the right hand. Saved
projects store the resulting transform, not the offset.

**Fitted items** (garlands, hair, crowns, bands) are built per body from
generated data:

| Data | What | Generated by |
|------|------|--------------|
| `garlandFits.data.ts` | closed paths of each garland draped on the body (spine3 frame) | `fits.generate.test.ts` |
| `skullFits.data.ts` | skin distance from a head centre on a 5° grid of directions (head frame) | `fits.generate.test.ts` |
| `ringFits.data.ts` | rings round the upper arm, wrist, ankle, waist and neck (a centre, an axis and the skin distance every 5° round it), and the ear lobes (Phase 11, jewellery; each joint's frame) | `fits.generate.test.ts` |
| `faceFits.data.ts` | the lower face (Phase 11): skin distance from a centre at mouth height on a 3° elevation/azimuth grid, and the mid-profile's landmarks (glabella, nasion, nose base, lips, chin) as elevations (head frame) | `fits.generate.test.ts` |
| `torsoFits.data.ts` | the torso (Phase 11): skin distance from a vertical axis through the chest, every 5° round it, in rows 12 mm apart from the waist to the neck (spine3 frame) | `fits.generate.test.ts` |
| `hairFalls.data.ts` | long-hair strands draped from the scalp over the back (head frame) | `fits.generate.test.ts` |

They are measured on each body as the app shows it by default: the shape
engine on with no slider moved, so the feminine body is measured soft (Phase
13.7). The test lab (`src/test/rigLab.ts`) loads the bodies the same way.

**Measured fits** (Phase 5.3, `measuredFits.ts`) are the same data measured
in the browser for a body without stored fits. They are keyed by body key
(a stock body's id, or `<bodyModelId>~<shape>` for a reshaped body). Lookups
try the measured fits, then the stored fits for the key, then those of its
base body. They are runtime only: a project stores the body, never its fits.

**Contacts** (Phase 5.3, `types/contact.ts`): presets and mudras may declare
what must touch: `palms`, `palm-on`, `sole-on`, `tips`, `foot-flat`,
`knee-down`, `forearm-down` (Phase 11: lying propped on the arms). They are
data on the preset, not on the project; the project
stores the solved joint angles, so it reopens identically. Pose files (v3)
carry the contacts measured on their source body.

Fit data hangs from a bone (spine3 for garlands, the head, the hand) and is
stored in that bone's units: measurements are divided by the bone's shape
size, so a resized head keeps its stored skull fit valid.

**Workspace preferences** in LocalStorage: `akriti.theme` and
`akriti.gizmoPlacement` (`corner` | `body`: where the joint rotation handle
is drawn).

## Body model catalogue entry

```ts
interface BodyModelDef {
  id: string;               // stable — will be stored in projects
  name: string;
  path: string;             // relative to BASE_URL, e.g. 'models/ubc-male.glb'
  rigMappingId: string;     // e.g. 'ue-mannequin'
  heightM: number;
  licence: { name; url; attributionRequired; author; source };
  materialRoles: Record<string, 'skin' | 'eyes' | 'brows'>;
}
```

## Rig report (runtime, plain data)

Produced by `bindRig()`; stored in `figureStore.rigReport` for the inspector:
`{ mappingId, totalBones, mapped[], missingRequired[], missingOptional[], unmappedSourceBones[], supported }`.

## Camera state

```ts
interface CameraState { position: [x, y, z]; target: [x, y, z]; projection?: 'orthographic'; zoom?: number }
```
Written to `workspaceStore.camera` when camera motion settles; saved with the
project and restored exactly on open. An orthographic view (Phase 6) stores
`projection: 'orthographic'` and its `zoom` (pixels per metre); its camera
stands at least 9 m from the target so nothing is cut by the near plane.
Switching projection keeps the visible extent at the orbit target.

## Project document (`akriti.project`, version 9)

```jsonc
{
  "format": "akriti.project", "version": 9,
  "id": "uuid", "name": "Raised arm study",
  "createdAt": "2026-12-21T10:00:00.000Z", "updatedAt": "…",
  "figures": [{                          // 1–24 figures (the studio adds up to 5), in display order
    "id": "uuid", "name": "Figure 1", "bodyModelId": "ubc-male",
    "skin": { "mode": "natural", "tone": 0.35 },   // or { "mode": "custom", "rgb": "#2f4fa8" }, or null
    "shape": { "type": "heavy", "values": { "weight": 1, "belly": 0.85, "height": 1.05 } },  // or null: the stock body
    "face": { "expression": "serene", "amount": 0.6 },   // or null: the face at rest (Roadmap 2, Phase 9)
    "colours": { "eyes": null, "face": null, "lips": "#c4707c", "lids": "#b8707e", "hands": "#c47080", "feet": "#c47080" },  // or null: all as modelled (Phase 9.5; face: 13.5)
    "garments": [{ "id": "uuid-g", "garmentId": "dhoti-kaccha", "colours": null, "weave": null }],  // Roadmap 2, Phase 10; colours { "base": "#d4a017", "border": null } or null; weave (Phase 13.8) a weave's id or null; at most 12; missing means none
    "transform": { "position": [0,0,0], "rotation": [0,30,0], "scale": 1.3 },
    "pose": { "joints": { "upperArm.L": { "x": 0, "y": 6, "z": 35 } }, "hips": [0,0,0] },
    "limbs": [{ "id": "uuid-a", "template": "arm", "side": "L", "visible": true,
                "attach": { "parentJoint": "spine3", "offset": [-0.012,0.012,-0.035], "rotation": [0,-6,28], "scale": 1 },
                "pose": { "forearm.L": { "x": 0, "y": 90, "z": 0 } } }],
    "attachments": [{ "id": "uuid-b", "assetId": "trishul", "visible": true,
                      "target": { "jointId": "hand.L", "limbId": "uuid-a" },
                      "transform": { "position": [0.104,-0.0375,0.007], "rotation": [90,0,0], "scale": 1 } },
                    { "id": "uuid-d", "assetId": "hair-long", "visible": true, "target": { "jointId": "head" },
                      "transform": { "position": [0,0,0], "rotation": [0,0,0], "scale": 1 },
                      "hair": { "length": 1.4, "curl": 0.3, "colour": "#3b2417" } }]
  }],
  "scene": { "showGrid": true, "materialMode": "clay",
             "objects": [{ "id": "uuid-c", "assetId": "shield", "visible": true,
                           "transform": { "position": [0.4,1.0,0.3], "rotation": [0,0,0], "scale": 1 } }],
             "wind": { "direction": 90, "strength": 0.5 },
             "lighting": { "preset": "studio", "intensity": 1 },
             "background": null,              // or "#23324a"; null = the theme's own
             "floor": "shadow",               // "shadow" | "solid" | "none"
             "finish": "natural",             // "natural" | "bronze" | "stone" (Roadmap 2, Phase 9; default natural)
             "links": [{ "id": "uuid-e", "from": "<figure id>", "to": "<figure id>",   // Phase 6.5, max 32
                         "reach": { "kind": "item", "side": "R", "point": "strike" },
                         "goal": { "kind": "item", "side": "L", "point": "face" } }],
             "set": { "id": "pampa", "seed": 59, "hour": "morning", "sunFrom": 60,   // Roadmap 2, Phase 15; null = the studio
                      "ground": "forest", "haze": 0.3, "detail": "full", "turn": 0 },
             "crowd": [{ "id": "uuid-f", "name": "The vanara host", "of": ["<figure id>"],   // Phase 15.9; at most 8, see Crowds
                         "at": [-9.5, -17.5], "width": 21, "depth": 12, "facing": 70, "spread": 25,
                         "count": 72, "seed": 1000, "mirror": true }] },
  "camera": { "position": [0.6,1.3,3.9], "target": [0,0.9,0] }   // + "projection": "orthographic", "zoom": 180
}
```

Limits enforced on read: 1–3 figures with unique ids, item ids unique across
all figures and the scene, angles within ±360°, hips within ±3 m, position
within ±100 m, figure size 0.25–4, only canonical joint ids, no unknown
fields, and known body models. See [ADR 0006](decisions/0006-project-format-and-persistence.md).

**Versions:** v1 (Phase 2) files have no `limbs` or `attachments`. They are
upgraded on read by adding empty arrays (`PROJECT_MIGRATIONS[1]`). v2 (Phase 3–4)
files have no `scene.objects`; `PROJECT_MIGRATIONS[2]` adds an empty list.
v3 (Phase 5) files have no `skin`; `PROJECT_MIGRATIONS[3]` sets it to `null`.
v4 (Phase 5.3) files have no `shape`; `PROJECT_MIGRATIONS[4]` sets it to `null`.
v5 (Phase 5.5) files have no `scene.wind`; `PROJECT_MIGRATIONS[5]` sets still air
(`{ direction: 90, strength: 0 }`). `attachment.hair` is optional, so v5 hair
keeps its style's defaults. v6 (Phase 5.8) files have no figure `name` and no
`scene.lighting`, `background` or `floor`; `PROJECT_MIGRATIONS[6]` names the
figures "Figure 1…" and keeps the v6 look (`studio` at 1, theme background,
shadow floor). `transform.scale` and the camera's `projection` are optional.

**Figures** (Phase 6, [ADR 0014](decisions/0014-multi-figure-composition.md)):
a user adds up to five figures on a laptop or desktop (three until the
post-roadmap review) and one on a phone.
Preset scenes have as many figures as they need (your decision, 27 Dec 2026):
a laptop lists every preset, a phone the one-figure ones. Files hold up to
24 figures, a bound against corrupt files rather than a design limit; any
device opens a file whole and only stops adding.
At run time the figure being edited lives in the figure store and the others
are plain `FigureData` records in the composition store; which figure is being
edited is not saved (a project opens on its first figure).

**Scene look** (Phase 6): `lighting.preset` is one of `studio`, `soft`,
`dramatic`, `rim`, `warm` (lamp-lit), `pandal`, `top`, `flat`
(`src/data/defaults/lighting.ts`), `intensity` 0.4–1.6 scales every light.
`finish` shows the whole composition as it is, or cast in bronze or carved in
stone (a murti look): a view of the same figures, not a change to their skin
or items, which come back unchanged.
Lighting, background, floor and finish are saved with the project but are not undo
steps (like the grid). Guides (measure, joint angles, heights) are view aids
and are not saved.

**Wind** (`scene.wind`, Phase 5.8): `direction` in degrees about the vertical
(0 blows towards +Z, the default camera; 90 towards +X, the figure's left),
`strength` 0–1 (1 pushes as hard as gravity pulls). It acts on every hair and
flowing item. It is undoable and saved; 0 is still air.

**New projects** start with default hair on the figure (`hair-short` on the
masculine body, `hair-long` on the feminine). Switching body swaps it while it
is still the untouched default.

**Skin colour** (`figure.skin`): `null` means none chosen (neutral clay, or
the body's own texture). `natural` holds a tone from 0 (deep ebony) to 1
(pale) on Akriti's natural scale (`src/data/defaults/skinTones.ts`, named
stops blended in OKLab). `custom` holds any sRGB colour as `#rrggbb`. Skin
colour is part of the composition: it is undoable and saved per figure. New
figures start with Sand (`DEFAULT_SKIN`, natural tone 0.778; Phase 6.2).

**Face** (`figure.face`, Roadmap 2, Phase 9): `null` is the face at rest.
Otherwise one expression, `serene`, `smile` or `fierce`, and its strength
from 0 to 1 (two decimals; 0 is stored as `null`). About 0.5 is the usual
look and where a newly picked expression starts; 1 is the extreme. Files without it open
with `null`. The shapes themselves are not stored: the browser builds them
from the body's face (`engine/rigging/faceExpressions.ts`), so the same
value fits every body and body shape. Scene templates may set `face` (and
`skin`) per figure.

**Face and body colours** (`figure.colours`, Roadmap 2, Phase 9.5): `null`
when every part is as modelled. Otherwise `eyes` (the irises), `face` (the
bare face round the eyes, nose and mouth: a vanara's, Phase 13.5), `lips`,
`lids`, `hands` (palms and fingertips) and `feet` (soles), each `#rrggbb` or
`null`. Files without it open with `null`. Where each part lies is not
stored: the browser works it out from the body (`bodyRegions.ts`). Scene
templates may set some parts per figure.

**Body shape** (`figure.shape`, Phase 5.5, [ADR 0012](decisions/0012-body-shape-engine.md)):
`null` is the stock body. Otherwise `values` holds the shape sliders that
differ from their default, and `type` names the built-in body type it started
from (`null` for a custom or saved shape; informational only). Sliders
(`src/data/bodies/shapeParams.ts`):

| Id | Range | Default | What |
|----|-------|---------|------|
| `height` | 0.85–1.15 | 1 | whole body, uniformly |
| `headSize` | 0.8–1.3 | 1 | head (hair and crowns follow) |
| `neckLength` | 0.75–1.4 | 1 | neck |
| `shoulderWidth` | 0.85–1.25 | 1 | collarbones |
| `chest`, `waist` | −1–1 | 0 | narrower ↔ broader / slimmer ↔ thicker |
| `hipWidth` | 0.92–1.25 | 1 | hip joints apart, pelvis filled out |
| `armLength` | 0.85–1.35 | 1 | upper arm and forearm (extra arms follow) |
| `handSize` | 0.8–1.4 | 1 | hands (held items keep their size) |
| `legLength` | 0.85–1.2 | 1 | thigh and shin |
| `footSize` | 0.85–1.3 | 1 | feet |
| `muscleArms`, `muscleTorso`, `muscleLegs` | −0.5–1 | 0 | muscle |
| `weight` | −0.6–1 | 0 | thinner ↔ heavier |
| `belly` | 0–1 | 0 | belly |
| `definition` | −1–1 | 0 | muscle definition, softer ↔ sharper (Roadmap 2, Phase 13.7). At 0 each body is its own: the feminine body starts soft (`BASE_SOFTNESS` in `bodyTypes.ts`), the masculine as sculpted; +1 is the stock sculpt, −1 fully soft |
| `muscleShoulders`, `muscleUpperArms`, `muscleForearms`, `muscleThighs`, `muscleCalves`, `neckThickness` | −0.5–1 | 0 | muscle by area, on top of the three above (Phase 6.2) |
| `bust` | −0.6–1.5 | 0 | smaller ↔ fuller (Phase 6.2) |
| `glutes` | −0.6–1.2 | 0 | flatter ↔ fuller (Phase 6.2) |
| `muzzle`, `brow`, `jaw` | 0–1 | 0 | the face pushed forward at the mouth, the brow ridge, the jaw (Roadmap 2, Phase 13.5) |
| `nose`, `cheeks` | −0.5–1 | 0 | narrower ↔ broader nose, hollower ↔ fuller cheeks (Phase 13.5) |
| `noseCut`, `earsCut` | 0–1 | 0 | the nose pressed back to a stump, the ears flat to the head (Phase 13.5: Shurpanakha) |
| `softFace` | 0–1 | 0 | the face's hard planes smoothed and the lower face rounded: the jaw line filled, the chin broader and shorter, the cheeks fuller (Roadmap 2, Phase 13.7) |
| `eyesOpen` | −0.5–1 | 0 | heavier lids ↔ the upper lids raised (Phase 13.7) |
| `browThickness`, `lashes` | −1–0.5 | 0 | thinner ↔ heavier brows; a lighter ↔ heavier lash line, its wing shorter ↔ longer. They reshape the brow mesh (which carries the lashes), not the skin (Phase 13.7) |
| `eyeSize`, `eyeShape`, `eyeTilt`, `eyeSpacing` | −1–1 | 0 | smaller ↔ larger eyes (the eyeballs too); almond ↔ round; outer corners down ↔ up; closer ↔ wider set (the eyeballs too) (Phase 13.7) |
| `lips`, `mouthWidth`, `cheekbones` | −1–1 | 0 | thinner ↔ fuller lips; narrower ↔ wider mouth; flatter ↔ higher, fuller cheekbones (Phase 13.7) |
| `chinLength`, `chinForward`, `chinWidth` | −1–1 | 0 | shorter ↔ longer; receding ↔ jutting; pointed ↔ broad and square (Phase 13.7) |
| `faceLength`, `faceWidth`, `forehead` | −1–1 | 0 | the face below the eyes shorter ↔ longer; narrower ↔ broader, cheeks to jaw; lower, flatter ↔ higher, rounder forehead (Phase 13.7) |
| `noseLength`, `noseBridge`, `noseTip` | −1–1 | 0 | shorter ↔ longer; flatter ↔ higher bridge; drooping ↔ upturned tip (Phase 13.7) |
| `age` | −1–1 | 0 | younger ↔ older: drives two morphs, *young* below zero and *old* above it (Phase 13.7) |

Values are clamped and rounded to 0.001 on every write, and values at their
default are dropped, so equal shapes compare equal. A shape is plain data:
the rig and the pose are never changed by it. It is undoable and saved per
figure.

**Body types** (`src/data/bodies/bodyTypes.ts`) are bundled shapes, with
common values and per-gender overrides (masculine for `ubc-male`, feminine for
`ubc-female`). A type sets every body slider and the face sliders it names:
*Soft* (Phase 13.7) smooths the muscles away and gives a soft face, and
narrows a woman's hips a touch. The rest of the face stays as it was (since
Phase 13.7), and so does *Reset body*. A type may be for one body only
(`gender`: *Petite*, *Curvy* and *Full-figured* for women, *Portly* and
*Slight* for men); Body → Type lists a body's own (`bodyTypesFor`).
**Iconographic proportions**
(`iconographic.ts`) are values added on top of the current shape, each with
its source.

**Face types** (`src/data/bodies/faceTypes.ts`, Phase 13.7) are named faces:
`{ id, name, gender, description, values }`, the values face sliders only.
Six for women, seven for men; what each is made of, and from where, is in
[references/faces.md](references/faces.md). Applying one sets every face
slider (`FACE_TYPE_SLIDERS`: all but the muzzle and the cuts) to the type's,
or its default; the body is untouched. A face type is not stored: the
picker shows the type whose values the face has exactly. *Vary*
(`variedFace(values, seed)`) nudges each of those sliders by up to
`VARY.share` of its half-range (Age by `VARY.age`), the same for the same
seed.

## Pose document (`akriti.pose`, version 3)

```jsonc
{ "format": "akriti.pose", "version": 3, "rig": "akriti.canonical.v1",
  "name": "Prayer", "sourceBodyModelId": "ubc-male",
  "pose": { "joints": { … }, "hips": [0, 0.018, 0] },
  "limbPoses": { "uuid-a": { "forearm.L": { … } } },   // optional: extra-arm poses by limb id
  "contacts": [{ "kind": "palms" }, { "kind": "foot-flat", "side": "L" }],  // optional (v3)
  "grounded": true }                                                        // optional (v3)
```
A pose file carries no body shape. Since v3 it carries the contacts the pose
made on its source body, as measured when it was exported. On import they are
re-established on the figure's own body (whatever its base body and shape),
and a pose that stood on the floor is applied grounded. v1 and v2 files have
no contacts and apply their values unchanged.
On import, `limbPoses` apply to arms with the same id. A pose for an arm on
the other side is mirrored onto it, and poses for arms the figure doesn't have
are skipped with a notice. v1 pose files load unchanged.
`rig` identifies the target rig: canonical joint ids with ADR 0005 axis
semantics. A pose applies to any body mapped onto that rig.

## Sets (`scene.set`, Roadmap 2, Phases 15–15.9)

`scene.set` names a set from `data/sets/sets.ts` and how it is lit; `null`
is the studio. Only these settings are saved; the set itself (its ground,
panels, forest, water) is bundled data drawn in code, so it can be redrawn
better without changing files.

| Field | |
|---|---|
| `id` | the set (`lanka-field`, `lanka-gates`, `kishkindha-forest`, `river-dawn`, `kaliya-pool`, `sea-shore`, `ocean-of-milk`, `chitrakuta`, `panchavati`, `pampa`, `night-sea`, `kailasa`, `mithila-court`, `ayodhya-court`, `kurukshetra`, `kurukshetra-tenth-day`) |
| `seed` | every random choice in it (ridges, stones, trees); *Vary* picks another |
| `hour` | `dawn` `morning` `noon` `afternoon` `dusk` `night`: the sky and the studio's light together |
| `sunFrom` | degrees about the vertical, 0 in front (+Z), 90 on the right |
| `ground` | `earth` `trampled` `grass` `sand` `stone` `shore` `forest` `snow` `sandstone` `marble` (the last two paved) |
| `haze` | 0–1 |
| `detail` | `full` or `light` (phones, Light drawing) |
| `turn` | −180…180: the backdrop, forest and water turned round the scene; the sun stays |

A set's definition (`SetDef`) holds its stage radius, relief, panels, scatter,
an optional forest (`grove`: species and counts, the ring they stand in,
boulder heaps) and optional water (`WaterDef`: `kind` river, lake, sea,
ocean or moat; a `look` from `data/sets/waters.ts`; where it lies, `at` degrees and
`distance` metres; `width`; a moat's `length`; its `level`; `waves`; `lotus` and `reeds` counts),
an optional fortified wall (`rampart`, Phase 15.9: how far `back` and how
long either side (`half`), its `height` and `thick`ness, the `gate` (where
along the wall, its tower's height, the gateway's width and height), the
bastions' `spacing`, gold, stone and white colours, the frieze's `gems`, the
pennants' `banners`, and an optional `bridge` over the moat to the gate),
an optional court (`hall`: pillar rows, spacing, height, stone and trim
colours, garlands) or hall indoors (`interior`: its width, how far it reaches
behind and in front, the pillar rows either side of the nave, spacing,
height, stone, trim, gilding, wall and hanging colours, garlands, lamps),
and a note of its sources. A panel (`PanelDef`) is of kind hills, ridge,
trees, city, boulders or army (`army`: ranks, elephants, chariots, banners,
dust, and `fallen` for a field after battle); a city panel may take `stone`,
`plain`, `scale`, `walls` and `storey`. A scene template may name a set and override its
settings; a gallery piece's `view.json` keeps its set and its wind.

## Crowds (`scene.crowd`, Roadmap 2, Phase 15.9)

`src/types/crowd.ts`. A host drawn as light copies of figures in the
composition: each figure it names is baked once into a light, static copy
and drawn many times over. Only this is saved; the copies are made from it.

| Field | |
|---|---|
| `id`, `name` | the crowd, and its name in the Crowd panel |
| `of` | the figures copied: ids in this project, at least one |
| `at` | the area's middle on the ground, `[x, z]` metres |
| `width`, `depth` | across the way they face, front to back, metres |
| `facing` | degrees about the vertical, 0 towards +Z |
| `spread` | how far a copy may turn from `facing`, degrees either side |
| `count` | 0–120 |

A file may hold `at` within ±200 m, `width` and `depth` 0.5–200 m, `facing`
±360° and `spread` 0–180°; the Crowd panel keeps them within ±60 m, 2–60 m
across, 1–40 m deep and 0–90°.
| `seed` | every place, turn, size, shade and choice of copy |
| `mirror` | half of the copies mirrored left for right |

At most 8 crowds. A file whose crowd names a figure it does not have is
refused. Removing a figure removes it from every crowd's `of`, and a crowd
left with none goes with it. A scene template's `crowd` names figures by
index (`of: [2, 3]`); its seed defaults to 1000 plus the crowd's index and
`mirror` to true.

## Contacts between figures (`scene.links`, Phase 6.5)

`src/types/link.ts`. One figure reaches another; only the reaching limb moves.

```ts
interface FigureLink {
  id: string;
  from: string;                 // figure that reaches
  reach: { kind: 'palm' | 'sole'; side: 'L' | 'R' }
       | { kind: 'item'; side: 'L' | 'R'; point: string };   // a named point of the item in that hand
  to: string;                   // figure reached (unchanged)
  goal: { kind: 'skin'; joint: string; dir: Vec3 }            // skin over a joint, in a direction (figure rest axes)
      | { kind: 'palm'; side: 'L' | 'R' }
      | { kind: 'item'; side: 'L' | 'R'; point: string };
  gap?: number;                 // m kept between them (hair under a blessing palm)
}
```

Both figures must exist in the project; a link to a figure that is removed
goes with it. The `default([])` keeps v7 files without links valid.

## Garment (bundled data, Roadmap 2, Phase 10)

`src/data/garments/garments.ts`. Lengths are in metres on a body about 1.8 m
tall. Places are measured on the skeleton at rest: a level is a point `t` of
the way from one joint to another; a spot is a joint plus an offset.

```ts
{
  id: 'dhoti-kaccha', name: 'Dhoti, kaccha', note: '…',
  layer: 0,                                                              // worn over garments of lower layers
  fitted: {
    top:    { from: 'thigh.L', to: 'spine2', t: 0.6, frontDrop: 0.025 },  // the waistline; dips this much at the front
    bottom: { from: 'shin.L', to: 'foot.L', t: 0.28, outerRise: 0.06 },   // the hem; rises this much at the outer leg
    // or band: { from: Spot, to: Spot, width, widthTo?, back?, pleats? }  (a cloth across the body: an uttariya;
    //   back: down the back only this far below `from`, so it goes over the shoulder and stops: a pallu;
    //   widthTo: its width at `to` when it differs (a pallu gathered from 0.18 at the waist to 0.085 at the
    //   shoulder); its borders narrow with it, measured across the cloth's full width;
    //   pleats: { count: 5, depth: 0.016 }: knife pleats along its length, pressed shallower where it narrows;
    //   a band's borders and rolled hems run along its sides only, not across its ends, where its cloth goes on)
    // neckline?: { front, back, width, backWidth?, shape?: 'round' | 'v' | 'square' | 'sweetheart' }
    //   (a blouse's: depths below the neck joint at the front and back middles, half-widths at the
    //   shoulders; the back is a U, a wide shallow round is a boat neck)
    // sleeves?: 0.11  (down each upper arm from the shoulder joint, m; the region must hold the arms)
    // and/or region: ['pelvis', 'spine1', …]   (only skin these joints mostly carry)
    ease: [[0, 0.034], [0.35, 0.018], [0.7, 0.009], [1, 0.005]],          // [0 = hem … 1 = top, metres off the skin]
    folds: { count: 6, depth: 0.014, lean: 1.5 },                         // round each leg, fading towards the waist
    gather: { count: 5, depth: 0.012, width: 0.12 },                      // creases up the back (the kaccha's tuck)
    drape: 40, minEase: 0.005, detail: 2,                                 // smoothing passes, closest to the skin, subdivisions
    rolls: { top: 0.007, edge: 0.0025 },                                  // the waistband and the hems turned over (radius)
    wrapped?: true,                                                       // goes round the body (spans the cleavage), as a breast band or a pallu
  },
  hanging: [
    { kind: 'pleats', pleats: 7, widthTop: 0.08, widthBottom: 0.17, depth: 0.022,
      bottom: { from: 'shin.L', to: 'foot.L', t: 0.6 }, spacing: 0.024, bend: 0.7,
      stagger: 0.03, bow: 0.01, angle?: 0 },                              // uneven pleats; angle: round the waist from the front
    // end?: true on any hanging part: the cloth's woven end (a saree's pallu), drawn in a material of its
    //   own with the weave's end; a pleat fan so marked is pleated across the cloth's width, both its
    //   long edges bordered
    // pressed?: 0.14 on a pleat fan: pinned, its pleats lie pressed flat at the top, opening over this far
    // or hung from a place instead of the top edge (a pallu's fall): from: Spot, bone: 'spine3', angle: 180
    // an end: { kind: 'strip', from: Spot, across: [x, y, z], width, widthEnd?, length, spacing, bend, bone? }
    // a loop: the same with `to: Spot` (sagging by its extra length)
    // a skirt (Phase 13), hung from the fitted part's bottom edge round the hips to a level hem:
    // { kind: 'skirt', bottom: Level, flare: 2.6, gathers?: { count: 20, depth: 0.018 },
    //   seam: 180, wrap?: 0.35, edgeBorder?: true, spacing: 0.03, bend: 0.4 }
    //   flare: the hem's girth over the top's; seam: where round the body the ends meet (degrees,
    //   0 the front, 90 the figure's left); without `wrap` the cloth is a tube welded at the seam;
    //   with it, the cloth goes round once and on by `wrap` metres, its outer end over its inner
    //   one and at the seam, both ends free (it opens at the front when the legs part).
    //   pleats?: { angle: 4, width: 0.13, count: 7, depth: 0.035, spread?: 2.4 }: instead of gathers,
    //   a panel of pressed knife pleats `width` metres across, centred `angle` degrees round from the
    //   front; each fold rises out to `depth` and turns back under, and keeps its depth to the hem;
    //   the panel fans out to `spread` times its width at the hem, the cloth beside it making room.
    //   Pleats lie flat where they are tucked in and open over the first 20 cm.
    //   hugsHips?: true: the skirt goes on down over the hips before it flares (its flare grows as
    //   t^1.6 down the skirt, not t^0.8), and its gathers, like pleats, start flat at the top and
    //   open below; for a skirt tied at a woman's waist, so the hips' outline shows and the cloth
    //   does not stand out in a shelf. The nivi saree, the lehenga and the petticoat hug the hips.
    //   kaccha?: { drop: 0.2 }: worn as a dhoti: the hem's front and back middles joined between the
    //   legs, `drop` m below the hip joints, so each half goes round a leg (the edge rising up the
    //   inside of it) and the cloth spans between the legs when they part. Other hanging cloth of
    //   any garment lies over a skirt.
    //   ragged?: 0.035: an uneven hem, as a hide's or bark's edge (m up or down, at most).
  ],
  look: { base: '#e06a17', border: '#d8a23c', line: '#9e1f1a', hemBorder: 0.04, topBorder: 0.022, silk: 0.45,
          buti?: { spacing: 0.06, size: 0.016, colour?: '#a3161c' },  // small flowers over the cloth
          hide?: { pattern: 'stripes' | 'patches' | 'spots' | 'fibre', colour: '#17100a', scale?: 1 } },
          // a hide or bark instead of woven cloth: marks of `colour` over the base; a scene's motif colour sets them
}
```

The garments: `dhoti-kaccha` (Rama's orange cotton), `dhoti-silk` (Ravana's
yellow silk with red buti), `sash-hips` (white, with gold buti), `uttariya`
(over the left shoulder to the right hip), `kati-bandha` (a red girdle with
loops on the thighs), `veshti` (a cream cotton wrap to the ankles with a
gold border down its front edge), `lehenga` (a red silk skirt gathered at the
waist, its hem 2.6 times the waist), `dhoti-draped` (the
kaccha dhoti draped as one cloth from a yoke, with the same fan of pleats in
front; it spans between the legs in a wide stance where `dhoti-kaccha`, fitted
to each leg, leaves a V), `kacha` (the Kalari loincloth: undyed cotton wound
tight round the waist and between the legs to the top of the thighs, the end
hanging a hand's length in front; worn by the monkey-faced vanaras), and the nivi saree in three pieces worn
together: `saree-nivi` (the skirt to the feet, a panel of pleats at the
front), `saree-pallu` (from the right of the waist across the breast and over
the left shoulder, falling down the back) and `kuchabandha` (a band bound
round the breast and knotted behind, under the pallu); `stanapatta` (the same
band knotted in front, its ends and a loop hanging, worn without a saree);
the blouses `choli` (a round neck, short sleeves, a deep U at the back),
`choli-sleeveless` (a sweetheart neck) and `choli-elbow` (a boat neck, sleeves
to the elbow, a closed back); `petticoat` (the cotton underskirt, with its
drawstring; not worn under the saree here, whose own skirt takes its part); `tiger-skin` (round the hips, its paws and tail hanging),
`deer-skin` (over the left shoulder, spotted), `valkala` (bark cloth wrapped
to below the knee) and `valkala-uttariya` (bark over the left shoulder). A yoke that carries a skirt draws no border along its
lower edge: the skirt hangs from there and covers it.

A starter scene names a figure's garments by id (`garments: ['dhoti-kaccha']`);
an unknown id is an error when the scene is built. In a project, a figure's
garment is `{ id, garmentId, colours: { base, border, motif } | null, weave: string | null }` (motif: the woven flowers' colour, or null; weave: below); version 7
files open with no garments (the v7 → v8 step). Version 8 files have no
heads among their limbs and no silver (the v8 → v9 step changes nothing).

### Weave (bundled data, Roadmap 2, Phase 13.8)

`src/data/garments/weaves.ts`: the great saree weaves as data (docs/SAREE.md,
"Weaves"). Any woven garment can be worn in one: it keeps the garment's
shape and replaces its pattern.

```ts
{
  id: 'kanjeevaram', name: 'Kanjeevaram', note: '…',
  borderScale: 1.5,            // the garment's own border widths, times this (a pallu's edges stay narrower than a hem)
  look: {
    base: '#9e1b32', border: '#d4a437', line: '#f0c45a', silk: 0.9,
    borderGround: '#1f5c3a',   // the border's own silk, its gold drawn over it (else all gold)
    borderStyle: 'temple',     // 'zari' | 'temple' (towers rising into the cloth) | 'stripes'
    zari?: false,              // the border's colour is dyed thread, not metal
    motif: { kind: 'flower', spacing: 0.07, size: 0.012, colour? },   // flower | mango | dots | checks | stripes | jaal | ikat
    pallu: { depth: 0.45, ground?: '#…' | 'base' },                   // the woven end; 'base': the cloth's own colour
  },
}
```

Kanjeevaram, Banarasi, Paithani, Patola, Bandhani, Kasavu and Bengal tant.
A wearer's colours go over the weave's (the cloth, the border, the motif; an
end woven on `base` follows the cloth). The woven end is drawn only on
hanging cloth marked `end` (the pallu's fall). A weave id not in the
catalogue is kept in the file and the garment shows its own pattern. A
scene's garment may name one: `{ id: 'saree-nivi', colours: {}, weave:
'kasavu' }`; an unknown one is an error when the scene is built.

## Pose preset (bundled data)

`src/data/presets/poses.ts`: `{ id, name, category, description, note?, pose: PoseData, bodies?, contacts?, ground, hipsByBody?, airborne?, holds? }`.
Applying a preset copies its data into the figure, so the preset itself is never mutated.

- `category`: basic, everyday, athletic, yoga, dance, martial, action, together, deity (shown as "Iconography").
- `hipsByBody`: hips measured per body (the generated poses).
- `airborne`: metres the figure is lifted once grounded (leaps).
- `holds`: items put into empty hands when the preset is applied.

### Action pose spec (Phase 6.5, `actionPoses.ts`)

Action, Together and Iconography presets are written as **targets** and
solved on each bundled body by `actionPoses.generate.test.ts` into
`actionPoses.data.ts`:

```ts
interface ActionSpec {
  id; name; description; note?; category?: 'action' | 'together' | 'deity';
  holds: { side; assetId }[]; grip: 'one' | 'two' | 'none';
  body: Pose;                                      // torso, head, legs as angles
  emptyHands?: 'fist' | 'relaxed' | 'flat';
  hips?: [x, z]; airborne?: number;
  arms: { side; toward: Vec3; reach: number; elbow?: Vec3; item?: Vec3; itemFace?: Vec3; palm?: Vec3; fingers?: Vec3; flex?: number }[];
  hastas?: { L?: string; R?: string };   // a hasta (hastas.ts id) for an empty hand, e.g. Katakamukha (Phase 9.5)
  anchors?: { reach: LinkReach; goal: LinkGoal; gap? }[];   // within the figure: a nock at the cheek
  second?: { side; on: { side; at: Vec3 }; elbow? }[];      // a second hand on the other hand's item
  contacts?: Contact[];                                      // planted feet, knees down, palms together, forearms down
  type?: string;                                             // solved on this body type (Apasmara on the dwarf, Phase 11)
}
```

Directions are in figure axes (+X the figure's left, +Y up, +Z front).

## Starter scene template (bundled data, Phase 6.5)

`src/data/scenes/sceneTemplates.ts`. A template names things rather than
storing a finished project; `features/scenes/sceneDocument.ts` builds a fresh
project from it (new ids every time; the template is never changed).

```ts
interface SceneTemplate {
  id; name; description; kind: 'action' | 'gentle' | 'deity';
  inspiredBy?: { note: string; sources: string[] };   // required for iconography
  figures: {
    name; character?: string;                                // a character's look under the fields below (Phase 13.5)
    body?: 'ubc-male' | 'ubc-female'; type?: string;         // body (the character's if it names one); body type
    shape?: Record<string, number>;                          // slider values on top (a child's proportions)
    pose: string; mirror?: boolean;                          // a pose preset id
    at?: Vec3; turn?: number; scale?: number;                // placement (turn: degrees about the vertical)
    hair?: string | null; hairParams?: HairParams;
    hands?: { L?: string | null; R?: string | null };        // replaces what the pose holds
    worn?: string[];                                         // crowns, malas at their default mount
    arms?: { side; attach?: LimbAttach; pose: Pose; item?: string }[];
  }[];
  links?: { from: number; reach; to: number; goal; gap? }[];  // figure indices
  objects?: { assetId; at: Vec3; rotation?: Vec3; scale?: number }[];
  crowd?: { name; of: number[]; at; width; depth; facing; spread; count; seed?; mirror? }[];  // Phase 15.9, figure indices
  set?: { id: string } & Partial<Omit<SceneSet, 'id'>>;   // Phase 15: a set, its settings overridden
  gallery?: string;                              // a gallery piece's id: kept out of the presets
  wind?: Wind; lighting?: LightingPresetId;   // studio unless set
  camera?: { position: Vec3; target: Vec3 };
}
```

## Character (bundled data, Roadmap 2, Phase 13.5)

`src/data/characters/characters.ts`. A look to reuse: everything a scene
figure says except its pose and place. Applied to a figure by
`applyCharacter` (`features/figures/characterActions.ts`, one undo step):
the pose, place, held items and extra arms stay; the rest is replaced. A
scene figure names one with `character` and overrides any field.

```ts
interface Character {
  id; name;
  class: 'rakshasa' | 'vanara' | 'vanara-masked' | 'deva' | 'human';
  description; sources?: string[];          // Valmiki first, where he describes the character
  look: {                                   // FigureLook: a scene figure without name, pose, mirror, at, turn, hands, arms
    body: 'ubc-male' | 'ubc-female'; type?; faceType?; shape?; vary?; scale?;
    // shape = the body type's values, then the face type's (the whole face), then `shape`; `vary` (a seed)
    // nudges the face last, so a crowd of one look is not cloned (Phase 13.7)
    hair?: string | null; hairParams?; skin?; face?; colours?;
    worn?: string[]; wornHair?: Record<assetId, HairParams>;   // e.g. the fur colour of 'vanara-head' and 'vanara-fur', a mask's colour
    garments?; heads?: { layout; count };
  };
  arms?: SceneArm[];                        // extra arms with items, in place of the figure's (Ravana)
}
```

## Hand shape (side-less)

`src/data/presets/handShapes.ts`: `HandShape = Record<base, JointRotation>` keyed
by side-less base names (`index1` … `pinky3`, `thumb1` … `thumb3`, optionally
`hand` for the wrist). Joint values are anatomical and side-symmetric (ADR 0005),
so one shape fits the left hand, the right hand and any extra arm's hand; it is
written as `${base}.${side}` into the figure pose or the limb's pose.

## Mudra (bundled data)

`src/data/mudras/mudras.ts`: `{ id, name, sanskrit?, group: 'mudra'|'hasta'|'basic',
description, distinguish?, hands: 'one'|'both', intendedHand, placementNote?,
shape, arm?, armRight?, shapeRight?, bodies?, sources[] }`. `arm` is a side-less
shoulder/elbow/wrist placement (`upperArm`, `forearm`, `hand`); for two-handed
mudras `arm` is the left arm and `armRight` the right. `bodies[bodyId]`
overrides shape and placements per body, like presets (`mudraVariant()`).

`group: 'hasta'` (Phase 6.2, `src/data/mudras/hastas.ts`) holds the 28
single-hand hastas of the Abhinaya Darpana. Their shapes are built the way the
text builds them (Tripataka = Pataka with the ring finger bent), their uses
(viniyoga) are in the description, and their `arm` raises the hand palm
forward for display. Where fingertips meet, `contacts` declare it and the app
re-establishes the contact on the actual hand. Mukula, whose five tips gather,
is solved per body instead.

Applying a mudra writes ordinary pose data: every finger joint of the hand is
replaced (joints the shape leaves out go back to rest), and with "place the arm"
the arm joints are set too. Projects store the resulting rotations, not a mudra
id, so a hand edited after applying a mudra saves exactly as shown.

## Saved hand (`akriti.hands`, version 1)

```jsonc
{ "format": "akriti.hands", "version": 1,
  "hands": [{ "id": "…", "name": "My chin", "createdAt": "…",
              "shape": { "hand": {…}, "index1": {…}, … } }] }
```

Shapes may only contain wrist, finger and thumb joints. Importing skips hands
whose id is already present.

## Saved body (`akriti.bodies`, version 1)

```jsonc
{ "format": "akriti.bodies", "version": 1,
  "bodies": [{ "id": "…", "name": "Tall sage", "createdAt": "…",
               "shape": { "type": null, "values": { "height": 1.1, "weight": -0.3 } } }] }
```

A saved body is slider values only, so it applies to either base body.
Values are validated against the slider ranges. Importing skips bodies whose
id is already present.

## Storage

| Where | What |
|---|---|
| IndexedDB `akriti` → `projects` (key `id`) | full project documents (validated before every write) |
| IndexedDB `akriti` → `hands` (key `id`, since DB version 2) | saved hand configurations ("My hands") |
| IndexedDB `akriti` → `bodies` (key `id`, since DB version 3) | saved body shapes ("My bodies") |
| LocalStorage `akriti.theme` | theme preference |
| LocalStorage `akriti.lastProjectId` | project to reopen after a refresh |
| LocalStorage `akriti.defaults` | Settings → Defaults (Phase 6.2): `{ lighting, floor, startMode }` for new projects and app start |
| LocalStorage `akriti.hairQuality` | hair detail: `solid` \| `low` \| `medium` \| `high` (default: low on touch screens, medium elsewhere) |
| LocalStorage `akriti.export` | Settings → Export (Phase 7): `{ size: x1\|x2\|x4\|1080\|4k, shape: screen\|square\|portrait\|landscape, background: scene\|transparent, shadows }` |
| LocalStorage `akriti.hint.seen` | `1` once the first-run hint has been dismissed or outgrown |

## Import repairs (Phase 7)

Importing a project file runs `upgrade → repair → validate`
(`persistence/migrations/repair.ts`). The repair pass fixes broken
references and lists each fix in the notice:

- unknown joints in a pose or an arm's pose are dropped;
- items on an arm or joint that is not in the file are dropped;
- repeated figure, arm, item and scene-object ids are renumbered (a repeated
  arm is dropped);
- contacts naming a figure that is not in the file are dropped;
- an unknown body becomes the default body.

Anything else (bad numbers, a damaged structure, a newer format) is refused
with a message, as before. Stored projects are read strictly.
