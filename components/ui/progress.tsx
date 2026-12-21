'use client';

import * as React from 'react';
import { cn } from 'cn';

function Progress({ className, value = 0, ...props }: React.ComponentProps<'progress'>) {
  return (
    <progress
      data-slot="progress"
      className={cn(
        'h-1 w-full overflow-hidden rounded-full bg-muted text-primary [&::-moz-progress-bar]:bg-primary [&::-webkit-progress-bar]:bg-muted [&::-webkit-progress-value]:bg-primary',
        className,
      )}
      max={100}
      value={value}
      {...props}
    />
  );
}

export { Progress };
