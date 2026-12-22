# Phase 6.2 report — Simpler workspace & hand gestures

```text
PHASE: 6.2 — Simpler workspace & hand gestures
STATUS: COMPLETE

IMPLEMENTED:
- Every option stays, but the workspace shows only what is used all the time:
  - top bar: Akriti and the save status, undo, redo, theme, library and a
    Settings gear. The project name menu, the inspector button and the body
    picker are gone from it;
  - viewport toolbar: Reset camera and Views only. Grid, material and
    skeleton moved to Settings and Body.
- Camera / Edit is one round switch at the top-left of the viewport (📷 / ✋).
  The inspector belongs to Edit mode:
  - Camera mode never shows it; a tap on the figure only marks and centres
    the part;
  - switching to Edit opens it;
  - choosing something from a panel (an item, an arm, a figure) switches to
    Edit so it can be adjusted right away.
- Settings (⚙): a sheet on phones, a centred panel on wider screens.
  - Project: rename, save now, export / import a project, export / import a
    pose, the other projects (open, duplicate, delete), new project.
  - View: anatomical limits, joint handle placement and axes, skeleton,
    grid, hair detail, rig info.
  - Defaults: lighting and floor for new projects, and the mode Akriti
    opens in (LocalStorage `akriti.defaults`).
- Library tabs are Poses, Hands, Items, Body, Scene. Hands, Items and Body
  have rounded sub-tabs like the pose categories:
  - Body: Type (Masculine / Feminine as a two-button switch, body types,
    iconographic proportions), Shape (sliders, My bodies), Hair (style tiles
    or None, then the hair's settings and wind), Arms, Skin (Clay /
    Textured, skin colour);
  - Items: search across every kind, then On figure, Headwear, Ornaments,
    Weapons, Held. Hair is in Body;
  - Hands: the hand to work on, then Mudras, Hastas, Shapes, Fingers, My
    hands.
- Hastas: the 28 single-hand (asamyuta) hastas of the Abhinaya Darpana, from
  Pataka to Trishula, including Mayura (peacock), Suchi (pointing), Hamsasya,
  Alapadma and Mukula:
  - each is built the way the text defines it (Tripataka = Pataka with the
    ring finger bent, Ardhachandra = Pataka with the thumb out, and so on);
  - each gives some of its uses (viniyoga) and its sources, and notes where
    schools differ (Tamrachuda, Sandamsha);
  - fingertips that must meet (Mayura, Hamsasya, Kapittha, Katakamukha,
    Simhamukha, Bhramara, Sandamsha) are re-established on the actual hand.
    Mukula's five-tip bud is solved per body;
  - "Also raise the hand to show it" places the arm palm forward;
  - a basic Pointing shape was added, and the hastas also appear in the
    inspector's hand editor.
- Fingers panel: for any hand, with no wrist to select first: each finger's
  curl, *Each joint…* (base, middle and tip bend, sideways lean; for the
  thumb, across the palm), spread all, reset fingers.
- Dhyana fixed: the hands went into the belly and into each other. The arm
  placement was re-solved on each body's mesh with height-field penetration
  tests: the right hand rests over the left, palms up, about 4 cm apart, in
  front of the belly and above the legs, seated and standing.
- New figures start with Sand skin (natural scale). The skin slider starts
  there too.
- Extra arms: the cap closing the cut at the shoulder showed stripes from the
  whole texture atlas, and stood out of the back as a ball. It now samples
  one texel of the shoulder's own skin, and is flattened and set into the
  arm.

TESTS:
- Unit (Vitest): 36 files, 434 tests, all pass. New or changed:
  - hastas.test.ts: all 28 are present, described and sourced; derived
    hastas share their parent's fingers; fingertips meet on both bodies after
    the contact solve (1.2 cm for one finger, 1.5 cm side by side); Mukula's
    five tips gather within 3 cm, and no finger bends backwards;
  - mudras.contacts.test.ts: Dhyana seated and standing on both bodies:
    palms up, right over left, and less than 5 mm of penetration into the
    other hand and forearm, the belly or the legs;
  - skinColour.test.ts: the Sand default and undo back to it;
  - App.test.tsx, Phase2.test.tsx: the inspector is absent in Camera mode,
    the body switch is in Body → Type, limits are in Settings, and the
    project is renamed in Settings.
- End-to-end (Playwright, desktop and phone projects): 68 passed, 54
  skipped (each spec runs in only one of the two projects), 0 failed.
  - New phase62.spec.ts:
    - the top bar has no removed controls;
    - a Camera-mode tap selects without the inspector;
    - Edit opens it, and adding an item switches to Edit;
    - Settings → View, with Defaults applied to a new project and kept after
      a reload;
    - Body sub-tabs: hair None and undo, arms, Sand skin, textured;
    - Items sub-tabs without hair;
    - Hastas: Mayura on the right hand, per-joint finger sliders, Dhyana in
      front of the body;
    - phone: the settings sheet and a hasta by touch.
  - Existing specs now reach the moved controls through shared helpers
    (setMode, openInspector, openSettings, bodySection, addAsset,
    chooseBodyModel, projectName read from the top bar's
    `data-project-name`).
- Renders checked by eye: the 28 hastas (front and side) on the masculine
  body, and a sample on the feminine; Dhyana seated and standing on both
  bodies; six-armed figures from behind in textured mode.

HAPPY PATH (desktop and phone emulation):
- Toggle to Edit (✋) and pose an arm; the inspector appears. Back to 📷: it
  goes.
- Body → Hair: change the hairstyle. Hands → Hastas: apply Mayura, then bend
  one finger in Hands → Fingers.
- Easy seat + Dhyana: hands rest palm up, clear of the body.
- Settings: export the project, set the default lighting, start a new
  project with it.

WIN CONDITION: PASS
- Every control that was removed from the top bar and toolbar still exists,
  in Settings or Body, and works.
- The inspector never opens in Camera mode.
- The 28 hastas apply to any hand, and their fingertip contacts hold.
- Fingers are controllable per joint without selecting a wrist.
- Dhyana does not enter the body on either body, seated or standing.

KNOWN LIMITATIONS:
- Hasta shapes are checked by eye on the masculine body, plus a sample on the
  feminine; only the tip contacts and Mukula are measured.
- Mukula's tips gather to within 3 cm rather than touching, since the rig has
  no palm arch to bring the fingers together.
- Dhyana's right hand rests about 4 cm above the left (palm surface to palm
  surface), so the hands stack with a small gap rather than lying in full
  contact.
- The extra-arm shoulder cap is a flat, single-colour patch. It is a touch
  lighter than the back under some lights, and is not a seamless blend into
  the back skin.
- With WebGL unavailable there is no mode switch, so no inspector; Settings
  and the library still work.
- No real phone was measured (as in Phase 6).
- Existing saved projects keep their saved skin; there is no backwards
  compatibility work until the roadmap is finished (user decision).

ARCHITECTURAL DECISIONS:
- `select()` (panels) versus `pick()` (viewport taps) in the workspace store:
  one rule for "the inspector belongs to Edit mode".
- Defaults are a device preference (`store/preferences.ts`), never part of
  a project. `blankProject()` reads them.
- Hastas are ordinary mudra definitions (`group: 'hasta'`), so applying,
  mirroring, saving and contacts all reuse the Phase 4 / 5.3 machinery.

FILES / MODULES CHANGED:
- New:
  - components/dialogs/SettingsDialog.tsx;
  - components/dialogs/ProjectSection.tsx (from ProjectsDialog);
  - components/controls/SubTabs.tsx;
  - components/panels/FingersPanel.tsx;
  - store/preferences.ts;
  - data/mudras/hastas.ts and hastas.test.ts;
  - e2e/phase62.spec.ts.
- Changed:
  - layout: TopBar, ModeSwitch, ViewportControls; MaterialMenu removed;
  - panels: LibraryPanel, BodyTab, ItemsTab, MudrasTab, HandEditor,
    InspectorPanel, FigureInspector, PoseLibraryPanel, SoftItemControls;
  - controls: BodyModelSelect, SkinColourControl;
  - stores: workspaceStore, figureStore;
  - features: attachmentActions (`removeHair`, quiet add), handActions
    (`setHandJoint`), compositionActions, projectDocument;
  - data: mudras.ts (Dhyana, hastas, Pointing), skinTones.ts (Sand
    default), catalogue.ts (search by id);
  - engine: limbRig.ts (shoulder cap); FigureModel and SceneObjects use
    `pick`;
  - tests: e2e helpers and specs, unit tests;
  - docs: MOBILE_UX, ARCHITECTURE, DATA_MODEL, PHASES.

NEXT PHASE:
- Phase 6.5: action poses and starter scenes, including the gentle
  two-figure scenes (Ashirwad, embrace, playful couple, pranam, carrying a
  child).

RESUME INSTRUCTIONS:
- npm install; npm run dev; npx vitest run; npx playwright test.
- Read docs/PHASES.md (Phase 6.5 table) and start with the pose data schema
  for multi-figure starters.
```
