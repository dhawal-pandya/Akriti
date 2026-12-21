import { useId } from 'react';

interface AxisSliderProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  onChange: (value: number) => void;
  testId?: string;
}

/**
 * Range slider + numeric field for one value. The numeric field allows exact
 * entry and arrow-key nudging; ±1 buttons give fine control on touch screens.
 */
export function AxisSlider({ label, value, min, max, step = 1, unit = '°', onChange, testId }: AxisSliderProps) {
  const id = useId();
  const clamp = (v: number) => Math.min(max, Math.max(min, v));
  const display = Math.round(value * 100) / 100;
  return (
    <div className="space-y-1" data-testid={testId}>
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={id} className="truncate text-xs text-fg-muted">
          {label}
        </label>
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            aria-label={`Decrease ${label}`}
            className="h-7 w-7 rounded text-fg-muted hover:bg-surface-hover"
            onClick={() => onChange(clamp(value - step))}
          >
            −
          </button>
          <input
            type="number"
            aria-label={`${label} value`}
            className="h-7 w-16 rounded border border-line bg-surface-raised px-1 text-right text-xs tabular-nums text-fg"
            value={display}
            min={min}
            max={max}
            step={step}
            onChange={(e) => {
              const v = e.target.valueAsNumber;
              if (Number.isFinite(v)) onChange(clamp(v));
            }}
          />
          <span className="w-3 text-xs text-fg-subtle">{unit}</span>
          <button
            type="button"
            aria-label={`Increase ${label}`}
            className="h-7 w-7 rounded text-fg-muted hover:bg-surface-hover"
            onClick={() => onChange(clamp(value + step))}
          >
            +
          </button>
        </div>
      </div>
      <input
        id={id}
        type="range"
        className="ak-range w-full"
        min={min}
        max={max}
        step={step}
        value={clamp(value)}
        onChange={(e) => onChange(e.target.valueAsNumber)}
      />
    </div>
  );
}
