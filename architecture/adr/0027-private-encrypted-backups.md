# ADR 0027: Backups stay in the private bucket, encrypted, and prove themselves

Date: 2026-12-25. Status: proposed (owner asked for it on 2026-12-24).

## Context

Since 2026-10-17 the daily backup of the live database, with every customer's name, phone and address, was stored in
the private R2 bucket `vicuna-backups` and also sent as a plain file to the owner's Telegram chat. A chat is readable on
every device signed in to it, keeps every file, and its bot token alone can send there. The backup also left out the
`reviews` and `review_invites` tables, and nobody had ever restored one.

## Decision

- One destination: the R2 bucket. It is private, needs the owner's Cloudflare sign-in, already exists and costs nothing
  at this size (free up to 10 GB). Telegram gets one line a day: saved or not, the date and the number of orders.
- Compared and not chosen, all free: a private GitHub repository (git keeps every version forever, so a customer's data
  could never be deleted on request), Cloudflare KV (made for small cached values, no download page on a phone), Google
  Drive (another company holding the data, and a long-lived Google credential to look after).
- After storing the file the job reads it back, opens it and compares it with the data. Only then does it say "saved".
  Otherwise the owner gets a warning the same day.
- With the dashboard Secret `BACKUP_KEY` (a random password of 20 characters or more) the file is encrypted before it is
  stored: AES-256-GCM, key by HKDF-SHA256 with a new salt a day. Without it the file is stored as before, in the private
  bucket, so a missing key never means a day without a backup.
- A test fails when a migration adds a table the backup does not hold.
- `apps/api/scripts/restore-backup.ts` turns a file back into SQL after loading it into a throwaway database. The tests
  restore a made-up shop, encrypted and not, and compare every table.

## Consequences

- If the owner loses `BACKUP_KEY`, the encrypted files are lost with it.
- There is no copy outside Cloudflare any more. D1's own Time Travel (7 days on the free plan) is in the same account
  too. If the owner wants an outside copy, the encrypted file can go to a second place.
- Files already in the Telegram chat stay there until the owner deletes them.
