// Turns a daily backup file (from the private bucket `vicuna-backups`) into SQL for an empty database, after proving
// it on a throwaway one: the migrations and the backup are loaded into SQLite in memory first, and nothing is written
// if that fails. It never connects to Cloudflare. Steps: apps/api/README.md, "استرجاع نسخة احتياطية".
//
//   node apps/api/scripts/restore-backup.ts vicuna-backup-2026-12-25.json restore.sql
//
// An encrypted file needs the key in the environment variable BACKUP_KEY. The output holds customers' data: delete it
// after the restore, and never commit it.
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { BACKUP_TABLES, backupErrorLabel, openBackup, restoreSql } from "../src/backup.ts";

const [input, output] = process.argv.slice(2);
if (!input || !output) {
  process.stderr.write("Usage: node apps/api/scripts/restore-backup.ts <backup.json> <restore.sql>\n");
  process.exit(2);
}
try {
  const statements = restoreSql(await openBackup(readFileSync(input, "utf8"), process.env["BACKUP_KEY"]?.trim()));
  const migrations = new URL("../migrations/", import.meta.url);
  const db = new DatabaseSync(":memory:");
  for (const file of readdirSync(migrations).filter((f) => f.endsWith(".sql")).sort()) db.exec(readFileSync(new URL(file, migrations), "utf8"));
  db.exec("PRAGMA foreign_keys = ON");
  db.exec(statements.join("\n"));
  writeFileSync(output, `${statements.join("\n")}\n`, { mode: 0o600 });
  for (const table of BACKUP_TABLES) process.stdout.write(`${table}: ${(db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get() as { n: number }).n}\n`);
  process.stdout.write(`Checked on a throwaway database. SQL written to ${output}\n`);
} catch (error) {
  // Only a label is printed: a database error could quote a customer's data.
  process.stderr.write(`Nothing was written: ${backupErrorLabel(error)}\n`);
  process.exit(1);
}
