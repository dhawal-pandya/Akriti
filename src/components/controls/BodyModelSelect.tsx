import { BODY_MODELS } from '../../data/models/bodyModels';
import { switchBodyModel } from '../../features/accessories/attachmentActions';
import { useFigureStore } from '../../store/figureStore';

const LABEL: Record<string, string> = { 'ubc-male': '♂ Masculine', 'ubc-female': '♀ Feminine' };

/**
 * The figure's base body, masculine or feminine (Body → Type). Part of the
 * composition, so undoable and saved; held items are refitted.
 */
export function BodyModelSelect({ testId = 'body-model' }: { testId?: string }) {
  const bodyModelId = useFigureStore((s) => s.bodyModelId);
  return (
    <div role="radiogroup" aria-label="Base body" data-testid={testId} data-value={bodyModelId} className="grid grid-cols-2 gap-1.5">
      {BODY_MODELS.map((m) => {
        const on = m.id === bodyModelId;
        return (
          <button
            key={m.id}
            type="button"
            role="radio"
            aria-checked={on}
            data-testid={`${testId}-${m.id}`}
            title={m.name}
            onClick={() => !on && switchBodyModel(m.id)}
            className={`h-10 rounded-md border text-sm font-medium ${on ? 'border-accent bg-accent/10 text-fg' : 'border-line text-fg-muted hover:bg-surface-hover hover:text-fg'}`}
          >
            {LABEL[m.id] ?? m.name}
          </button>
        );
      })}
    </div>
  );
}
