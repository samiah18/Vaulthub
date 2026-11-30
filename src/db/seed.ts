import { isCloudSqlConfigured } from './index.ts';
import { dbRepo } from './repo.ts';

/**
 * Seeds required reference catalog data (subscription plans) into PostgreSQL.
 * VaultHub starts with a clean slate — student accounts, documents, and audit
 * logs are created exclusively through live registration and user actions.
 */
export async function seedCloudSqlDatabase() {
  if (!isCloudSqlConfigured()) {
    console.log('[Seed] PostgreSQL is not configured in environment, skipping seed.');
    return;
  }

  try {
    await dbRepo.ensureSubscriptionPlansSeeded();
    console.log('[Seed] Subscription plans catalog verified (Free 500 MB, Standard 2 GB, Pro 5 GB).');
  } catch (error) {
    console.error('[Seed] Error during PostgreSQL seeding:', error);
  }
}
