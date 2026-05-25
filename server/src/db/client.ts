import pg from 'pg';
import { DataType, newDb } from 'pg-mem';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
import { env } from '../env.js';

function createPool() {
  if (env.DATABASE_URL === 'memory') {
    const db = newDb({ autoCreateForeignKeyIndices: true });
    db.public.registerFunction({
      name: 'gen_random_uuid',
      returns: DataType.uuid,
      implementation: randomUUID,
      impure: true,
    });
    db.registerExtension('pgcrypto', (schema) => {
      schema.registerFunction({
        name: 'gen_random_uuid',
        returns: DataType.uuid,
        implementation: randomUUID,
        impure: true,
      });
    });

    const currentDir = dirname(fileURLToPath(import.meta.url));
    const distSchemaPath = resolve(currentDir, 'schema.sql');
    const srcSchemaPath = resolve(currentDir, '../../src/db/schema.sql');
    const schemaSql = readFileSync(existsSync(distSchemaPath) ? distSchemaPath : srcSchemaPath, 'utf8');
    db.public.none(schemaSql);
    const adapter = db.adapters.createPg();
    return new adapter.Pool();
  }

  return new pg.Pool({
    connectionString: env.DATABASE_URL,
    max: 10,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 10000,
    ssl: env.NODE_ENV === 'production' ? { rejectUnauthorized: false } : undefined,
  });
}

export const pool = createPool() as pg.Pool;

export async function checkDbConnection() {
  const client = await pool.connect();
  try {
    await client.query('SELECT 1');
  } finally {
    client.release();
  }
}
