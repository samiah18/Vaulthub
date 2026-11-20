
import 'dotenv/config';
import { Pool } from 'pg';

async function testConnection() {
  const pool = new Pool({
    host: process.env.SQL_HOST,
    user: process.env.SQL_USER,
    password: process.env.SQL_PASSWORD,
    database: process.env.SQL_DB_NAME,
    port: Number(process.env.SQL_PORT || 5432),
    connectionTimeoutMillis: 5000,
    max: 1,
  });

  try {
    const result = await pool.query('SELECT NOW() AS server_time');

    console.log('✅ PostgreSQL connection successful!');
    console.log('Server time:', result.rows[0].server_time);
    console.log('Database:', process.env.SQL_DB_NAME);
  } catch (error) {
    console.error('❌ PostgreSQL connection failed.');

    if (error instanceof Error) {
      console.error('Error:', error.message);
    }
  } finally {
    await pool.end();
  }
}

testConnection();
