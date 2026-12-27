import type { ButtonHTMLAttributes } from 'react';
import { Icon, type IconName } from './Icon';

interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  icon: IconName;
  label: string;
  active?: boolean;
  /** A short word shown under the icon (the viewport bar, post-roadmap review #5). */
  caption?: string;
}

/** 44px minimum touch target; label doubles as tooltip and accessible name. */
export function IconButton({ icon, label, active, caption, className = '', ...rest }: IconButtonProps) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-pressed={active}
      className={`inline-flex ${caption ? 'h-12 min-w-14 flex-col gap-0.5 px-1.5' : 'h-11 w-11'} items-center justify-center rounded-md text-fg-muted transition-colors hover:bg-surface-hover hover:text-fg focus-visible:outline-2 focus-visible:outline-accent disabled:opacity-40 ${
        active ? 'bg-surface-active text-accent' : ''
      } ${className}`}
      {...rest}
    >
      <Icon name={icon} />
      {caption && <span className="text-[10px] leading-none font-medium">{caption}</span>}
    </button>
  );
}
