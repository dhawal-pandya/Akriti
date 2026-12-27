import { useState } from 'react';
import { currentImageDimensions, exportImage, exportModel } from '../../features/export/exportActions';
import { IMAGE_SHAPES, IMAGE_SIZES, useExportSettings } from '../../features/export/exportSettings';
import { Segmented } from '../controls/Segmented';

const HEAD = 'text-xs font-semibold uppercase tracking-wide text-fg-subtle';
const HINT = 'text-xs text-fg-subtle';
const BUTTON = 'h-10 w-full rounded-md bg-accent px-4 text-sm font-semibold text-accent-fg disabled:opacity-50';

/**
 * Settings → Export: the view as a PNG (size, shape, background), and the
 * composition as a 3D model. The settings are remembered on this device.
 */
export function ExportSection() {
  const settings = useExportSettings((s) => s.settings);
  const set = useExportSettings((s) => s.set);
  const [working, setWorking] = useState<null | 'image' | 'model'>(null);
  const dims = currentImageDimensions();

  const run = async (kind: 'image' | 'model') => {
    setWorking(kind);
    try {
      await (kind === 'image' ? exportImage() : exportModel());
    } finally {
      setWorking(null);
    }
  };

  return (
    <div className="space-y-5" data-testid="settings-export">
      <section className="space-y-3">
        <h3 className={HEAD}>Image</h3>
        <div className="space-y-1.5">
          <span className="text-sm text-fg">Size</span>
          <Segmented
            label="Image size"
            value={settings.size}
            onChange={(v) => set('size', v)}
            className="flex w-full flex-wrap"
            options={IMAGE_SIZES.map((s) => ({ value: s.id, label: s.label, testId: `export-size-${s.id}` }))}
          />
        </div>
        <div className="space-y-1.5">
          <span className="text-sm text-fg">Shape</span>
          <Segmented
            label="Image shape"
            value={settings.shape}
            onChange={(v) => set('shape', v)}
            className="flex w-full flex-wrap"
            options={IMAGE_SHAPES.map((s) => ({ value: s.id, label: s.label, testId: `export-shape-${s.id}` }))}
          />
        </div>
        <div className="space-y-1.5">
          <span className="block text-sm text-fg">Background</span>
          <Segmented
            label="Image background"
            value={settings.background}
            onChange={(v) => set('background', v)}
            options={[
              { value: 'scene', label: 'As shown', testId: 'export-background-scene' },
              { value: 'transparent', label: 'Transparent', testId: 'export-background-transparent' },
            ]}
          />
        </div>
        {settings.background === 'transparent' && (
          <label className="flex items-center justify-between gap-3 text-sm text-fg">
            <span>Keep floor shadows</span>
            <input
              type="checkbox"
              data-testid="export-shadows"
              className="h-5 w-5 shrink-0 accent-[var(--ak-accent)]"
              checked={settings.shadows}
              onChange={(e) => set('shadows', e.target.checked)}
            />
          </label>
        )}
        <p className={HINT} data-testid="export-dimensions">
          {dims ? `${dims.width} × ${dims.height} pixels${dims.reduced ? ' (the largest this device can draw)' : ''}. ` : ''}
          Grid, guides, handles and selection marks are left out. A different shape keeps everything you see and adds room around it.
        </p>
        <button type="button" className={BUTTON} data-testid="export-image" disabled={working !== null || !dims} onClick={() => void run('image')}>
          {working === 'image' ? 'Saving image…' : 'Save image (PNG)'}
        </button>
      </section>

      <section className="space-y-3 border-t border-line pt-4">
        <h3 className={HEAD}>3D model</h3>
        <Segmented
          label="3D model"
          value={settings.model}
          onChange={(v) => set('model', v)}
          options={[
            { value: 'posed', label: 'As posed', testId: 'export-model-posed' },
            { value: 'rigged', label: 'Rigged', testId: 'export-model-rigged' },
          ]}
        />
        <p className={HINT} data-testid="export-model-hint">
          {settings.model === 'rigged'
            ? 'A GLB file with each figure’s skeleton, posed as shown, to pose again in Blender or another 3D program. Body, fitted cloth and extra arms bend with the bones; items, hair and hanging cloth follow the bone they hang from, as they are now.'
            : 'A GLB file of the composition as posed: every figure with its extra arms, hair and items, for Blender or any glTF viewer. The figures are saved as fixed shapes, without their skeletons.'}
        </p>
        <button type="button" className={BUTTON} data-testid="export-model" disabled={working !== null || !dims} onClick={() => void run('model')}>
          {working === 'model' ? 'Saving model…' : 'Save 3D model (GLB)'}
        </button>
      </section>

      <p className={`${HINT} border-t border-line pt-4`}>The project file (to open again in Akriti) and the pose are under Project.</p>
    </div>
  );
}
