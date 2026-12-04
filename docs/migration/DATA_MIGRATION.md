# Legacy data, cutover and rollback

The source archive includes the Prisma SQL and model definitions under docs/migration/legacy/prisma. A real data rehearsal requires a separately authorized source snapshot and a new destination. The signed amount of every imported transaction, including historic PENDING or FAILED rows, contributes to the inferred opening balance. Import preserves the ending balance verbatim.

## Produce a consistent private source export

1. Identify the source revision, timestamp interpretation and PostgreSQL version with the owner. Prisma used TIMESTAMP(3) without a zone. An exported instant must include its verified offset. If a timezone creates an ambiguous or nonexistent wall-clock timestamp, resolve it against source records before importing.
2. Obtain a restorable database backup. Restore to an isolated database and compare source counts, account balances, transaction amounts, owner FKs and last-alert/recurrence fields. Keep the legacy app release and the Clerk identity configuration under the owner's control.
3. Activate the Python environment described in the README. Set LEGACY_SOURCE_URL through a private secret file or secret manager to an explicitly read-only source role. Supply target Django settings separately. The exporter issues a repeatable-read, read-only transaction and streams the four public legacy tables through server cursors. The importer accepts a local file.
4. Use a protected directory on encrypted storage and a new filename. The following example assumes the owner verified that the source stored UTC.

```sh
umask 077
mkdir -p -m 700 backups
python backend/tools/export_prisma.py --source-zone UTC --output backups/snapshot.ndjson
python backend/manage.py migrate --noinput
python backend/manage.py import_legacy --source backups/snapshot.ndjson --dry-run --report backups/preflight.json
```

The export begins with format welth-prisma-v1 and source metadata, followed by one JSON object per row in users/accounts/transactions/budgets order. Each object has table and row. Field names match the Prisma schema; money is a decimal string; IDs are UUIDs. The footer contains the four counts and SHA-256 of the exact intervening row bytes. Protect the snapshot and report: checksums detect damage, while authenticity depends on trusted custody. No password hashes, sessions or provider credentials are exported.

## Review exceptions and apply

Validation stages the input privately on disk and checks the complete file before target writes. Checksum/count mismatch, invalid UUID, normalized-email/Clerk collision, duplicate defaults, unknown or cross-owner FK, unrepresentable paise, timestamp ambiguity and zero/negative budgets stop the run. The error includes the source line for private review. Nonzero digits beyond two decimal places require an owner-approved resolution. Unknown legacy categories remain unchanged. Null/inconsistent due dates and unsupported category schedules are flagged for review and excluded from scheduling. Owners without a default appear in the report; resolve via the authenticated default-selection API after review.

Preflight reports the target's existing counts, balances, signed totals, inferred openings, monthly income/expense/count and budgets. For each account, **inferred opening = exported ending balance − signed ledger total**. Any previously unidentified historical balance drift remains part of that inference. Check totals against independent legacy queries. Apply only to a fresh target with application traffic and schedulers stopped.

```sh
python backend/manage.py import_legacy --source backups/snapshot.ndjson --apply --report backups/applied.json
```

Apply uses bounded 250-row batches inside one DB transaction. It rereads and compares every concrete field, checks constraints/counts, and persists a digest receipt in finance_legacyimport. Interruption rolls back target writes; resume by rerunning on the empty target. A committed import refuses reapplication. The report path must be new, private and writable. Imported IDs, balances and creation/update times are preserved. Nullable legacy display text becomes an empty string internally. The verified Clerk subject identifies the finance owner. The importer creates unusable passwords and never posts financial effects, queues email, creates payments or processes recurrence. A staged zero-balance import still requires verification before taking traffic.

## User activation

Both deployments use Clerk. Reuse the provider instance that issued the imported Clerk IDs. Existing Django-only owners need a reviewed binding before accessing their historical ledger. Follow [Clerk account activation](CLERK.md#existing-accounts).

## Cutover and recovery

1. The release owner identifies the legacy release, target and freeze window; DBA rehearses source and target restores; the identity owner verifies Clerk subject mappings and verified primary emails. Reconcile a fixture and an owner-approved staging snapshot first.
2. With explicit approval, freeze legacy writes, pause the old jobs, take the final backup and export, and import a **fresh final** target. This importer uses a full snapshot and refuses incremental overwrite.
3. Compare hashes, per-owner/per-account totals, counts, months, budgets, FK checks and flagged schedules. Confirm Clerk sign-in, token validation, isolation and an approved smoke account. Resolve exceptions or keep legacy traffic in place.
4. Switch same-origin traffic. Enable a single new scheduler. Activate optional real services separately after testing credentials and delivery. Monitor readiness, ledger reconciliations, job backlog and provider failures.
5. Roll back on reconciliation differences, access-control failures, sustained write failures or incorrect balances. Pause target writes/jobs. Before any new target writes, the release owner can restore routing to the frozen legacy app and resume its jobs. After target writes, snapshot the target, identify and reconcile every new/edited/deleted transaction, account and budget with the owner, then switch traffic only after agreement on the recovered state. The tools provide no automatic reverse sync. Retain both databases and audit evidence.

For this extracted working tree, backups/pre-migration-source.tar.gz contains the original source archive captured before the first edit. Its SHA-256 is 6c7c6c5031ef4037677703e7a7d385029822b8a177281f7aa707f92bfc5463c1. Restore the source into a new empty directory using tar -xzf, preserving the migrated tree for reconciliation. Database rollback requires a separately verified backup; source restoration alone does not recover data.
