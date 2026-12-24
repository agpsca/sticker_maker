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
  const settings = await settingsResponse.json() as { external?: { email?: boolean }; disable_signup?: boolean; mailer_autoconfirm?: boolean };
  if (!settings.external?.email) throw new Error('O provedor de e-mail do Supabase Auth está desativado.');
  if (settings.disable_signup) throw new Error('O cadastro público está desativado no Supabase Auth.');
  if (settings.mailer_autoconfirm) throw new Error('A confirmação de e-mail está desativada no Supabase Auth.');

  const tables = [
    'stickers',
    'profiles',
    'user_roles',
    'terms_acceptances',
    'sticker_reports',
    'moderation_jobs',
    'moderation_results',
    'moderation_usage_monthly',
    'sticker_activity_logs',
    'account_media_cleanup',
  ] as const;
  for (const table of tables) {
    const { count, error } = await supabase.from(table).select('*', { count: 'exact', head: true });
    if (error) throw new Error(`Tabela ${table}: ${error.message}`);
    console.log(`✓ ${table}: acessível (${count ?? 0} registros)`);
  }

  const { data: users, error: usersError } = await supabase.auth.admin.listUsers({ page: 1, perPage: 1 });
  if (usersError) throw new Error(`Supabase Auth Admin: ${usersError.message}`);
  console.log(`✓ Auth Admin: acessível (${users.total ?? users.users.length} usuários)`);
  const { data: adminRoles, error: adminRoleError } = await supabase.from('user_roles').select('user_id').eq('role', 'admin');
  if (adminRoleError) throw new Error(`Papéis administrativos: ${adminRoleError.message}`);
  let administratorsWithMfa = 0;
  for (const role of adminRoles || []) {
    const { data: factors, error: factorsError } = await supabase.auth.admin.mfa.listFactors({ userId: role.user_id });
    if (factorsError) throw new Error(`MFA administrativo: ${factorsError.message}`);
    if (factors.factors.some((factor) => factor.status === 'verified')) administratorsWithMfa += 1;
  }
  if (adminRoles?.length && administratorsWithMfa !== adminRoles.length) {
    throw new Error('Existe uma conta administrativa sem MFA verificado.');
  }
  console.log(`✓ MFA administrativo: ${administratorsWithMfa}/${adminRoles?.length || 0} contas protegidas`);
  console.log(`✓ Login por e-mail: ativo; cadastro público: ${settings.disable_signup ? 'desativado' : 'ativo'}`);

  const { data: buckets, error: bucketError } = await supabase.storage.listBuckets();
  if (bucketError) throw new Error(`Storage: ${bucketError.message}`);
  const bucketExpectations = [
    { name: imageBucket, mime: 'image/webp', maximum: 512_000 },
    { name: soundBucket, mime: 'audio/ogg', maximum: 1_048_576 },
  ];
  for (const expected of bucketExpectations) {
    const bucket = buckets.find((item) => item.name === expected.name);
    if (!bucket) throw new Error(`Bucket ausente: ${expected.name}`);
    if (bucket.public) throw new Error(`O bucket ${expected.name} ainda está público. Execute supabase/storage.sql.`);
    if (Number(bucket.file_size_limit) !== expected.maximum) throw new Error(`Limite incorreto no bucket ${expected.name}.`);
    if (!bucket.allowed_mime_types?.includes(expected.mime)) throw new Error(`MIME obrigatório ausente no bucket ${expected.name}.`);
    console.log(`✓ Bucket ${expected.name}: privado e limitado`);
  }

  const publicClient = createClient(url, publishableKey, {
    auth: { autoRefreshToken: false, detectSessionInUrl: false, persistSession: false },
  });
  const { data: publicStickers, error: publicStickerError } = await publicClient.from('stickers').select('status');
  if (publicStickerError) throw new Error(`Leitura pública de stickers: ${publicStickerError.message}`);
  if (publicStickers.some((sticker) => sticker.status !== 'approved')) {
    throw new Error('A política pública expôs uma figurinha não aprovada.');
  }
  for (const protectedTable of [
    'profiles',
    'user_roles',
    'api_rate_limits',
    'terms_acceptances',
    'sticker_reports',
    'moderation_jobs',
    'moderation_results',
    'moderation_usage_monthly',
    'sticker_activity_logs',
    'account_media_cleanup',
  ]) {
    const { error } = await publicClient.from(protectedTable).select('*').limit(1);
    if (!error) throw new Error(`A tabela ${protectedTable} está acessível com a chave pública.`);
  }
  console.log('✓ RLS público: somente stickers aprovados');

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
  if (!schema.paths?.['/rpc/delete_sticker_account']) {
    throw new Error('Execute supabase/account_deletion.sql antes do deploy.');
  }
  const moderationRpcs = [
    '/rpc/create_sticker_report',
    '/rpc/claim_moderation_jobs',
    '/rpc/complete_moderation_job',
    '/rpc/consume_moderation_monthly_quota',
    '/rpc/cleanup_expired_sticker_activity_logs',
  ];
  for (const rpc of moderationRpcs) {
    if (!schema.paths?.[rpc]) throw new Error(`A função ${rpc.slice('/rpc/'.length)} não existe. Execute as migrações de moderação.`);
  }
  console.log('✓ Denúncias, fila de moderação e logs de 24 horas: instalados');
  if (!schema.paths?.['/rpc/complete_google_signup']) throw new Error('Reaplique supabase/signup.sql antes de habilitar o Google.');
  if (!schema.paths?.['/rpc/signup_profile_trigger_installed']) {
    throw new Error('O trigger de cadastro não existe. Execute supabase/signup.sql antes de habilitar cadastros.');
  }
  const { data: signupTrigger, error: signupTriggerError } = await supabase.rpc('signup_profile_trigger_installed');
  if (signupTriggerError || signupTrigger !== true) throw new Error('O trigger de perfil do cadastro não está ativo.');
  console.log('✓ Cadastro: perfil automático instalado');
  console.log('Supabase e autenticação verificados sem alterar dados.');
}

main().catch((error) => {
  console.error(`Falha: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
});
