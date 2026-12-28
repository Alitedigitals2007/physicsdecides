import { neon } from '@neondatabase/serverless';
import { drizzle } from 'drizzle-orm/neon-http';
import type { NeonHttpDatabase } from 'drizzle-orm/neon-http';
import * as schema from '../db/schema';

let sqlInstance: ReturnType<typeof neon> | null = null;
let dbInstance: NeonHttpDatabase<typeof schema> | null = null;

export function getSql() {
  if (!process.env.DATABASE_URL) {
    throw new Error('DATABASE_URL environment variable is required');
  }
  if (!sqlInstance) {
    sqlInstance = neon(process.env.DATABASE_URL);
  }
  return sqlInstance;
}

export function getDb() {
  if (!dbInstance) {
    dbInstance = drizzle(getSql(), { schema }) as NeonHttpDatabase<typeof schema>;
  }
  return dbInstance;
}

const sqlProxy = new Proxy({} as ReturnType<typeof neon>, {
  get(_target, prop) {
    if (prop === 'then') return undefined;
    return (getSql() as any)[prop];
  },
});

const dbProxy = new Proxy({} as NeonHttpDatabase<typeof schema>, {
  get(_target, prop) {
    if (prop === 'then') return undefined;
    return (getDb() as any)[prop];
  },
});

export { sqlProxy as sql, dbProxy as db };
