
import 'dotenv/config';
import { getDb } from './src/db/index.ts';
import { users, vaultDocuments, activityLogs } from './src/db/schema.ts';

async function main() {
  try {
    const db = getDb();

    const userCount = await db.select().from(users);
    const documentCount = await db.select().from(vaultDocuments);
    const logCount = await db.select().from(activityLogs);

    console.log('Drizzle ORM connection successful!');
    console.log('Users:', userCount.length);
    console.log('Vault documents:', documentCount.length);
    console.log('Activity logs:', logCount.length);
  } catch (error) {
    console.error('Drizzle ORM test failed:');
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  }
}

main();
