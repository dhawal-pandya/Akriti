import { addHead, arrangeHeads, HEAD_LAYOUTS, limbLabel, MAX_EXTRA_HEADS, removeAllHeads, removeArm, setArmVisible, type HeadLayout } from '../../features/figures/limbActions';
import { dressEveryHead } from '../../features/accessories/attachmentActions';
import { useFigureStore } from '../../store/figureStore';
import { useWorkspaceStore } from '../../store/workspaceStore';
import { Button } from '../common/Button';
import { useState } from 'react';

const heading = 'text-xs font-medium uppercase tracking-wider text-fg-subtle';

/** Ready counts, with the figures they are known for. */
const COUNTS: { n: number; hint: string }[] = [
  { n: 1, hint: 'The body’s own head only' },
  { n: 3, hint: 'Dattatreya' },
  { n: 4, hint: 'Brahma' },
  { n: 5, hint: 'Panchamukha forms' },
  { n: 6, hint: 'Kartikeya (Shanmukha)' },
  { n: 10, hint: 'Ravana (Dashagriva)' },
];

const LAYOUT_LABEL: Record<HeadLayout, { label: string; hint: string }> = {
  row: { label: 'Row', hint: 'Side by side on the shoulders, the outer ones lower and turned out (Ravana)' },
  tiers: { label: 'Tiers', hint: 'A row beside the head and the rest in a row above it' },
  around: { label: 'Around', hint: 'Facing outward round the head (Brahma, Kartikeya)' },
};

/** Additional heads (Roadmap 2, Phase 11): count, layout and the list of extra heads. */
export function HeadsTab() {
  const all = useFigureStore((s) => s.limbs);
  const heads = all.filter((l) => l.template === 'head');
  const selection = useWorkspaceStore((s) => s.selection);
  const select = useWorkspaceStore((s) => s.select);
  const [layout, setLayout] = useState<HeadLayout>('row');
  const total = 1 + heads.length;
  const full = heads.length >= MAX_EXTRA_HEADS;
  const selectedLimb = selection?.kind === 'joint' ? selection.limbId : undefined;

  return (
    <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain [scrollbar-gutter:stable] px-4 py-3 pb-[calc(1rem+env(safe-area-inset-bottom))]" data-testid="heads-tab">
      <section className="space-y-2">
        <h3 className={heading}>
          Heads <span data-testid="head-count">{total}</span>
        </h3>
        <div className="flex gap-1.5" role="group" aria-label="Head layout">
          {HEAD_LAYOUTS.map((l) => (
            <button
              key={l}
              type="button"
              data-testid={`head-layout-${l}`}
              aria-pressed={layout === l}
              title={LAYOUT_LABEL[l].hint}
              onClick={() => {
                setLayout(l);
                if (heads.length) arrangeHeads(l, total);
              }}
              className={`h-9 flex-1 rounded-md border text-sm font-medium ${layout === l ? 'border-accent bg-accent text-accent-fg' : 'border-line text-fg hover:bg-surface-hover'}`}
            >
              {LAYOUT_LABEL[l].label}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-6 gap-1.5" role="group" aria-label="Number of heads">
          {COUNTS.map(({ n, hint }) => (
            <button
              key={n}
              type="button"
              data-testid={`arrange-heads-${n}`}
              aria-pressed={total === n}
              onClick={() => (n === 1 ? removeAllHeads() : arrangeHeads(layout, n))}
              title={hint}
              className={`h-9 rounded-md border text-sm font-medium ${total === n ? 'border-accent bg-accent text-accent-fg' : 'border-line text-fg hover:bg-surface-hover'}`}
            >
              {n}
            </button>
          ))}
        </div>
        <p className="text-xs text-fg-subtle">Each head has its own neck, turn, crown and earrings, and takes the figure’s face and expression.</p>
        <div className="flex flex-wrap gap-1.5">
          <Button data-testid="add-head-L" disabled={full} onClick={() => addHead('L')}>
            Add left
          </Button>
          <Button data-testid="add-head-R" disabled={full} onClick={() => addHead('R')}>
            Add right
          </Button>
          <Button data-testid="dress-every-head" disabled={!heads.length} onClick={dressEveryHead} title="Give every extra head the hair, crown and earrings of the body’s own head">
            Dress like the first
          </Button>
        </div>
      </section>

      <section className="space-y-1">
        <h3 className={heading}>Extra heads</h3>
        {heads.length === 0 ? (
          <p className="text-sm text-fg-muted" data-testid="no-extra-heads">
            None yet. Choose a number above, or add one on a side.
          </p>
        ) : (
          <ul className="space-y-0.5" data-testid="head-list">
            {heads.map((l, i) => (
              <li key={l.id} className={`flex items-center gap-1 rounded-md ${selectedLimb === l.id ? 'bg-surface-active' : ''}`}>
                <button
                  type="button"
                  data-testid={`head-select-${i}`}
                  onClick={() => select({ kind: 'joint', jointId: 'neck', limbId: l.id })}
                  className={`h-9 flex-1 truncate rounded-md px-2 text-left text-sm hover:bg-surface-hover ${l.visible ? 'text-fg' : 'text-fg-subtle line-through'}`}
                >
                  {limbLabel(l, all)}
                </button>
                <button
                  type="button"
                  data-testid={`head-visible-${i}`}
                  aria-pressed={l.visible}
                  onClick={() => setArmVisible(l.id, !l.visible)}
                  className="h-9 rounded-md px-2 text-xs text-fg-muted hover:bg-surface-hover"
                >
                  {l.visible ? 'Hide' : 'Show'}
                </button>
                <button
                  type="button"
                  data-testid={`head-delete-${i}`}
                  aria-label={`Remove ${limbLabel(l, all)}`}
                  onClick={() => removeArm(l.id)}
                  className="h-9 rounded-md px-2 text-xs text-danger hover:bg-surface-hover"
                >
                  Remove
                </button>
              </li>
            ))}
          </ul>
        )}
        {heads.length > 0 && (
          <Button variant="danger" data-testid="remove-all-heads" onClick={removeAllHeads} className="mt-2">
            Remove all extra heads
          </Button>
        )}
      </section>
      <p className="text-xs leading-snug text-fg-subtle">Select a head to place its neck (position, turn, size) and turn it — tap it on the figure or choose it here.</p>
    </div>
  );
}
