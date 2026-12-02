import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { env } from '../config/env.js';
import { seedDatabase } from './seed.js';

const { Client } = pg;
const __dirname = path.dirname(fileURLToPath(import.meta.url));

async function ensureDatabase() {
  const client = new Client({
    host: env.db.host,
    port: env.db.port,
    user: env.db.user,
    password: env.db.password,
    database: 'postgres',
  });
  await client.connect();
  try {
    const { rows } = await client.query('SELECT 1 FROM pg_database WHERE datname = $1', [env.db.name]);
    if (rows.length === 0) {
      const safeName = env.db.name.replace(/"/g, '""');
      await client.query(`CREATE DATABASE "${safeName}"`);
      console.log(`Database "${env.db.name}" created.`);
    } else {
      console.log(`Database "${env.db.name}" already exists.`);
    }
  } finally {
    await client.end();
  }
}

async function runSchema() {
  const schema = await fs.readFile(path.join(__dirname, 'schema.sql'), 'utf8');
  const client = new Client({
    host: env.db.host,
    port: env.db.port,
    user: env.db.user,
    password: env.db.password,
    database: env.db.name,
  });
  await client.connect();
  try {
    await client.query(schema);
    console.log('Schema applied successfully.');
  } finally {
    await client.end();
  }
}

async function main() {
  console.log(`Preparing PostgreSQL database "${env.db.name}" on ${env.db.host}:${env.db.port}...`);
  await ensureDatabase();
  await runSchema();
  await seedDatabase();
  console.log('\nDatabase setup complete.');
  process.exit(0);
}

main().catch((error) => {
  console.error('Database setup failed:', error);
  process.exit(1);
});
