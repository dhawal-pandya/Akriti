# Akriti — Mobile-first UX

## Layout

### Desktop (≥ 768px)

```
┌──────────────────────────────────────────────────────────────────┐
│ Akriti [▣ Project name ▾ · Saved]   [↶][↷] [Model▾][☀][Lib][Insp] │  top bar
├────────────┬──────────────────────────────────┬──────────────────┤
│ Library    │                                  │ Inspector        │
│ Poses|Arms │           3D viewport            │ (right sidebar,  │
│ |Items     │                                  │  toggleable)     │
│            │ [⟲][views][skel][grid][mat]      │                  │
└────────────┴──────────────────────────────────┴──────────────────┘
```

### Mobile (< 768px)

```
┌──────────────────────────┐
│ [▣ Project ▾][↶][↷][☾][L][I]│  project + status, undo/redo, theme, library, inspector
├──────────────────────────┤
│                          │
│       3D viewport        │  dominant, full-bleed
│   (figure auto-framed    │
│    to fit portrait)      │
│                          │
│ [Camera|Edit]            │  mode switch, top-left
│  [⟲][views][skel][grid][mat] │  floating, thumb-reachable
├──────────────────────────┤
│ ▔▔ Inspector sheet ▔▔▔▔  │  below the viewport, ≤ 52% height, when opened
└──────────────────────────┘
```

Undo and redo are always in the top bar. On phones, the body picker lives in
*Whole figure* (Inspector).

- Only one sheet (library or inspector) is open at a time, so the viewport
  stays above 40% of the screen.
- Tapping a body part, an extra arm or an item swaps the library sheet for the
  inspector.
- Planned: a searchable asset drawer (Phase 5).

### Library tabs (Phase 3)

- **Poses:** whole-pose actions and presets.
- **Arms:** one-tap 2 / 4 / 6 / 8 arrangements, plus *Add pair / left /
  right*. Each extra arm is a row with *Hide* and *Remove* buttons; tapping
  the row selects that arm's shoulder. These are large targets, so arms don't
  have to be picked out of a crowded fan on a small screen.
- **Items:** what the figure wears and holds (tap to select, *Hide*), then the
  catalogue by category. Tapping an asset adds it to the head, or to the
  selected arm's hand, otherwise the next free hand.

- **Body** (Phase 5.5): body types as a two-column grid of thumbnailed
  buttons, iconographic proportions with *Apply*, then the Proportions and
  Muscle & weight sliders (each with − / + buttons for fine steps on touch),
  and *My bodies*. Sculpting never needs the viewport, so it works the same in
  the bottom sheet. The tab row scrolls sideways when it does not fit.

- **Hair and flowing items** (Phase 5.8): selecting a hair item opens its
  settings in the inspector: length, volume, curl, wave and flyaways
  sliders, parting buttons, colour swatches and a custom colour. Wind and
  Detail follow. Detail defaults to Low on touch screens (fewer strands);
  Solid turns the drape off. Drapes run in a worker and only when the
  composition changes, so orbiting stays smooth.

- **Scene** (Phase 6): the figures as an outline. Each row shows the name,
  body and size, with Rename, Duplicate and Remove buttons and a *With*
  checkbox (move together). Rows expand to the figure's arms and items. Then
  *Add figure*, the scene's free items, Lighting (seven presets and a
  strength slider), Background (theme, swatches, custom colour), Floor
  (shadows, solid, none) and Grid, and the Guides (measure, joint angles,
  heights).

  **On a phone** a composition has one figure: *Add figure* is disabled, with
  a note. A project made on a laptop opens with all its figures. You can tap
  between them and edit each one; the figures not being edited draw lighter.

  **Measuring** shows a banner at the top of the viewport with the distance,
  *Clear* and *Done*. While it is on, taps place points and never select.

Extra arms also appear in the inspector's joint list as their own sections
("Left arm 2": Shoulder / Elbow / Wrist), so every joint is reachable without
precise taps.

### Inspector placement

- Desktop: right sidebar. Mobile: a sheet **below** the viewport (not over it),
  so the figure stays fully visible while posing.
- Controls for the current selection are **pinned** at the top of the
  inspector; the joint list, settings and model info scroll beneath.
- An extra arm's shoulder shows its pose sliders first, then **Shoulder
  placement**: hangs from, offset, angle, length, and hide / mirror / remove.
- A selected item shows its attach target, a Move/Rotate gizmo mode, and
  position, rotation and size sliders. The Edit-mode gizmo moves the item
  directly on the figure.

## Modes and gestures

An explicit **Camera / Edit** switch (top-left of the viewport) decides what a
one-finger drag does, so camera and joint gestures never compete.

| Input | Camera mode | Edit mode |
|---|---|---|
| Tap on figure | Select joint | Select joint |
| Tap on empty space | Deselect | Deselect |
| One-finger drag | Orbit | **Only** the gizmo (no camera movement) |
| Two-finger pinch / drag | Zoom + pan | Zoom + rotate |
| Mouse left-drag | Orbit | Gizmo if grabbed, otherwise orbit |
| Mouse right-drag / wheel | Pan / zoom | Pan / zoom |
| Esc | Deselect | Deselect |

Selection never requires Edit mode: sliders work in either mode, and the joint
list gives precise selection on small screens. Gizmo handles are larger on
coarse pointers.

**Corner joint handle** (Phase 5.3). In Edit mode the selected joint's
rotation rings are drawn in a panel in the viewport's lower-right corner
(144 px on phones, raised above the floating toolbar; 176 px on desktop). The
body shows only the yellow marker. The panel turns with the camera, so a ring
turns the joint the same way it would on the body, and a needle shows the
bone. The handle is never hidden by the figure or too small to grab, and a
drag in the panel never moves the camera. Inspector → "Joint handle: Corner /
On body" switches back to on-body rings (remembered on the device). Items and
the whole figure keep their on-body handles.

**Tap to centre** (Phase 5.3). A tapped body part or item becomes the centre
of the orbit. A tap on empty space deselects and re-centres on the figure.
The wheel zooms towards the cursor, and the camera never enters the body.

The canvas sets `touch-action: none` and the page sets
`overscroll-behavior: none` so browser scrolling/pull-to-refresh do not steal
gestures. Inspector sliders use `touch-action: pan-y` so a vertical swipe still scrolls
the sheet.

## Touch targets & safe areas

Icon buttons are 44×44px. Top bar and floating toolbar respect
`env(safe-area-inset-*)` (notches, home indicator); `viewport-fit=cover`.

## Framing

The camera distance is computed to fit the figure's **height and arm span**
for the current aspect ratio (`engine/camera/framing.ts`), so portrait phones
show the whole T-posed figure. Framing runs on load and on "Reset camera", not
on every resize, so a user's chosen view survives rotation.

## Theme

Both themes were rendered against the viewport during Phase 0
(screenshots reviewed at 1280×800 and Pixel 7). Both use warm, low-chroma
neutrals so the figure carries the visual weight:
- **Dark** (`#1f1e1d` viewport): best figure/background separation for the
  light clay material; default unless the OS prefers light.
- **Light** (`#e8e5e0` viewport): good for printing references and daylight use;
  the clay figure has lower contrast, compensated by the soft ground shadow.

The theme follows `prefers-color-scheme` until the user picks one, then
persists (LocalStorage key `akriti.theme`).

## Material

Default is **clay** (matte neutral, `#c9bcae`), which reads form and
silhouette better than the textured skin for reference work. Textured is one tap away.
