# Local SQLite installation

Use a local disk with working SQLite locking, enough space for the database/WAL and a separate verified backup. The data file and its backups contain readable financial information. Restrict access to the installation account and use operating-system disk encryption where appropriate. Cloud and offline records are independent.

## Prepare and run the containers

Use the root README commands. Only the gateway publishes a port, on 127.0.0.1:8080. The services can reach Clerk over HTTPS. Configure both Clerk keys in .env and permit access to the instance and api.clerk.com. Groq receipt scanning can be configured in the root `.env`. Razorpay checkout and scheduled email use cloud mode.

For transfer to a local host with the same CPU architecture, build once and export the three prepared images. Transfer the release directory, image archive and separately protected environment/backup material. The destination needs Docker and Compose installed.

```sh
docker image save -o welth-images.tar welth-backend:local welth-frontend:local nginx:stable-alpine
# At the destination
docker image load -i welth-images.tar
python3 scripts/bootstrap_offline.py
docker compose --env-file .env -f docker-compose.offline.yaml run --rm --no-deps --pull never migrate
docker compose --env-file .env -f docker-compose.offline.yaml up -d --no-build --pull never --wait
curl -fsS http://127.0.0.1:8080/api/v1/health/ready/
```

The stable Compose project name uses the same data volume on restart. Preserve the existing secret when restoring an installation. Inspect `docker compose --env-file .env -f docker-compose.offline.yaml logs backend scheduler` on failure. Startup requires migrations before readiness. Stop with `stop`; retain the volume. The gateway accepts uploads up to 6 MiB including multipart overhead; supported receipt files have a 5 MiB content limit.

## Native processes on macOS or Linux

Prepare Python dependencies and build Next using the README checks. First-time installs and browser downloads need internet or a previously provisioned wheelhouse, npm cache or image archive. For wheels, prepare on a matching OS/architecture/Python version with `pip download -r backend/requirements.txt -d wheels` and install using `pip install --no-index --find-links wheels -r backend/requirements.txt`. Ensure Node, the production build, dependencies, public assets and the stable native env file are available locally.

In each backend terminal, start from the repository root, activate the venv and export its configuration.

```sh
. .venv/bin/activate
set -a
. ./.env
set +a
python backend/manage.py migrate --noinput
python backend/manage.py collectstatic --noinput
# macOS local development
python backend/manage.py runserver 127.0.0.1:8000 --noreload

# Linux native installation
gunicorn --chdir backend --workers 1 --umask 077 --bind 127.0.0.1:8000 config.wsgi:application
```

On macOS use the loopback-only Django command if Gunicorn workers crash during authenticated requests with an Objective-C runtime fork error. Use the container configuration for a packaged deployment.

In a second terminal export .env with the same set -a / source / set +a steps, then run `npm start`. It copies bundled static assets into the standalone build and binds to 127.0.0.1:3000. The native Next API route forwards only same-origin API requests to the configured Django service. Open [the native app](http://127.0.0.1:3000). Use one origin consistently for Clerk. If changing the public port, update the exact trusted origin. In a third terminal with the same backend environment run `python backend/manage.py run_scheduler`. Windows can use the Docker configuration or WSL2 for the native Linux commands.

## Jobs, recovery and backup

The scheduler processes due recurrences at startup and daily, checks budget alerts at startup and every six-hour local slot, and generates the previous month's report on startup and at each month change. It retries interrupted slots on the next tick. The UI links to local reports and alert history from the dashboard. Use explicit months to fill reports after a long shutdown. Commands can be run with a user UUID and a batch limit.

```sh
python backend/manage.py process_recurring_transactions --dry-run --limit 100
python backend/manage.py generate_monthly_reports --dry-run --month 2026-01
python backend/manage.py check_budget_alerts --dry-run
```

Run administrative commands on the authorized operator's machine after verifying identity. Keep one scheduler. SQLite waits up to eight seconds for its write lock. A busy response can be retried after refresh and verification of the original action. No process retries an unconfirmed financial POST automatically.

For native backup from the configured installation, choose new paths. Both commands use the SQLite backup API and check integrity and foreign keys.

```sh
mkdir -p -m 700 backups
python backend/manage.py backup_sqlite --output backups/local-backup.db
python backend/manage.py backup_sqlite --restore-from backups/local-backup.db --output backups/rehearsal.db
```

With Compose, run `docker compose --env-file .env -f docker-compose.offline.yaml exec backend python manage.py backup_sqlite --output /data/backup-01.db`, then `docker compose --env-file .env -f docker-compose.offline.yaml cp backend:/data/backup-01.db ./backups/backup-01.db`. Protect and retain an independent copy. Restore into a new file in the volume using the command's `--restore-from` and `--output` options. For an actual recovery, stop the backend and scheduler, set `DOCKER_SQLITE_PATH` in the root `.env` to the restored file under `/data`, and recreate the containers. Verify both balances and sign-in. A single copied live WAL database file can omit committed transactions.

The ledger, scheduled jobs, deterministic reports and backups use local SQLite. The interactive UI requires Clerk connectivity for sign-in and session refresh. Receipt AI is optional and needs network access when a Groq key is configured. Financial email and payment links are disabled in this mode. See [Clerk setup and recovery](CLERK.md).
