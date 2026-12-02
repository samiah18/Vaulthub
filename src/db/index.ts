import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema.ts';

declare global {
  var _postgresPool: Pool | undefined;
}

export const isCloudSqlConfigured = (): boolean => {
  return Boolean(
    process.env.DATABASE_URL?.trim() ||
    (process.env.SQL_HOST &&
      process.env.SQL_USER &&
      process.env.SQL_DB_NAME)
  );
};

export const createPool = (): Pool => {
  if (!global._postgresPool) {
    const databaseUrl = process.env.DATABASE_URL?.trim();

    if (databaseUrl) {
      const isLocalUrl =
        databaseUrl.includes('localhost') ||
        databaseUrl.includes('127.0.0.1') ||
        databaseUrl.includes('sslmode=disable');
      const useSsl =
        process.env.DATABASE_SSL === 'true' ||
        (process.env.DATABASE_SSL !== 'false' && !isLocalUrl);

      global._postgresPool = new Pool({
        connectionString: databaseUrl,
        ssl: useSsl ? { rejectUnauthorized: false } : undefined,
        max: 10,
        connectionTimeoutMillis: 15000,
      });
    } else {
      const useSsl = process.env.DATABASE_SSL === 'true';
      global._postgresPool = new Pool({
        host: process.env.SQL_HOST,
        port: Number(process.env.SQL_PORT || 5432),
        user: process.env.SQL_USER,
        password: process.env.SQL_PASSWORD,
        database: process.env.SQL_DB_NAME,
        ssl: useSsl ? { rejectUnauthorized: false } : undefined,
        max: 10,
        connectionTimeoutMillis: 15000,
      });
    }

    global._postgresPool.on('error', (err) => {
      console.error('Unexpected error on idle SQL pool client:', err);
    });
  }
  return global._postgresPool;
};

export const getDb = () => {
  const pool = createPool();
  return drizzle(pool, { schema });
};

export { schema };
