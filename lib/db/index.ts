import { drizzle } from 'drizzle-orm/node-postgres'
import { Pool } from 'pg'
import * as schema from './schema'

const globalForDb = globalThis as unknown as { pool?: Pool }

// Group 4: a deliberately small pool per function instance. Serverless
// platforms run many instances; the Supabase session pooler (200 clients on
// Nano/Micro) is the real ceiling, so each instance holds only a few
// connections with short idle/connection timeouts. Tune with DB_POOL_MAX.
function poolMax() {
  const parsed = Number(process.env.DB_POOL_MAX)
  return Number.isFinite(parsed) ? Math.min(10, Math.max(1, Math.round(parsed))) : 3
}

export const pool = globalForDb.pool ?? new Pool({
  connectionString: process.env.DATABASE_URL,
  max: poolMax(),
  idleTimeoutMillis: 10_000,
  connectionTimeoutMillis: 5_000,
  allowExitOnIdle: true,
})

if (process.env.NODE_ENV !== 'production') globalForDb.pool = pool

export const db = drizzle(pool, { schema })
