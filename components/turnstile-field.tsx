'use client';

import { Turnstile } from '@marsidev/react-turnstile';
import { ShieldCheck } from 'lucide-react';

import { TURNSTILE_SITE_KEY } from '@/lib/turnstile';

interface TurnstileFieldProps {
  action: 'login' | 'register' | 'recovery' | 'resend';
  onTokenChange: (token: string) => void;
}

export const turnstileConfigured = Boolean(TURNSTILE_SITE_KEY);

export function TurnstileField({ action, onTokenChange }: TurnstileFieldProps) {
  if (!TURNSTILE_SITE_KEY) return null;

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2 text-xs text-muted-foreground"><ShieldCheck className="size-3.5" />Verificação contra cadastros e acessos automatizados</div>
      <Turnstile
        siteKey={TURNSTILE_SITE_KEY}
        onSuccess={onTokenChange}
        onExpire={() => onTokenChange('')}
        onError={() => onTokenChange('')}
        options={{ action, appearance: 'interaction-only', size: 'flexible', theme: 'dark' }}
      />
    </div>
  );
}
