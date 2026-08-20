import type { Config } from 'drizzle-kit'

export default {
  schema: './src/server/db/schema.ts',
  out: './drizzle',
  dialect: 'postgresql',
  dbCredentials: {
    url: process.env.DATABASE_URL ?? 'postgres://localhost:5433/trackr_dev',
  },
  // Fail loudly rather than quietly dropping a column on a mistyped rename.
  strict: true,
  verbose: true,
} satisfies Config
