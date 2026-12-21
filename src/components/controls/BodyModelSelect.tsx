import { BODY_MODELS } from '../../data/models/bodyModels';
import { switchBodyModel } from '../../features/accessories/attachmentActions';
import { useFigureStore } from '../../store/figureStore';

/** Body model picker (the figure's body is part of the composition, so it is undoable and saved; held items are refitted). */
export function BodyModelSelect({ id, testId, className = '' }: { id: string; testId: string; className?: string }) {
  const bodyModelId = useFigureStore((s) => s.bodyModelId);
  return (
    <>
      <label className="sr-only" htmlFor={id}>
        Body model
      </label>
      <select
        id={id}
        data-testid={testId}
        value={bodyModelId}
        onChange={(e) => switchBodyModel(e.target.value)}
        className={`h-9 rounded-md border border-line bg-surface-raised px-2 text-sm text-fg focus-visible:outline-2 focus-visible:outline-accent ${className}`}
      >
        {BODY_MODELS.map((m) => (
          <option key={m.id} value={m.id}>
            {m.name}
          </option>
        ))}
      </select>
    </>
  );
}
