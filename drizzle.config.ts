import { defineConfig } from 'drizzle-kit';

for (const envFile of ['.env', 'env/local.env']) {
  try {
    process.loadEnvFile(envFile);
  } catch {
    // Env file missing — continue with next fallback or existing environment.
  }
}

export default defineConfig({
  dialect: 'postgresql',
  schema: './src/db/schema.ts',
  out: './drizzle',
  dbCredentials: { url: process.env.DATABASE_URL ?? '' },
});
