// A Sitekey identifica publicamente o widget e é enviada ao navegador.
// A Secret key permanece somente no Supabase Auth.
export const TURNSTILE_SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY?.trim()
  || '0x4AAAAAAG6qAv4uOMq3hc4R';
