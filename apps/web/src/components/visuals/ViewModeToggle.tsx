import type { ComponentType } from 'react';

import { cn } from '@/lib/utils';

export interface ViewModeOption<T extends string> {
  readonly value: T;
  readonly label: string;
  readonly shortLabel?: string;
  readonly ariaLabel?: string;
  readonly testId?: string;
  readonly icon?: ComponentType<{ readonly className?: string }>;
}

export function ViewModeToggle<T extends string>({
  value,
  options,
  onChange,
  ariaLabel,
  className,
}: {
  readonly value: T;
  readonly options: readonly ViewModeOption<T>[];
  readonly onChange: (next: T) => void;
  readonly ariaLabel: string;
  readonly className?: string;
}) {
  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className={cn(
        'inline-flex shrink-0 items-center rounded-md border border-border bg-surface-deep p-0.5',
        className,
      )}
    >
      {options.map((opt) => {
        const Icon = opt.icon;
        const active = value === opt.value;
        return (
          <button
            key={opt.value}
            type="button"
            data-testid={opt.testId}
            aria-label={opt.ariaLabel ?? opt.label}
            aria-pressed={active}
            onClick={() => {
              onChange(opt.value);
            }}
            className={cn(
              'inline-flex h-8 cursor-pointer items-center gap-1.5 rounded px-2.5 text-xs font-semibold transition-colors',
              active
                ? 'bg-primary text-primary-foreground shadow-sm'
                : 'text-muted-foreground hover:text-foreground',
            )}
          >
            {Icon ? <Icon className="h-3.5 w-3.5 shrink-0" /> : null}
            {opt.shortLabel ? (
              <>
                <span className="hidden sm:inline">{opt.label}</span>
                <span className="sm:hidden">{opt.shortLabel}</span>
              </>
            ) : (
              <span>{opt.label}</span>
            )}
          </button>
        );
      })}
    </div>
  );
}
