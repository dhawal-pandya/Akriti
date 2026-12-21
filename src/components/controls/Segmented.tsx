interface SegmentedProps<T extends string> {
  label: string;
  value: T;
  options: { value: T; label: string; testId?: string }[];
  onChange: (value: T) => void;
  className?: string;
}

/** Compact segmented control (radio group semantics). */
export function Segmented<T extends string>({ label, value, options, onChange, className = '' }: SegmentedProps<T>) {
  return (
    <div role="radiogroup" aria-label={label} className={`inline-flex rounded-md border border-line bg-surface-raised p-0.5 ${className}`}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          data-testid={o.testId}
          onClick={() => onChange(o.value)}
          className={`h-8 min-w-14 rounded px-3 text-xs font-medium transition-colors ${
            value === o.value ? 'bg-accent text-accent-fg' : 'text-fg-muted hover:text-fg'
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
