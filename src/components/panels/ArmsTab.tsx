import { addArm, addArmPair, arrangeArms, limbLabel, MAX_EXTRA_ARMS, removeAllArms, removeArm, setArmVisible } from '../../features/figures/limbActions';
import { dressEveryArm } from '../../features/accessories/attachmentActions';
import { useFigureStore } from '../../store/figureStore';
import { useWorkspaceStore } from '../../store/workspaceStore';
import { Button } from '../common/Button';

/** Two (none extra) up to Ravana's twenty. */
const ARRANGEMENTS = [2, 4, 6, 8, 10, 20];

/** Additional arms: count, quick arrangements and the list of extra arms. */
export function ArmsTab() {
  const all = useFigureStore((s) => s.limbs);
  const limbs = all.filter((l) => l.template === 'arm');
  const selection = useWorkspaceStore((s) => s.selection);
  const select = useWorkspaceStore((s) => s.select);
  const total = 2 + limbs.length;
  const full = limbs.length >= MAX_EXTRA_ARMS;
  const selectedLimb = selection?.kind === 'joint' ? selection.limbId : undefined;

  return (
    <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain [scrollbar-gutter:stable] px-4 py-3 pb-[calc(1rem+env(safe-area-inset-bottom))]">
      <section className="space-y-2">
        <h3 className="text-xs font-medium uppercase tracking-wider text-fg-subtle">
          Arms <span data-testid="arm-count">{total}</span>
        </h3>
        <div className="flex gap-1.5" role="group" aria-label="Arm arrangement">
          {ARRANGEMENTS.map((n) => (
            <button
              key={n}
              type="button"
              data-testid={`arrange-${n}`}
              aria-pressed={total === n}
              onClick={() => arrangeArms(n)}
              title={n === 2 ? 'Remove all extra arms' : `${n} arms, fanned around the shoulders`}
              className={`h-9 min-w-11 flex-1 rounded-md border text-sm font-medium ${
                total === n ? 'border-accent bg-accent text-accent-fg' : 'border-line text-fg hover:bg-surface-hover'
              }`}
            >
              {n}
            </button>
          ))}
        </div>
        <p className="text-xs text-fg-subtle">Arrangements place arms in a symmetric fan; existing arms keep their poses.</p>
        <div className="flex flex-wrap gap-1.5">
          <Button data-testid="add-arm-pair" disabled={limbs.length + 2 > MAX_EXTRA_ARMS} onClick={addArmPair}>
            Add pair
          </Button>
          <Button data-testid="add-arm-L" disabled={full} onClick={() => addArm('L')}>
            Add left
          </Button>
          <Button data-testid="add-arm-R" disabled={full} onClick={() => addArm('R')}>
            Add right
          </Button>
          <Button data-testid="dress-every-arm" disabled={!limbs.length} onClick={dressEveryArm} title="Give every extra arm the armlets and bangles of the natural arm on its side">
            Dress like the natural arms
          </Button>
        </div>
      </section>

      <section className="space-y-1">
        <h3 className="text-xs font-medium uppercase tracking-wider text-fg-subtle">Extra arms</h3>
        {limbs.length === 0 ? (
          <p className="text-sm text-fg-muted" data-testid="no-extra-arms">
            None yet. Add a pair, or choose a number of arms above.
          </p>
        ) : (
          <ul className="space-y-0.5" data-testid="arm-list">
            {limbs.map((l, i) => (
              <li key={l.id} className={`flex items-center gap-1 rounded-md ${selectedLimb === l.id ? 'bg-surface-active' : ''}`}>
                <button
                  type="button"
                  data-testid={`arm-select-${i}`}
                  onClick={() => select({ kind: 'joint', jointId: `upperArm.${l.side}`, limbId: l.id })}
                  className={`h-9 flex-1 truncate rounded-md px-2 text-left text-sm hover:bg-surface-hover ${l.visible ? 'text-fg' : 'text-fg-subtle line-through'}`}
                >
                  {limbLabel(l, all)}
                </button>
                <button
                  type="button"
                  data-testid={`arm-visible-${i}`}
                  aria-pressed={l.visible}
                  onClick={() => setArmVisible(l.id, !l.visible)}
                  className="h-9 rounded-md px-2 text-xs text-fg-muted hover:bg-surface-hover"
                >
                  {l.visible ? 'Hide' : 'Show'}
                </button>
                <button
                  type="button"
                  data-testid={`arm-delete-${i}`}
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
        {limbs.length > 0 && (
          <Button variant="danger" data-testid="remove-all-arms" onClick={removeAllArms} className="mt-2">
            Remove all extra arms
          </Button>
        )}
      </section>
      <p className="text-xs leading-snug text-fg-subtle">
        Select an arm to place its shoulder (position, angle, length) and pose its joints — tap it on the figure or choose it here.
      </p>
    </div>
  );
}
