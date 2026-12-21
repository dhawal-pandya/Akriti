import { getBodyModel } from '../../data/models/bodyModels';
import { useFigureStore } from '../../store/figureStore';

/** Model, licence and skeleton-mapping facts (collapsed by default). */
export function RigInfo() {
  const bodyModelId = useFigureStore((s) => s.bodyModelId);
  const status = useFigureStore((s) => s.modelStatus);
  const report = useFigureStore((s) => s.rigReport);
  const model = getBodyModel(bodyModelId);

  return (
    <details className="rounded-md border border-line" data-testid="rig-info">
      <summary className="cursor-pointer px-3 py-2 text-sm text-fg">Model &amp; rig</summary>
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 px-3 pb-3 text-xs text-fg-muted">
        <dt>Model</dt>
        <dd className="text-fg">{model?.name ?? '—'}</dd>
        <dt>Status</dt>
        <dd className="text-fg" data-testid="inspector-status">
          {status}
        </dd>
        <dt>Licence</dt>
        <dd>
          {model && (
            <a className="text-accent underline-offset-2 hover:underline" href={model.licence.url} target="_blank" rel="noreferrer">
              {model.licence.name}
            </a>
          )}
        </dd>
        <dt>Author</dt>
        <dd>
          {model && (
            <a className="text-accent underline-offset-2 hover:underline" href={model.licence.source} target="_blank" rel="noreferrer">
              {model.licence.author}
            </a>
          )}
        </dd>
        {report && (
          <>
            <dt>Bones in file</dt>
            <dd className="text-fg tabular-nums" data-testid="rig-total-bones">
              {report.totalBones}
            </dd>
            <dt>Mapped joints</dt>
            <dd className="text-fg tabular-nums" data-testid="rig-mapped-joints">
              {report.mapped.length}
            </dd>
            <dt>Missing required</dt>
            <dd className={report.missingRequired.length ? 'text-danger' : 'text-fg'} data-testid="rig-missing-required">
              {report.missingRequired.length ? report.missingRequired.join(', ') : 'none'}
            </dd>
          </>
        )}
      </dl>
    </details>
  );
}
