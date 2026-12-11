import { createClient, type SupabaseClient } from '@supabase/supabase-js';

interface SupabaseConfig {
  url: string;
  secretKey: string;
  imageBucket: string;
  soundBucket: string;
  ownerHashSecret: string;
}

let client: SupabaseClient | undefined;
let cachedConfig: SupabaseConfig | undefined;

function required(value: string | undefined, name: string): string {
  const normalized = value?.trim();
  if (!normalized) throw new Error(`A variável de ambiente ${name} não foi configurada.`);
  return normalized;
}

export function getSupabaseConfig(): SupabaseConfig {
  if (cachedConfig) return cachedConfig;

  const ownerHashSecret = required(process.env.OWNER_HASH_SECRET || process.env.VISITOR_HASH_SECRET, 'OWNER_HASH_SECRET');
  if (ownerHashSecret.length < 32) {
    throw new Error('OWNER_HASH_SECRET precisa ter pelo menos 32 caracteres.');
  }

  cachedConfig = {
    url: required(process.env.NEXT_PUBLIC_SUPABASE_URL, 'NEXT_PUBLIC_SUPABASE_URL'),
    secretKey: required(
      process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY,
      'SUPABASE_SECRET_KEY',
    ),
    imageBucket: process.env.SUPABASE_IMAGE_BUCKET?.trim() || 'sticker-images',
    soundBucket: process.env.SUPABASE_SOUND_BUCKET?.trim() || 'sticker-sounds',
    ownerHashSecret,
  };

  return cachedConfig;
}

export function getSupabaseAdmin(): SupabaseClient {
  if (client) return client;
  const config = getSupabaseConfig();
  client = createClient(config.url, config.secretKey, {
    auth: {
      autoRefreshToken: false,
      detectSessionInUrl: false,
      persistSession: false,
    },
  });
  return client;
}
