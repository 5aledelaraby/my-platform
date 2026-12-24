// The daily backup of the live database (owner-approved 2026-10-17; kept only in the private bucket since ADR 0027).
// It holds customers' names, phones and addresses, so it goes to one place only: the private R2 bucket
// `vicuna-backups`, which nobody can open without the owner's Cloudflare account. Telegram gets one line about it, never
// the data. With the secret BACKUP_KEY the file is also encrypted before it is stored, so a copy that leaves the bucket
// (a download, a token, a bucket made public by mistake) tells nothing without that key.
import { errorLabel } from "./http.ts";
import type { BucketLike } from "./scheduled.ts";
import type { D1Like } from "./repository.ts";

/** Every table of the database, in restore order (an order before its items). */
export const BACKUP_TABLES = ["orders", "order_items", "inventory", "promo_codes", "settings", "reviews", "review_invites"] as const;

type Row = Record<string, string | number | null>;
export interface Backup {
  kind: "vicuna-db-backup";
  version: 1;
  createdAt: string;
  tables: Partial<Record<(typeof BACKUP_TABLES)[number], Row[]>>;
}

/** "vicuna-backup-2026-10-17.json" */
export const backupFileName = (now: Date): string => `vicuna-backup-${now.toISOString().slice(0, 10)}.json`;
/** Where a day's backup is kept in the bucket. */
export const backupKey = (now: Date): string => `backups/${backupFileName(now)}`;

/** Every row of every table, as one JSON document. */
export async function backupJson(db: D1Like, now: Date): Promise<string> {
  const tables: Record<string, unknown[]> = {};
  for (const table of BACKUP_TABLES) {
    const rows = await db.prepare(`SELECT * FROM ${table}`).all();
    tables[table] = rows.results ?? [];
  }
  return JSON.stringify({ kind: "vicuna-db-backup", version: 1, createdAt: now.toISOString(), tables });
}

// ---------------------------------------------------------------------------------------------
// Encryption: AES-256-GCM, with a key made from the owner's long random password (HKDF-SHA256) and a new salt a day.

const SEALED = "vicuna-db-backup-encrypted";
/** HKDF is for long random keys, not for words a person makes up: a shorter one is refused. */
export const MIN_BACKUP_KEY = 20;

interface SealedBackup {
  kind: typeof SEALED;
  version: 1;
  createdAt: string;
  salt: string;
  iv: string;
  data: string;
}

const encode = (text: string) => new TextEncoder().encode(text);
function toBase64(bytes: Uint8Array): string {
  let out = "";
  for (let i = 0; i < bytes.length; i += 0x8000) out += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(out);
}
const fromBase64 = (text: string) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));

