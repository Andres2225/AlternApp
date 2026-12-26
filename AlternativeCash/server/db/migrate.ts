import { readFileSync, readdirSync } from "fs";
import postgres from "postgres";
import { join } from "path";

if (!process.env.DATABASE_URL) {
  throw new Error("DATABASE_URL is required");
}

const client = postgres(process.env.DATABASE_URL);

export async function runMigrations() {
  try {
    console.log("Running database migrations...");

    await client`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        name TEXT PRIMARY KEY,
        applied_at TIMESTAMP NOT NULL DEFAULT NOW()
      )
    `;

    const migrationDirectory = join(process.cwd(), "migrations");
    const migrationFiles = readdirSync(migrationDirectory)
      .filter((file) => /^\d+_.+\.sql$/.test(file))
      .sort();

    for (const name of migrationFiles) {
      const [applied] = await client`
        SELECT name FROM schema_migrations WHERE name = ${name}
      `;
      if (applied) continue;

      const migrationSQL = readFileSync(join(migrationDirectory, name), "utf8");
      const statements = migrationSQL.split(";").map((statement) => statement.trim()).filter(Boolean);
      await client.begin(async (transaction) => {
        for (const statement of statements) {
          await transaction.unsafe(statement);
        }
        await transaction`INSERT INTO schema_migrations (name) VALUES (${name})`;
      });
    }
    
    console.log("Database migrations completed successfully");
  } catch (error) {
    console.error("Failed to run migrations:", error);
    throw error;
  }
}

// Auto-run migrations if this file is executed directly
if (import.meta.url === `file://${process.argv[1]}`) {
  runMigrations()
    .then(() => {
      console.log("Migrations completed");
      process.exit(0);
    })
    .catch((error) => {
      console.error("Migration failed:", error);
      process.exit(1);
    });
}
