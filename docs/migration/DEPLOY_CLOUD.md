# Cloud release on Supabase PostgreSQL

Provision an owner-approved staging project first. Use a fresh database/private schema. Obtain the direct connection or session-pooler URL and trusted CA from the project's dashboard. For IPv4-only hosts use the session pooler where supported. Retain the exact pooler username and URL-encode special characters. Django enforces verify-full TLS and sets search_path to welth. The runtime uses bounded persistent connections, health checks and a five-second connect timeout. Connection failure makes readiness fail.

## Database roles and schema

In the fresh target, have its DBA create two login roles with securely provisioned passwords, welth_migrate and welth_runtime (or equivalent dashboard-supported role names). Use the dashboard/secret manager for credentials. Disable the Supabase Data API if unused, or exclude welth from exposed schemas. The browser presents a Clerk bearer token to Django. Scope app privileges as follows, adapting names to the actual installation.

```sql
CREATE SCHEMA welth AUTHORIZATION welth_migrate;
REVOKE ALL ON SCHEMA welth FROM PUBLIC, anon, authenticated;
GRANT USAGE ON SCHEMA welth TO welth_runtime;
ALTER DEFAULT PRIVILEGES FOR ROLE welth_migrate IN SCHEMA welth
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO welth_runtime;
ALTER DEFAULT PRIVILEGES FOR ROLE welth_migrate IN SCHEMA welth
  GRANT USAGE, SELECT ON SEQUENCES TO welth_runtime;
```

Check grants/default privileges inherited from the hosting project. Revoke public/browser access on existing tables/sequences if any already exist. The migration role must own the target objects. The runtime role needs data access for Django sessions, auth, its shared throttle cache and finance, without CREATE on welth. Verify actual grants after migration as the DBA.

```sql
SELECT has_schema_privilege('anon','welth','USAGE'),
       has_table_privilege('authenticated','welth.finance_transaction','SELECT'),
       has_schema_privilege('welth_runtime','welth','CREATE');
```

All three values should be false. Rehearse a denied browser-role read and confirm each table grant in staging. Follow the project's backup/PITR configuration. Keep a restorable snapshot of the full database including role/grant definitions. Test `pg_dump`/restore or platform restoration to an isolated project before cutover.

## Services and configuration

Install Docker and Compose 2.24.4+ and configure DNS for the intended HTTPS host. Provide a PEM chain and private key as deploy/tls/fullchain.pem and deploy/tls/privkey.pem and the database CA as deploy/tls/supabase-ca.crt. TLS_DIR and PG_CA_FILE can override the host mount paths. The gateway terminates TLS and replaces forwarded headers. Only its HTTPS port is published. Use a dedicated HTTPS origin appropriate for strict transport security and subdomains.

```sh
umask 077
test -f .env || cp .env.example .env
# Set APP_MODE=cloud and configure the deployment hostname and HTTPS origin.
# Fill this private file using the deployment secret manager.
# Generate DJANGO_SECRET_KEY privately with Python secrets.token_urlsafe(60).
# Set DATABASE_URL to the least-privilege runtime URL.
# Supply MIGRATION_DATABASE_URL to the release command from the deployment secret manager.
docker compose --env-file .env --profile release config --quiet
docker compose --env-file .env build
docker compose --env-file .env pull gateway
test -n "${MIGRATION_DATABASE_URL:?Export the migration role URL first}"
docker compose --env-file .env run --rm --no-deps migrate
unset MIGRATION_DATABASE_URL
docker compose --env-file .env up -d --no-build --wait
docker compose --env-file .env exec backend python manage.py check --deploy
```

Use fixed production host names in DJANGO_ALLOWED_HOSTS, including the internal backend host, and exact HTTPS origins in DJANGO_CSRF_TRUSTED_ORIGINS. The same origins authorize Clerk session tokens. Configure both Clerk keys as described in [the identity runbook](CLERK.md). Export the DDL role URL as `MIGRATION_DATABASE_URL` only for the release command, then unset it. The backend and scheduler use `DATABASE_URL` from the root `.env`. Generate and persist a distinct application secret in each installation. Place real secrets outside repositories and image layers. The Next server also receives the Clerk keys and trusted origins. Run one release migration and one scheduler per deployment. Readiness is `/api/v1/health/ready/`; liveness is `/api/v1/health/live/`. Runbook commands use the root compose file. The optional read-only Clerk staff audit at `/api/v1/admin/` requires ENABLE_ADMIN=1, staff permissions and a trusted access layer. Finance and identity records are read-only there.

## Provider activation and operations

