import type { ButtonHTMLAttributes } from 'react';

type Variant = 'default' | 'primary' | 'danger';

/** Small text button used in panels and dialogs. */
export function Button({ variant = 'default', className = '', ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  const tone =
    variant === 'primary'
      ? 'border-accent bg-accent text-accent-fg hover:opacity-90'
      : variant === 'danger'
        ? 'border-line text-danger hover:bg-surface-hover'
        : 'border-line text-fg hover:bg-surface-hover';
  return (
    <button
      type="button"
      className={`inline-flex h-9 items-center justify-center gap-1.5 rounded-md border px-3 text-xs font-medium focus-visible:outline-2 focus-visible:outline-accent disabled:opacity-40 ${tone} ${className}`}
      {...rest}
    />
  );
}
