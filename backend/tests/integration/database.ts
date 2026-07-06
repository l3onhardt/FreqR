import pg from 'pg';

let cachedAvailability: Promise<boolean> | null = null;

export function integrationDatabaseAvailable(): Promise<boolean> {
  cachedAvailability ??= checkDatabase();
  return cachedAvailability;
}

async function checkDatabase(): Promise<boolean> {
  const pool = new pg.Pool({
    connectionString: process.env.DATABASE_URL,
    connectionTimeoutMillis: 1_000,
    max: 1,
  });

  try {
    await pool.query('SELECT 1');
    return true;
  } catch (error) {
    const message = error instanceof Error ? error.message : 'unknown database error';
    console.warn(`Skipping integration tests: PostgreSQL is unavailable (${message}).`);
    return false;
  } finally {
    await pool.end().catch(() => undefined);
  }
}
