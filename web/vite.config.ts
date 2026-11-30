import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseEnv } from 'node:util';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';

const rootDir = fileURLToPath(new URL('.', import.meta.url));
const repoRoot = fileURLToPath(new URL('..', import.meta.url));

const readLocalApiOrigin = (): string | undefined => {
  try {
    const parsed = parseEnv(readFileSync(path.join(repoRoot, 'env/local.env'), 'utf8'));
    return parsed.API_ORIGIN || undefined;
  } catch {
    return undefined;
  }
};

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, repoRoot, '');
  const apiOrigin = env.API_ORIGIN || readLocalApiOrigin() || 'http://localhost:3000';

  return {
    envDir: repoRoot,
    plugins: [react(), tailwindcss()],
    resolve: {
      alias: {
        '@': path.resolve(rootDir, 'src'),
      },
    },
    server: {
      port: 5173,
      proxy: {
        '/api': { target: apiOrigin, changeOrigin: false },
        '/docs': { target: apiOrigin, changeOrigin: false },
        '/openapi.json': { target: apiOrigin, changeOrigin: false },
        '/health': { target: apiOrigin, changeOrigin: false },
      },
    },
  };
});
