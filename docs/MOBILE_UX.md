# Akriti — Mobile-first UX

## Layout

### Desktop (≥ 768px)

```
┌──────────────────────────────────────────────────────────────────┐
│ Akriti  आकृति · figure studio     [Model ▾] [☀] [Inspector]     │  top bar
├───────────────────────────────────────────────┬──────────────────┤
│ (Phase 1+: left library drawer)               │ Rig inspector    │
│                                               │ (right sidebar,  │
│                  3D viewport                  │  toggleable)     │
│                                               │                  │
│          [⟲ camera] [skeleton] [grid] [mat]   │                  │
└───────────────────────────────────────────────┴──────────────────┘
```

### Mobile (< 768px)

```
┌──────────────────────────┐
│ Akriti   [Model▾][☀][≡]  │  compact top bar
├──────────────────────────┤
│                          │
│       3D viewport        │  dominant, full-bleed
│   (figure auto-framed    │
│    to fit portrait)      │
│                          │
│  [⟲][skel][grid][mat]    │  floating, thumb-reachable
├──────────────────────────┤
│ ▔▔ Inspector sheet ▔▔▔▔  │  bottom sheet, ≤ 60% height, when opened
└──────────────────────────┘
```

Planned for later phases: Camera/Edit mode switch as a floating control,
undo/redo always visible in the top bar, a searchable asset drawer.

## Gestures (current)

| Input | Action |
|---|---|
| Mouse left-drag | Orbit |
| Mouse right-drag | Pan |
| Wheel / middle-drag | Zoom |
| One-finger drag | Orbit |
| Two-finger pinch / drag | Zoom + pan |

The canvas sets `touch-action: none` and the page sets
`overscroll-behavior: none` so browser scrolling/pull-to-refresh do not steal
gestures. Phase 1 adds an explicit **Camera / Edit** mode so joint dragging
and camera gestures never compete.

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
