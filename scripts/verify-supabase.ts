import { createClient } from '@supabase/supabase-js';

function required(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`Variável ausente: ${name}`);
  return value;
}

async function main() {
  const url = required('NEXT_PUBLIC_SUPABASE_URL');
  const publishableKey = required('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY');
  const secretKey = required('SUPABASE_SECRET_KEY');
  const imageBucket = process.env.SUPABASE_IMAGE_BUCKET?.trim() || 'sticker-images';
  const soundBucket = process.env.SUPABASE_SOUND_BUCKET?.trim() || 'sticker-sounds';
  const supabase = createClient(url, secretKey, {
    auth: { autoRefreshToken: false, detectSessionInUrl: false, persistSession: false },
  });

  const settingsResponse = await fetch(`${url}/auth/v1/settings`, {
    headers: { apikey: publishableKey },
  });
  if (!settingsResponse.ok) throw new Error(`Supabase Auth indisponível (${settingsResponse.status}).`);
  const settings = await settingsResponse.json() as { external?: { email?: boolean }; disable_signup?: boolean };
  if (!settings.external?.email) throw new Error('O provedor de e-mail do Supabase Auth está desativado.');

  const tables = ['stickers', 'profiles', 'user_roles'] as const;
  for (const table of tables) {
    const { count, error } = await supabase.from(table).select('*', { count: 'exact', head: true });
    if (error) throw new Error(`Tabela ${table}: ${error.message}`);
    console.log(`✓ ${table}: acessível (${count ?? 0} registros)`);
  }

  const { data: users, error: usersError } = await supabase.auth.admin.listUsers({ page: 1, perPage: 1 });
  if (usersError) throw new Error(`Supabase Auth Admin: ${usersError.message}`);
  console.log(`✓ Auth Admin: acessível (${users.total ?? users.users.length} usuários)`);
  console.log(`✓ Login por e-mail: ativo; cadastro público: ${settings.disable_signup ? 'desativado' : 'ativo'}`);

  const { data: buckets, error: bucketError } = await supabase.storage.listBuckets();
  if (bucketError) throw new Error(`Storage: ${bucketError.message}`);
  for (const name of [imageBucket, soundBucket]) {
    if (!buckets.some((bucket) => bucket.name === name)) throw new Error(`Bucket ausente: ${name}`);
    console.log(`✓ Bucket ${name}: acessível`);
  }

  const schemaResponse = await fetch(`${url}/rest/v1/`, {
    headers: {
      apikey: secretKey,
      Authorization: `Bearer ${secretKey}`,
      Accept: 'application/openapi+json',
    },
  });
  if (!schemaResponse.ok) throw new Error(`Esquema REST indisponível (${schemaResponse.status}).`);
  const schema = await schemaResponse.json() as { paths?: Record<string, unknown> };
  if (!schema.paths?.['/rpc/consume_rate_limit']) {
    throw new Error('A função consume_rate_limit não existe. Execute supabase/rate_limits.sql antes do deploy.');
  }
  console.log('✓ Rate limit persistente: instalado');
  console.log('Supabase e autenticação verificados sem alterar dados.');
}

main().catch((error) => {
  console.error(`Falha: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
});
