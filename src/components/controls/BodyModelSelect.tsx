import { BASE_BODY_GROUPS, baseBodyOf, chooseBaseBody, type BaseBody } from '../../features/figures/baseBodyActions';
import { useFigureStore } from '../../store/figureStore';

/** Test ids kept from the two-body picker: the man and the woman by their body's id. */
const TEST_ID: Partial<Record<BaseBody, string>> = { man: 'ubc-male', woman: 'ubc-female' };

/**
 * The figure's base body (Body → Type): Man, Woman, Vanara, Deva, Devi, an
 * animal (Phase 14: Horse, Lion…) or a serpent (Phase 16: Cobra), in those
 * groups. Part of the composition, so undoable and saved.
 */
export function BodyModelSelect({ testId = 'body-model' }: { testId?: string }) {
  const bodyModelId = useFigureStore((s) => s.bodyModelId);
  const current = useFigureStore((s) => baseBodyOf(s));
  return (
    <div role="radiogroup" aria-label="Base body" data-testid={testId} data-value={bodyModelId} data-base={current} className="space-y-2">
      {BASE_BODY_GROUPS.map((g) => (
        <div key={g.label} role="group" aria-label={g.label}>
          <p className="mb-1 text-[11px] text-fg-subtle">{g.label}</p>
          <div className="grid grid-cols-3 gap-1.5">
            {g.bodies.map((b) => {
              const on = b.id === current;
              return (
                <button
                  key={b.id}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  data-testid={`${testId}-${TEST_ID[b.id] ?? b.id}`}
                  title={b.hint}
                  onClick={() => !on && chooseBaseBody(b.id)}
                  className={`h-10 rounded-md border text-sm font-medium ${on ? 'border-accent bg-accent/10 text-fg' : 'border-line text-fg-muted hover:bg-surface-hover hover:text-fg'}`}
                >
                  {b.label}
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}
