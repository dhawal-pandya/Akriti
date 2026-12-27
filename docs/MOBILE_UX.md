# Akriti — Mobile-first UX

## Layout

### Desktop (≥ 768px)

```
┌──────────────────────────────────────────────────────────────────┐
│ Akriti · Saved                                   [↶][↷] [☀][⚙] │  top bar
├────────────┬──────────────────────────────────┬──────────────────┤
│ Library    │ (📷)                             │ Inspector        │
│ Body|Poses │           3D viewport            │ (Edit mode only) │
│ |Items     │                                  │                  │
│ |Scene     │        [Library|⟲][views]        │                  │
└────────────┴──────────────────────────────────┴──────────────────┘
```

### Mobile (< 768px)

```
┌──────────────────────────┐
│ Akriti · Saved  [↶][↷][☾][⚙] │  status, undo/redo, theme, settings
├──────────────────────────┤
│ (📷)                     │  Camera / Edit switch, top-left
│       3D viewport        │  dominant, full-bleed
│   (figure auto-framed    │
│    to fit portrait)      │
│    [Library|⟲][views]    │  floating, thumb-reachable
├──────────────────────────┤
│ ▔▔ Library or inspector ▔ │  below the viewport; the library is 52% high, when opened
└──────────────────────────┘
```

**Phase 6.2: every option stays; the workspace shows only what is used all
the time.** The top bar holds undo, redo, theme and the Settings gear (⚙).
The project name and its menu, the inspector button and the body picker are
gone from it. The floating toolbar at the bottom of the viewport holds the
library button, within thumb reach, then Reset camera and Views. It stays
when 3D is unavailable (with only the library button), so the library still
opens.

**Settings** (⚙) is a sheet on phones and a centred panel on wider screens,
with three tabs:
- **Project:** rename (saving is automatic), export, import, pose files, and the other
  projects.
- **View:** rarely used options: anatomical limits, joint handle placement and
  axes, skeleton, grid, hair detail, rig info.
- **Defaults:** device preferences in LocalStorage (`akriti.defaults`): the
  lighting and floor new projects start with, and the mode Akriti opens in.

- Only one sheet (library or inspector) is open at a time, so the viewport
  stays above 40% of the screen.
- In Edit mode, tapping a body part, an extra arm or an item swaps the library
  sheet for the inspector.

### Library tabs

Library tabs: **Body, Poses, Items, Scene**. Body, Items, Body → Hands and
Scene have rounded sub-tabs, like the pose categories (Phase 6.2, Scene in 6.5).

