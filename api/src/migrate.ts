import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pool } from './database';
async function migrate() {
  try { await pool.query(await readFile(join(process.cwd(), 'schema.sql'), 'utf8')); }
  finally { await pool.end(); }
}
migrate().catch(error => { console.error(error.message); process.exitCode = 1; });