- Gemini uses GEMINI_API_KEY and GEMINI_MODEL. Receipt scans send the selected file to Google for reviewable autofill. Report insights send aggregate statistics only. The baseline 2.5 Flash model entered its retirement transition; the configurable default is gemini-3.5-flash-lite. Verify access with the provider's test environment.
- Resend requires RESEND_API_KEY and a verified EMAIL_FROM. Clerk handles verification and recovery. Resend delivers financial notifications to the current Clerk-verified address. SEND_SCHEDULED_EMAIL=1 authorizes future scheduled report/alert delivery. Previously local events stay local. Enabling receipts or email entails external processing of the relevant data.
- Razorpay uses RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET and optionally RAZORPAY_WEBHOOK_SECRET. Register the HTTPS `/api/v1/payments/webhook/` endpoint for payment_link.paid and configure the same signing secret. Use test mode in staging. The gateway exposes authenticated fixed-price payment links and records verified paid events. No recurring charge or entitlement is inferred from a redirect.
- Preview a specific account's report using `docker compose --env-file .env exec backend python manage.py monthly_report --month 2026-01 --recipient verified@example.invalid --dry-run --print-html`. Repeated --recipient values require a matching --limit. Sending additionally requires --send --confirm and a configured cloud provider.
- Monitor gateway 429/5xx, readiness, DB connection use, finance validation errors, outstanding dueTemplates and rows in finance_notification with delivery failed/sending. Delivery attempts use a provider idempotency key per notification, a ten-minute lease and a five-attempt ceiling. Check provider state before requeueing ambiguous deliveries. Unconfirmed payment attempts require reconciliation with the provider. Gateway throttles supplement DRF user/IP limits; the shared database cache coordinates worker counters. For multiple gateways use the hosting edge's shared rate limits.

Reference material includes [Supabase connectivity](https://supabase.com/docs/guides/database/connecting-to-postgres), [Django database settings](https://docs.djangoproject.com/en/5.2/ref/databases/), [Clerk session verification](https://clerk.com/docs/guides/sessions/manual-jwt-verification) and [Gemini model availability](https://ai.google.dev/gemini-api/docs/models/gemini-2.5-flash).

For an owner-authorized logical backup, configure libpq service profiles and private credentials for the source and a separate empty restore database. The profiles should enforce verified TLS. Run the restoration only on the disposable target.

```sh
umask 077
pg_dump --dbname='service=welth_backup_source' --format=custom --file=backups/cloud-rehearsal.dump
pg_restore --list backups/cloud-rehearsal.dump
pg_restore --dbname='service=welth_empty_restore' --exit-on-error --single-transaction --no-owner backups/cloud-rehearsal.dump
```

Recreate or verify the approved ownership and role grants in the restore environment before application traffic. A listable dump alone does not prove a restore. Use the data migration runbook to reconcile it.

## Backend for a separately hosted frontend

On a Docker host, point your API hostname to the host and provide its TLS certificate and key at the paths above. Copy this repository to the host. Configure the backend's private root `.env` with the runtime Supabase connection and CA, a persistent Django secret, and the same Clerk instance as the deployed frontend. Set `DJANGO_ALLOWED_HOSTS=api.example.com,backend` and `DJANGO_CSRF_TRUSTED_ORIGINS=https://app.example.com`, replacing the example names with your actual origins. Include each frontend origin that may sign in. The internal hostname `backend` is used by the container readiness check.

Use the database role grants above. Export the migration role connection as `MIGRATION_DATABASE_URL` in the release shell only. After approving and backing up the target database, run these commands from the checkout on the server.

```sh
docker compose -f docker-compose.backend.yaml --profile release config --quiet
docker compose -f docker-compose.backend.yaml build backend
docker compose -f docker-compose.backend.yaml pull gateway
: "${MIGRATION_DATABASE_URL:?Set the release connection in the shell}"
docker compose -f docker-compose.backend.yaml run --rm --no-deps migrate
unset MIGRATION_DATABASE_URL
docker compose -f docker-compose.backend.yaml up -d --no-build --wait
curl --fail https://api.example.com/api/v1/health/ready/
```

This stack starts the Django API, one scheduler and an HTTPS gateway. On the **frontend host**, set the following server environment variables, retain the matching Clerk keys, and redeploy the frontend with this version of the API route.

```dotenv
APP_MODE=cloud
DJANGO_INTERNAL_URL=https://api.example.com
DJANGO_PROXY_API=1
DJANGO_CSRF_TRUSTED_ORIGINS=https://app.example.com
```

Use just the backend origin in `DJANGO_INTERNAL_URL`. Server-rendered pages call it directly. Browser requests go through the frontend's same-origin API route, which passes the Clerk bearer token to Django. If the frontend host already routes all `/api/v1/*` traffic directly to the API gateway, keep that rewrite and omit `DJANGO_PROXY_API`. Point Razorpay webhooks directly at the API hostname.

Check `/api/v1/health/ready/` on both HTTPS origins. Each should return HTTP 200 with `{"ready":true}`. Then sign in on the frontend and open the dashboard to check Clerk and ledger access. Add the frontend domain to the intended Clerk instance before sign-in.
