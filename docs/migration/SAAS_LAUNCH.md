# SaaS launch runbook

## Local and hosted release

Migration `finance.0007_saas_launch` adds subscription, receipt, receipt scan usage counters and scheduler heartbeat tables. Existing ledger rows are untouched. Use a protected backup before migrating a real installation. Follow the [cloud release runbook](DEPLOY_CLOUD.md) to deploy Next.js, Django and the scheduler against a staging Supabase project. Use separate runtime and migration database roles with verified TLS.

Before rollout, verify the staging home page and Django readiness endpoint over HTTPS. Sign in with two separate staging accounts that each have a sample wallet. Verify dashboard and billing access for both accounts and confirm that each account receives HTTP 404 when requesting the other account's wallet by ID. Public rollout, hosted database writes and real checkout require owner approval.

## Monitoring

- Monitor public `/api/v1/health/ready/` for database and release readiness.
- Set a high-entropy `OPS_MONITOR_TOKEN` on Django and the monitor. Poll `/api/v1/health/scheduler/` every minute with the token as a bearer header. The status becomes 503 when recurring work, reports, alerts or delivery are unhealthy or stale for five minutes. A missing or invalid token receives 404. This checks scheduler work and queue drain, not successful delivery for every individual message.
- Feed each bounded access-log window to `docker compose --env-file .env logs --since 5m gateway | python3 scripts/check_gateway_logs.py`. Wire nonzero exit codes from both checks into the staging monitor. The gateway records request paths and status without auth headers, upload bodies or query strings.

## Backup and restore rehearsal

Follow the PostgreSQL dump and restore commands in [cloud deployment](DEPLOY_CLOUD.md). Restore into a separate, empty database and verify the runtime role grants. Compare per-table row counts, ledger balances in paise, transaction totals and Clerk mappings. Repeat the account isolation check against the restored deployment. Keep the snapshot protected and schedule periodic rehearsals. For rollback, stop billing and CSV traffic, preserve webhook events in Razorpay, and return to the previous release. Reconcile provider events before reopening checkout. Retain the new tables unless an owner-approved recovery calls for restoring the backup.

## Onboarding and import

Open Dashboard → Set up your ledger, or Import CSV after creating an account. Create an account, upload a CSV, preview, confirm and set a budget. WelthIQ accepts its own export format or a download template. Dates are ISO calendar dates, amounts are positive INR decimal strings and transaction type determines direction. Use existing category IDs. A file is capped at 256 KiB and 500 rows.

The preview flags rows that exactly match the destination account by date, type, INR amount, category and description, including duplicates inside the file. Identical legitimate transactions should be entered manually. Preview writes nothing. Its signed confirmation binds the file, owner and account for ten minutes. Commit checks duplicates again under the owner lock and applies ledger balance changes atomically.

## Razorpay billing

Set the Razorpay variables in the private `.env` file. Use a key ID and key secret from the same Razorpay mode as the plans. Create three distinct monthly INR plans, using an interval of 1 month at ₹199 for Basic, ₹499 for Pro and ₹999 for Max. Put their IDs in `RAZORPAY_PLAN_BASIC`, `RAZORPAY_PLAN_PRO` and `RAZORPAY_PLAN_MAX`. Staging uses Razorpay test keys. SQLite offline mode keeps checkout disabled.

- Set `RAZORPAY_SUBSCRIPTION_WEBHOOK_SECRET` for the subscription lifecycle webhook at `https://<staging-host>/api/v1/billing/webhook/`. Enable the lifecycle events handled by `finance.billing.EVENTS`, including `subscription.charged` for paid access. [Razorpay subscription events](https://razorpay.com/docs/payments/subscriptions/subscribe-to-webhooks)
- Set `RAZORPAY_WEBHOOK_SECRET` for the optional one-time `payment_link.paid` webhook at `https://<staging-host>/api/v1/payments/webhook/`. Existing deployments can still use that same secret for subscriptions by leaving the separate variable empty.
- After loading the cloud configuration, run `docker compose --env-file .env exec backend python manage.py check_razorpay`. This checks credentials, currency, price, and billing interval through plan reads. It creates no checkout and cannot verify Razorpay's webhook registration. Verify delivery separately with a test-mode checkout on authorized staging.

Checkout validates the provider plan against the published price and authorizes 12 monthly cycles. A failed plan lookup can be retried safely. An uncertain subscription creation remains blocked pending operator reconciliation.

The Billing page shows the effective plan, scan usage, renewal, pending changes and downloadable payment confirmations. Scheduled changes take effect on the next cycle where Razorpay supports that payment method. A captured charge with a matching INR amount grants access through the confirmed period. Failed renewal retains already-paid time. Cancellation preserves paid access through the paid period. Monthly scan quotas are 3, 25, 100 and 300 by tier when recurring billing is enabled. Manual transactions and core ledger access remain available.

If a provider request times out or is ambiguous, inspect the subscription in Razorpay before clearing the local pending state. Match the provider record by its checkout reference note or existing subscription ID. Do not create another subscription until reconciled. Payment confirmations are app receipts, not tax invoices. Hosted Razorpay verification remains an operator task.


## Savings goals and workspace export

- **Savings goals** are available at `/goals`. One active goal can use each ledger account. Progress reflects the current nonnegative account balance in INR. Editing or archiving a goal does not post a transaction.
- **Workspace export** is available from Profile. It downloads a versioned JSON file containing the signed-in owner's profile, accounts and opening balances, ledger, budget, savings goals, notifications, and billing history. The export does not include Clerk credentials, raw payment provider records or other owners' data.
- Migration `finance.0008_savings_goals` adds the savings goal table.

## Workspace automation and notification preferences

Settings now manages owner-scoped description rules for purchase and income categorization. A matching, enabled rule suggests a category on new transactions with an empty category. The longest phrase wins. Suggestions require confirmation and never alter past transactions. JSON workspace exports include the rules and notification preferences.

Settings also lets each user control monthly report emails and budget alert emails independently. Existing preferences default to the previous behavior, and the installation-wide email switch still applies. Turning an option off suppresses queued and failed messages for that topic and future email delivery. In-app reports and notices remain available. A message already submitted to the email provider cannot be recalled from Settings.

Migration `finance.0009_workspace_preferences` adds the categorization rules and notification preferences tables.

## Account activity and ledger filters

Account history now requests ten rows per page and uses Django for filtering, sorting and counting. The account page supports description and category search, inclusive date ranges, income/expense and recurrence filters. The CSV export uses the same server-side filters across all matching pages and neutralizes formula-like text fields. Account charts request aggregate points, with monthly buckets for the all-time view. The chart range and ledger filters stay independent.

