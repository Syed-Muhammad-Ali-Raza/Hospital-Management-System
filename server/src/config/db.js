import pg from 'pg';
import { env } from './env.js';

const { Pool } = pg;

// Return DATE columns as plain YYYY-MM-DD strings to avoid timezone shifts.
pg.types.setTypeParser(1082, (value) => value);
// Return BIGINT (audit log ids) as numbers for JSON friendliness.
pg.types.setTypeParser(20, (value) => Number(value));

const base = env.databaseUrl
  ? {
      connectionString: env.databaseUrl,
      ssl: { rejectUnauthorized: false },
    }
  : {
      host: env.db.host,
      port: env.db.port,
      database: env.db.name,
      user: env.db.user,
      password: env.db.password,
    };

export const pool = new Pool({
  ...base,
  max: env.isVercel ? 5 : 20,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 10000,
});

pool.on('error', (error) => {
  console.error('Unexpected PostgreSQL pool error', error);
});

export const query = (text, params = []) => pool.query(text, params);

export async function withTransaction(callback) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await callback(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function closePool() {
  await pool.end();
}
