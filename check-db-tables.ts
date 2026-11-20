
import 'dotenv/config';
import { Pool } from 'pg';

const pool = new Pool({
  host: process.env.SQL_HOST,
  user: process.env.SQL_USER,
  password: process.env.SQL_PASSWORD,
  database: process.env.SQL_DB_NAME,
  port: Number(process.env.SQL_PORT || 5432),
});

async function main() {
  try {
    const result = await pool.query(`
      SELECT table_name
      FROM information_schema.tables
      WHERE table_schema = 'public'
        AND table_type = 'BASE TABLE'
      ORDER BY table_name;
    `);

    console.log('Tables found in PostgreSQL:');
    console.table(result.rows);

  } catch (error) {
    console.error('Database query failed:');
    console.error(error instanceof Error ? error.message : error);
  } finally {
    await pool.end();
  }
}

main();