async function backupCipher(secret: string, salt: Uint8Array<ArrayBuffer>, iv: Uint8Array<ArrayBuffer>, createdAt: string) {
  const base = await crypto.subtle.importKey("raw", encode(secret), "HKDF", false, ["deriveKey"]);
  const key = await crypto.subtle.deriveKey({ name: "HKDF", hash: "SHA-256", salt, info: encode(SEALED) }, base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
  return { key, algorithm: { name: "AES-GCM", iv, additionalData: encode(`${SEALED}:1:${createdAt}`) } };
}

export async function sealBackup(json: string, secret: string, now: Date, randomBytes = (n: number) => crypto.getRandomValues(new Uint8Array(n))): Promise<string> {
  const [salt, iv, createdAt] = [randomBytes(16), randomBytes(12), now.toISOString()];
  const { key, algorithm } = await backupCipher(secret, salt, iv, createdAt);
  const data = new Uint8Array(await crypto.subtle.encrypt(algorithm, key, encode(json)));
  const sealed: SealedBackup = { kind: SEALED, version: 1, createdAt, salt: toBase64(salt), iv: toBase64(iv), data: toBase64(data) };
  return JSON.stringify(sealed);
}

/** The backup's JSON text, from a stored file that is encrypted or not. Throws a short label, never the content. */
export async function openBackup(stored: string, secret: string | undefined): Promise<string> {
  let file: Partial<SealedBackup> | Partial<Backup> | null;
  try {
    file = JSON.parse(stored) as Partial<SealedBackup> | Partial<Backup> | null;
  } catch {
    throw new Error("backup_not_json");
  }
  if (file?.kind === "vicuna-db-backup") return stored;
  if (file?.kind !== SEALED) throw new Error("backup_unknown_file");
  if (!secret) throw new Error("backup_key_missing");
  try {
    const { salt, iv, createdAt, data } = file as SealedBackup;
    const { key, algorithm } = await backupCipher(secret, fromBase64(salt), fromBase64(iv), createdAt);
    return new TextDecoder().decode(await crypto.subtle.decrypt(algorithm, key, fromBase64(data)));
  } catch {
    throw new Error("backup_key_wrong_or_file_damaged");
  }
}

// ---------------------------------------------------------------------------------------------
// The daily job

export interface SavedBackup {
  /** "key_too_short": BACKUP_KEY is set but not usable, so the file was stored without encryption. */
  encryption: "on" | "off" | "key_too_short";
  orders: number;
}

/**
 * Stores the day's backup in the private bucket, then reads it back from there and opens it: only a file that gives
 * back exactly the same data counts as saved. Throws otherwise.
 */
export async function saveBackup(db: D1Like, bucket: BucketLike, secret: string | undefined, now: Date): Promise<SavedBackup> {
  const json = await backupJson(db, now);
  const usable = secret !== undefined && secret.length >= MIN_BACKUP_KEY;
  const file = usable ? await sealBackup(json, secret, now) : json;
  await bucket.put(backupKey(now), file, { httpMetadata: { contentType: "application/json" } });
  const stored = await bucket.get(backupKey(now));
  if (!stored) throw new Error("backup_not_stored");
  if ((await openBackup(await stored.text(), secret)) !== json) throw new Error("backup_differs");
  return { encryption: usable ? "on" : secret ? "key_too_short" : "off", orders: (JSON.parse(json) as Backup).tables.orders?.length ?? 0 };
}

/** This file's own labels are safe to show; any other message could quote data, so only its kind is. */
export const backupErrorLabel = (error: unknown): string => (error instanceof Error && /^backup_[a-z_]+$/.test(error.message) ? error.message : errorLabel(error));

const day = (now: Date) => now.toISOString().slice(0, 10);

/** The owner's daily line. No customer data: a date, a count and whether the file is encrypted. */
export function backupSavedMessage(saved: SavedBackup, now: Date): string {
  const lines = [`💾 النسخة الاحتياطية اتحفظت في المخزن الخاص على Cloudflare (${day(now)})`, `عدد الطلبات فيها: ${saved.orders}. اتقرت تاني بعد الحفظ وطلعت سليمة.`];
  if (saved.encryption === "on") lines.push("الملف متشفّر بالمفتاح بتاعك (BACKUP_KEY).");
  if (saved.encryption === "key_too_short") lines.push(`⚠️ الملف مش متشفّر: المفتاح BACKUP_KEY أقصر من ${MIN_BACKUP_KEY} حرف.`);
  return lines.join("\n");
}

export const backupFailedMessage = (label: string, now: Date): string =>
  [`⚠️ النسخة الاحتياطية ما اتحفظتش النهارده (${day(now)})`, `السبب: ${label}`, "", "بيانات المتجر نفسها زي ما هي، وهنحاول تاني بكرة. لو الرسالة اتكررت، محتاجة مراجعة."].join("\n");

// ---------------------------------------------------------------------------------------------
// Restore

const NAME = /^[a-z_]{1,40}$/;

/** A short mark that does not appear in the text. */
function unused(text: string, base: string): string {
  let mark = base;
  for (let i = 0; text.includes(mark); i++) mark = `${base}${i}~`;
  return mark;
}

/** One value as SQL. Line breaks are written as marks, so every statement stays on one line and can be pasted anywhere. */
function sqlValue(value: unknown): string {
  if (value === null) return "NULL";
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  if (typeof value !== "string" || value.includes("\0")) throw new Error("backup_bad_value");
  let sql = `'${value.replaceAll("'", "''")}'`;
  for (const [char, code, base] of [["\n", 10, "~n~"], ["\r", 13, "~r~"]] as const) {
    if (!value.includes(char)) continue;
    const mark = unused(sql, base);
    sql = `replace(${sql.replaceAll(char, mark)}, '${mark}', char(${code}))`;
  }
  return sql;
}

/** The statements that put a backup into an EMPTY database that already has every migration, in the right order. */
export function restoreSql(json: string): string[] {
  const backup = JSON.parse(json) as Backup;
  if (backup.kind !== "vicuna-db-backup" || backup.version !== 1) throw new Error("backup_unknown_file");
  return BACKUP_TABLES.flatMap((table) =>
    (backup.tables[table] ?? []).map((row) => {
      const columns = Object.keys(row);
      if (columns.length === 0 || !columns.every((c) => NAME.test(c))) throw new Error("backup_bad_column");
      return `INSERT INTO ${table} (${columns.join(", ")}) VALUES (${columns.map((c) => sqlValue(row[c])).join(", ")});`;
    }),
  );
}
