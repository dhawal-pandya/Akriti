/** Rounded sub-tabs under a library tab (as in Poses): one row, scrolls sideways when it does not fit. */
export function SubTabs<T extends string>({
  label,
  value,
  options,
  onChange,
  testIdPrefix,
}: {
  label: string;
  value: T;
  options: readonly { id: T; label: string }[];
  onChange: (id: T) => void;
  testIdPrefix: string;
}) {
  return (
    <div role="tablist" aria-label={label} className="flex shrink-0 gap-1 touch-pan-y overflow-x-auto border-b border-line px-3 py-2 [scrollbar-width:none]">
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          role="tab"
          aria-selected={value === o.id}
          data-testid={`${testIdPrefix}-${o.id}`}
          onClick={() => onChange(o.id)}
          className={`h-8 shrink-0 rounded-full px-3 text-xs font-medium ${value === o.id ? 'bg-accent text-accent-fg' : 'text-fg-muted hover:bg-surface-hover hover:text-fg'}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