**One search** (post-roadmap review #10): the magnifier in the library's
header turns the tab row into a search field. It looks through every tab at
once (poses, hand gestures, items, hair and faces, characters, scenes: names,
Sanskrit names and descriptions, accents ignored) and lists the results in
groups. A result does what it does in its own tab: a gesture goes on the
selected hand (else the right), a held item into a free hand, a scene loads.
Esc or ✕ brings the tabs back; the results never swipe between tabs.

**Scene → Presets** offers *Replace the figures* or *Add beside them*
(review #8; laptops only, a phone edits one figure). Added, a scene's
figures stand to the right of the ones there, with their contacts.

- The library sheet keeps one height whichever tab is open (52% on a phone),
  and the panels keep room for a scroll bar, so switching tabs never makes the
  sheet or its contents jump.
- **Swipe** sideways on the sheet (touch):
  - on a sub-tab row: one sub-tab along that row. Past its end it carries on
    in the row above (Body → Hands → Hastas … then Body → Skin, then Poses);
    a row entered that way starts at its first sub-tab going forwards and its
    last going back. The selected sub-tab scrolls into view.
  - anywhere else on the sheet: the next or previous tab, which keeps its own
    sub-tab. The content slides in from that side (not with reduced motion).
  - Taps are unchanged: only a quick, mostly sideways move of 60 px or more
    is a swipe. Swipes that start on a slider or a text field are left to it.
- **Poses:** whole-pose actions and presets.
- **Body → Hands** (Phase 6.2): the hand to work on (selected hand by default),
  then sub-tabs. *Mudras* (iconography and yoga), *Hastas* (the 28
  single-hand gestures of the Abhinaya Darpana), *Shapes* (basic shapes,
  including Pointing), *Fingers* (each finger's curl, plus *Each joint…* for
  base / middle / tip bends and the sideways lean; spread; reset) and *My
  hands*. No wrist needs selecting first.
- **Body → Arms:** one-tap 2 / 4 / 6 / 8 arrangements, plus *Add pair / left /
  right*. Each extra arm is a row with *Hide* and *Remove* buttons; tapping
  the row selects that arm's shoulder. These are large targets, so arms don't
  have to be picked out of a crowded fan on a small screen.
- **Items:** search at the top (it looks through every kind), then sub-tabs:
  *On figure* (what it wears and holds: tap to select, *Hide*, ×), Headwear,
  Ornaments, Weapons, Held. Tapping a worn asset adds it to its place (head,
  chest). Tapping a held one opens the **hand picker** under it (6.5): one
  large button per hand (Right hand, Left hand, each extra arm), each saying
  what that hand holds now. The chosen hand puts down what it held and takes
  the new item, shaped to hold it; one undo restores the old item. Hair is in
  Body → Hair.

- **Body** (Phase 5.5, sub-tabs in 6.2): *Type* (Masculine / Feminine, body
  types as a two-column grid of thumbnailed buttons, iconographic proportions
  with *Apply*), *Shape* (the Proportions and Muscle & weight sliders, each
  with − / + buttons for fine steps on touch, and *My bodies*), *Face*
  (Neutral / Serene / Smile / Fierce and a strength, starting at 50%; Roadmap 2, Phase 9; then Colours for the eyes, lips, eyelids, palms and soles as swatch rows, Phase 9.5), *Hair* (style
  tiles or None, then the hair's own settings and wind), *Arms*, *Hands*, and *Skin*
  (Clay / Textured, and the skin colour; new figures start with Sand). Sculpting never needs the viewport, so it works the same in
  the bottom sheet. The tab row scrolls sideways when it does not fit.

- **Hair and flowing items** (Phase 5.8): Body → Hair, or selecting a hair item, shows its
  settings: length, volume, curl, wave and flyaways
  sliders, parting buttons, colour swatches and a custom colour. Wind and
  Detail follow. Detail defaults to Low on touch screens (fewer strands);
  Solid turns the drape off. Drapes run in a worker and only when the
  composition changes, so orbiting stays smooth.

- **Scene → Presets** (6.5): ready-made scenes to start a project from, as
  thumbnails grouped One figure / Action / Together / Iconography, with an
  *About the iconographic scenes* note naming their sources. A tap loads an
  editable copy into the open project (one Undo brings back what was there;
  New project first keeps them apart), switches to
  *New scene* and, on a phone, lowers the sheet so the scene is in view. A
  phone lists only one-figure scenes. Settings → Project → *Load a
  scene…* opens this tab.

- **Scene → New scene** (Phase 6; sub-tab in 6.5): *Blank scene* (a new
  project with one figure), then the figures as an outline. Each row shows the name,
  body and size, with Rename, Duplicate and Remove buttons and a *With*
  checkbox (move together). Rows expand to the figure's arms and items. Then
  *Add figure*, the scene's free items, Lighting (seven presets and a
  strength slider), Background (theme, swatches, custom colour), Floor
  (shadows, solid, none), and the Guides (measure, joint angles,
  heights). With contacts between figures (6.5), a *Contacts* list sits
  under the outline: what touches what, *Touching* or how far apart, and
  *Re-make* and *Remove*.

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

An explicit **Camera / Edit** switch decides what a one-finger drag does, so
camera and joint gestures never compete. It is one round button at the
top-left of the viewport, 📷 or ✋, like the theme button (Phase 6.2).

**The inspector belongs to Edit mode.** Camera mode never shows it: a tap on
the figure only marks and centres the part. Switching to Edit opens the
inspector. Adding an item or a figure never changes the mode: in Camera mode
it is only put on and marked (the library stays open to add more), in Edit
mode its controls open. Choosing something on the figure to adjust (an item
row, an arm, a figure in the outline) switches to Edit.

| Input | Camera mode | Edit mode |
|---|---|---|
| Tap on figure | Mark and centre the part (no inspector) | Select joint, show the inspector |
| Tap just beside a thin part (within a fingertip, 24 px; 12 px with a mouse) | Mark that part | Select that joint |
| Tap on empty space | Deselect | Deselect |
| One-finger drag | Orbit | **Only** the gizmo (no camera movement) |
| Two-finger pinch / drag | Zoom + pan | Zoom + rotate |
| Mouse left-drag | Orbit | Gizmo if grabbed, otherwise orbit |
| Mouse right-drag / wheel | Pan / zoom | Pan / zoom |
| Esc | Deselect | Deselect |

The joint list in the inspector gives precise selection on small screens. Gizmo handles are larger on
coarse pointers.

**Corner joint handle** (Phase 5.3). In Edit mode the selected joint's
rotation rings are drawn in a panel in the viewport's lower-right corner
(144 px on phones, raised above the floating toolbar; 176 px on desktop). The
body shows only the yellow marker. The panel turns with the camera, so a ring
turns the joint the same way it would on the body, and a needle shows the
bone. The handle is never hidden by the figure or too small to grab, and a
drag in the panel never moves the camera. Settings → View → "Joint handle: Corner /
On body" switches back to on-body rings (remembered on the device). Items and
the whole figure keep their on-body handles.

**Tap to centre** (Phase 5.3). A tapped body part or item becomes the centre
of the orbit. A tap on empty space deselects and re-centres on the figure.

**Taps that just miss** (post-roadmap review #2). On a phone a T-posed arm is
a few pixels thick. A tap that misses the body picks the joint whose bone
runs nearest it on screen, within a fingertip (24 px on touch screens, 12 px
with a mouse): a bone from a joint to its child belongs to that joint, as
its skin does (the upper arm is the shoulder). Extra arms and heads count.
Further away, the tap deselects as before (`engine/picking/nearPick.ts`).
The wheel zooms towards the cursor, and the camera never enters the body.

The canvas sets `touch-action: none` and the page sets
`overscroll-behavior: none` so browser scrolling/pull-to-refresh do not steal
gestures. Inspector sliders use `touch-action: pan-y` so a vertical swipe still scrolls
the sheet.

## Touch targets & safe areas

Icon buttons are 44×44px. Top bar and floating toolbar respect
`env(safe-area-inset-*)` (notches, home indicator); `viewport-fit=cover`.

## Framing

Framing (`engine/camera/framing.ts`, `engine/scene/CameraRig.tsx`) fits the
box of what is **drawn** (post-roadmap review #4): the posed bodies, what
they hold and free-standing items, its width across the view, so a raised
trishul or a child on the shoulders is never cut off. It runs on load, on
Reset view, the view buttons and scenes without a camera of their own, and
is fitted above the floating buttons at the bottom.

**Above an open sheet** (#1). A framed view nobody has moved is framed again
when a sheet opens or closes, for the space left above it: the whole figure
fits. A view the user has moved or zoomed keeps its scale (the field of view
follows the viewport's height) and is cropped round its centre. With a
sheet open the bottom bar drops its words, to stay low.

**Wide screens** (#9). From 1280 px the Inspector floats over the viewport,
so the canvas keeps its size and the figure does not jump when Edit mode
opens it; the viewport's buttons move clear of it.

## Light drawing (post-roadmap review #13)

Settings → View → **Light drawing**, saved on the device, for older or
slower phones: one pixel per screen pixel, no shadows, no reflections on
items, and the least hair and fur on every figure. Off unless chosen.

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

## Export on a phone (Phase 7)

- Settings → Export works the same on a phone. "Screen" means the
  viewport's drawing pixels (up to 2× the CSS size), so a ×1 image is as
  sharp as the display.
- The largest size is capped at what the phone's GPU can draw. The size
  line says when an image was made smaller.
- The first visit shows one hint beside the mode switch: how to switch to
  Edit and pose, and where the library is. It goes for good when dismissed,
  when the user switches to Edit, or when they open the library.

## The Gallery on a phone (Roadmap 2, Phase 8)

- The gallery is an ordinary scrolling page: one card per row, then the
  piece page with its image, buttons and story.
- *View in 3D* replaces the image with a taller (4:5) frame. The staged view
  widens its angle to keep the whole composition in the narrower frame. One
  finger walks around the piece, two fingers pan and zoom. Nothing can be
  edited there, so there is no mode switch.
- *Share* opens the phone's share sheet; a shared link opens straight on
  the piece, and chat apps show its preview image.
- The 3D view downloads only when asked (0.5–3.5 MB per piece today).
