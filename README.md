# WelthIQ AI Finance Platform

WelthIQ manages INR accounts, transactions, recurring entries, budgets and savings goals. The Next.js interface uses Clerk for sign-in and profiles. Django REST Framework verifies Clerk tokens and handles the ledger, reporting, provider calls and migrations. Cloud deployments use Supabase PostgreSQL. Local installations store financial data in SQLite and require internet access for Clerk.

## Start locally with Docker

Run from the repository root with Python 3 and Docker Compose 2.24.4+ or newer. Build and pull the images while connected.

```sh
python3 scripts/bootstrap_offline.py
# Set the two Clerk keys in the generated .env before starting.
docker compose --env-file .env -f docker-compose.offline.yaml build
docker compose --env-file .env -f docker-compose.offline.yaml pull gateway
docker compose --env-file .env -f docker-compose.offline.yaml run --rm --no-deps --pull never migrate
docker compose --env-file .env -f docker-compose.offline.yaml up -d --no-build --pull never --wait
```

Open [WelthIQ locally](http://127.0.0.1:8080) and create an account. The data volume holds the ledger and its Clerk owner mappings. Keep the generated environment file with protected backups. To stop, run `docker compose --env-file .env -f docker-compose.offline.yaml stop`.

Already hosting the frontend? Use the [backend-only deployment guide](docs/migration/DEPLOY_CLOUD.md#backend-for-a-separately-hosted-frontend) to connect it to Django and Supabase.

## Operations

- [Clerk setup, profile management, existing owners and auth rollback](docs/migration/CLERK.md)
- [Local SQLite installation, native processes and restore](docs/migration/DEPLOY_OFFLINE.md)
- [Cloud configuration, roles, TLS and release commands](docs/migration/DEPLOY_CLOUD.md)
- [Legacy export, rehearsal, identity activation, cutover and rollback](docs/migration/DATA_MIGRATION.md)
- [REST API and financial semantics](docs/migration/API.md)
- [Billing, onboarding and monitoring](docs/migration/SAAS_LAUNCH.md)

## Development checks

Use Python 3.12 and Node 22 with npm. The bootstrap command creates `.env` if needed. See the local installation guide above for starting the app and applying migrations.

```sh
python3.12 -m venv .venv
. .venv/bin/activate
pip install -r backend/requirements.txt
python scripts/bootstrap_offline.py
set -a
. ./.env
set +a
python backend/manage.py check
python backend/manage.py makemigrations --check --dry-run
npm ci
npm run lint
npm run build
```

## Groq receipt scanning

Put `GROQ_API_KEY` or a comma-separated `GROQ_API_KEYS` in the root `.env`. Set `GROQ_RECEIPT_MODEL=qwen/qwen3.8-27b` or use the default. Keep API credentials in server configuration.

In Dashboard, select **Add with AI receipt**, choose a file, and press **Scan receipt**. The selected image or extracted PDF text goes to Groq. Review the suggested draft and save it explicitly. Image-only PDFs need to be uploaded as images. Without a configured receipt provider, the manual form remains available. The Groq account controls model access and usage limits. Fallback keys are used when credentials are rejected, and rate limiting is returned without trying other keys.
