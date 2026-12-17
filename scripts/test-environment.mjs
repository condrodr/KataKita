import assert from 'node:assert/strict';
import { resolveEnvironment } from './environment.mjs';

const prod = 'https://krzmtfpztdxwginvwfuk.supabase.co';
const dev = 'https://exampledev.supabase.co';
const env = {
  VITE_SUPABASE_URL: prod, VITE_SUPABASE_ANON_KEY: 'sb_publishable_fixtureprod',
  DEV_SUPABASE_URL: dev, DEV_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_fixturedev'
};
for (const stage of [undefined,'development','preview']) {
  assert.equal(resolveEnvironment(env,stage).url, dev);
  assert.throws(() => resolveEnvironment({...env,DEV_SUPABASE_URL:prod},stage));
  assert.throws(() => resolveEnvironment({...env,DEV_SUPABASE_URL:''},stage));
  assert.equal(resolveEnvironment({VITE_SUPABASE_URL:prod},stage).url,'');
}
assert.equal(resolveEnvironment(env,'production').url,prod);
assert.throws(() => resolveEnvironment({...env,VITE_SUPABASE_URL:dev},'production'));
assert.throws(() => resolveEnvironment({},'production'));
console.log('PASS: development, preview, production and offline isolation');
