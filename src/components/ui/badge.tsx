import * as React from 'react';
import { cn } from '@/lib/utils';

type BadgeTone = 'default' | 'secondary' | 'destructive' | 'outline' | 'success' | 'warning';

const toneStyles: Record<BadgeTone, string> = {
  default: 'border-transparent bg-primary text-primary-foreground',
  secondary: 'border-transparent bg-secondary text-secondary-foreground',
  destructive: 'border-transparent bg-rose-600 text-white',
  outline: 'border-border text-foreground bg-background',
  success: 'border-emerald-300 bg-emerald-50 text-emerald-800',
  warning: 'border-amber-300 bg-amber-50 text-amber-800',
};

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: BadgeTone;
}

export function Badge({ className, variant = 'default', ...props }: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold transition-colors',
        toneStyles[variant],
        className
      )}
      {...props}
    />
  );
}
