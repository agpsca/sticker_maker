import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

interface EmptyStateProps {
  icon: ReactNode;
  title: string;
  children: ReactNode;
  action?: ReactNode;
  className?: string;
}

export function EmptyState({ icon, title, children, action, className }: EmptyStateProps) {
  return (
    <div className={cn('grid min-h-56 place-items-center border border-dashed border-border bg-card p-6 text-center', className)}>
      <div className="max-w-sm space-y-3">
        <span className="mx-auto flex size-11 items-center justify-center rounded-full border border-border bg-muted text-primary">{icon}</span>
        <h3 className="font-heading text-lg font-semibold">{title}</h3>
        <div className="text-sm leading-relaxed text-muted-foreground">{children}</div>
        {action && <div className="pt-2">{action}</div>}
      </div>
    </div>
  );
}
