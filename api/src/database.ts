import { Pool } from 'pg';
import { existsSync } from 'node:fs';
if (existsSync('.env')) process.loadEnvFile('.env');
export const pool = new Pool({ connectionString: process.env.DATABASE_URL, connectionTimeoutMillis: 5000 });
