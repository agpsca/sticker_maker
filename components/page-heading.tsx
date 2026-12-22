import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

interface PageHeadingProps {
  eyebrow?: string;
  title: string;
  description?: string;
  action?: ReactNode;
  className?: string;
}

export function PageHeading({ eyebrow, title, description, action, className }: PageHeadingProps) {
  return (
    <header className={cn('grid gap-5 border-b border-border pb-6 sm:grid-cols-[1fr_auto] sm:items-end', className)}>
      <div className="space-y-3">
        {eyebrow && <p className="lab-kicker">{eyebrow}</p>}
        <h1 className="lab-display max-w-4xl">{title}</h1>
        {description && <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground sm:text-base">{description}</p>}
      </div>
      {action && <div className="w-full sm:w-auto">{action}</div>}
    </header>
  );
}
