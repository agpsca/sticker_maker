'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { CheckCircle2, KeyRound, LoaderCircle, ScanQrCode, ShieldCheck, TriangleAlert } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { getSupabaseBrowser } from '@/lib/supabase/client';

interface Enrollment {
  factorId: string;
  qrCode: string;
  secret: string;
}

function qrSource(value: string): string {
  return value.startsWith('data:') ? value : `data:image/svg+xml;utf-8,${encodeURIComponent(value)}`;
}

export function MfaForm({ nextPath }: { nextPath: string }) {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [working, setWorking] = useState(false);
  const [verified, setVerified] = useState(false);
  const [factorId, setFactorId] = useState('');
  const [staleFactorIds, setStaleFactorIds] = useState<string[]>([]);
  const [enrollment, setEnrollment] = useState<Enrollment | null>(null);
  const [code, setCode] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    async function load() {
      const supabase = getSupabaseBrowser();
      const [factors, assurance] = await Promise.all([
        supabase.auth.mfa.listFactors(),
        supabase.auth.mfa.getAuthenticatorAssuranceLevel(),
      ]);
      if (!active) return;
      if (factors.error || assurance.error) {
        setError('Não foi possível consultar a verificação em duas etapas.');
      } else {
        const existing = factors.data.totp[0];
        setFactorId(existing?.id || '');
        setStaleFactorIds(factors.data.all.filter((factor) => factor.factor_type === 'totp' && factor.status === 'unverified').map((factor) => factor.id));
        setVerified(assurance.data.currentLevel === 'aal2');
      }
      setLoading(false);
    }
    void load();
    return () => { active = false; };
  }, []);

  async function beginEnrollment() {
    setWorking(true);
    setError('');
    try {
      const supabase = getSupabaseBrowser();
      for (const staleFactorId of staleFactorIds) {
        const { error: removalError } = await supabase.auth.mfa.unenroll({ factorId: staleFactorId });
        if (removalError) throw removalError;
      }
      const { data, error: enrollmentError } = await supabase.auth.mfa.enroll({
        factorType: 'totp',
        friendlyName: 'Sticker Maker',
        issuer: 'Sticker Maker',
      });
      if (enrollmentError) throw enrollmentError;
      setEnrollment({ factorId: data.id, qrCode: qrSource(data.totp.qr_code), secret: data.totp.secret });
      setFactorId(data.id);
      setStaleFactorIds([]);
    } catch {
      setError('Não foi possível iniciar a configuração. Tente novamente.');
    } finally {
      setWorking(false);
    }
  }

  async function verify(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!/^\d{6}$/.test(code)) {
      setError('Digite os seis números exibidos no aplicativo autenticador.');
      return;
    }
    setWorking(true);
    setError('');
    try {
      const { error: verificationError } = await getSupabaseBrowser().auth.mfa.challengeAndVerify({ factorId, code });
      if (verificationError) throw verificationError;
      setVerified(true);
      setEnrollment(null);
      router.replace(nextPath);
      router.refresh();
    } catch {
      setError('O código não foi aceito. Aguarde o próximo código e tente novamente.');
      setWorking(false);
    }
  }

  if (loading) {
    return <div className="flex items-center gap-2 text-sm text-muted-foreground"><LoaderCircle className="size-4 animate-spin" />Consultando a conta…</div>;
  }

  return (
    <Card className="w-full max-w-md">
      <CardHeader className="items-center text-center">
        <span className="flex size-12 items-center justify-center rounded-xl bg-primary/10 text-primary"><ShieldCheck className="size-6" /></span>
        <CardTitle className="text-2xl">Verificação em duas etapas</CardTitle>
        <CardDescription>O painel de moderação exige um código temporário além da senha.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        {verified ? (
          <Alert><CheckCircle2 className="text-primary" /><AlertTitle>Segundo fator confirmado</AlertTitle><AlertDescription>Esta sessão pode acessar as funções administrativas.</AlertDescription></Alert>
        ) : !factorId ? (
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">Use um aplicativo autenticador compatível com TOTP. A configuração começa ao gerar o QR code.</p>
            <Button className="w-full" type="button" size="lg" disabled={working} onClick={beginEnrollment}>
              {working ? <><LoaderCircle className="animate-spin" />Preparando…</> : <><ScanQrCode data-icon="inline-start" />Configurar aplicativo</>}
            </Button>
          </div>
        ) : (
          <form className="space-y-5" onSubmit={verify}>
            {enrollment && (
              <div className="space-y-4 rounded-xl border bg-white p-4 text-center text-black">
                {/* O QR code é gerado pelo Supabase para esta conta. */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img className="mx-auto size-52" src={enrollment.qrCode} alt="QR code para configurar o aplicativo autenticador" />
                <div className="space-y-1"><p className="text-xs text-black/70">Chave para configuração manual</p><code className="break-all text-xs font-semibold">{enrollment.secret}</code></div>
              </div>
            )}
            <div className="space-y-2">
              <Label htmlFor="mfa-code">Código de seis números</Label>
              <div className="relative"><KeyRound className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" /><Input className="pl-9 font-mono tracking-[0.35em]" id="mfa-code" type="text" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" minLength={6} maxLength={6} required value={code} disabled={working} onChange={(event) => setCode(event.target.value.replace(/\D/g, '').slice(0, 6))} /></div>
            </div>
            <Button className="w-full" type="submit" size="lg" disabled={working || !factorId}>
              {working ? <><LoaderCircle className="animate-spin" />Verificando…</> : 'Confirmar código'}
            </Button>
          </form>
        )}
        {error && <Alert variant="destructive"><TriangleAlert /><AlertTitle>Verificação indisponível</AlertTitle><AlertDescription>{error}</AlertDescription></Alert>}
      </CardContent>
    </Card>
  );
}
