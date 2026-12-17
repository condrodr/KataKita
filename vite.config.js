import { defineConfig, loadEnv } from 'vite';
import { resolveEnvironment } from './scripts/environment.mjs';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode, command }) => ({
  plugins: [react()],
  envPrefix: 'KATAKITA_PUBLIC_',
  define: {
    'import.meta.env.KATAKITA': JSON.stringify(resolveEnvironment(
      loadEnv(command === 'build' && process.env.VERCEL_ENV ? mode : 'development',
        process.cwd(), ['VITE_', 'DEV_SUPABASE_']),
      command === 'build' ? process.env.VERCEL_ENV : 'development'
    )),
  },
}));
