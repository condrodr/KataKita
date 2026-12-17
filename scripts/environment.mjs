const productionHost = 'krzmtfpztdxwginvwfuk.supabase.co';

export function resolveEnvironment(env, target) {
  const production = target === 'production';
  const stage = production ? 'production' : target === 'preview' ? 'preview' : 'development';
  const url = (production ? env.VITE_SUPABASE_URL : env.DEV_SUPABASE_URL)?.trim();
  const key = (production
    ? env.VITE_SUPABASE_PUBLISHABLE_KEY || env.VITE_SUPABASE_ANON_KEY
    : env.DEV_SUPABASE_PUBLISHABLE_KEY)?.trim();
  if (!production && !url && !key) return { stage, url: '', key: '' };
  if (!url || !key) throw new Error('Konfigurasi Supabase belum lengkap untuk ' + stage);
  const endpoint = new URL(url);
  if (!/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(endpoint.origin) ||
      endpoint.href !== endpoint.origin + '/' ||
      (endpoint.hostname === productionHost) !== production)
    throw new Error('Proyek Supabase tidak sesuai dengan ' + stage);
  if (!key.startsWith('sb_publishable_')) {
    const payload = JSON.parse(Buffer.from(key.split('.')[1] || '', 'base64url').toString());
    if (payload.role !== 'anon' || payload.ref !== endpoint.hostname.split('.')[0])
      throw new Error('Gunakan publishable key atau anon key proyek yang sesuai.');
  }
  return { stage, url: endpoint.origin, key };
}
