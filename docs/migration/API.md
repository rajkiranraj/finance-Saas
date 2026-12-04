# WelthIQ REST API v1

Use the same relative prefix /api/v1/ in both installations. Finance endpoints require a Clerk session token in the Authorization bearer header. Next obtains a token for server-side reads. Browser mutations obtain one through Clerk and omit cookies. Reads are private/no-store. Send application/json for writes or multipart/form-data for receipts.

A missing, invalid or expired token returns 401. A disabled owner or unverified primary email returns 403, an identity collision returns 409 and a Clerk outage during verification returns 503. Inaccessible object UUIDs return 404. A validation error uses 400, a throttle 429, unavailable capabilities 503 and provider errors 502. Application errors include code, message and optional fields. Infrastructure errors (e.g. oversized gateway requests) can be HTTP-only. Retain the operation result and refresh before retrying an ambiguous financial write.

| Method | Path below /api/v1/ | Contract |
|---|---|---|
| GET | health/live/, health/ready/ | Process status and DB/application-table readiness. Readiness returns 503 when the database is unavailable. |
| GET | capabilities/ | mode, timeZone, receiptScanning, aiInsights, email and payments. |
| GET | auth/me/ | Finance owner UUID, verified primary email, name, imageUrl and clerkId. Use the Clerk UI for sign-in, account recovery and profile changes. |
| GET, POST | accounts/ | List accounts with transaction counts. Create with name, type CURRENT/SAVINGS, balance (signed decimal string), optional isDefault. First account is default. |
| GET | accounts/{uuid}/ | Account metadata, balance and _count.transactions. Use the transaction list for history. |
| POST | accounts/{uuid}/set-default/ | Switch atomically within the authenticated user's accounts. |
| GET, POST | transactions/ | Bounded list or create a completed transaction. See examples below. |
| GET, PATCH, DELETE | transactions/{uuid}/ | Fetch, edit fields including accountId/type/amount, or reverse the effect and remove the row. |
| POST | transactions/bulk-delete/ | ids (1–200 UUIDs). Deduplicate and reverse all within one transaction. Missing or inaccessible rows abort the entire request. |
| GET, PUT | budget/ | GET optionally accepts accountId, otherwise default. PUT accepts amount. Returns budget (nullable) and currentExpenses. One budget per user. |
| GET | dashboard/ | accounts, budget, currentExpenses, monthly plus overview per account (recent five and full current-month categories). |
| GET | categories/ | Category id and type matching the frontend presentation list. |
| GET | reports/monthly/ | Optional month=YYYY-MM. All-account income, expenses, net, transactionCount and expense categories for the finance timezone. |
| GET | notifications/ | Latest 100 local alert/report records, period, payload and delivery state. |
| POST | receipts/scan/ | Multipart file, JPEG/PNG/WebP (single frame, ≤16 MP) or unencrypted PDF (≤5 pages), ≤5 MiB. Returns reviewed candidate fields including uncertain. No ledger writes. |
| POST | payments/payment-link/ | planId basic/pro/max. Server sets 19900/49900/99900 paise. Returns a provider URL after persistence. |
| POST | payments/webhook/ | External provider only. Raw body signed with X-Razorpay-Signature. A full matched INR captured payment and paid link update the associated attempt idempotently. |

## Amounts, dates and queries

The API accepts strings representing exact INR paise (extra trailing zeroes are representable) and emits two decimal places. The per-value absolute limit is ₹9,999,999,999,999.99. Balances may be negative; transaction and budget amounts must be positive. Python integer accumulation avoids database SUM overflow across many rows. Money totals and budget decisions use the ledger. Recharts receives numeric presentation data.

```json
{"name":"Cash","type":"CURRENT","balance":"1000.00","isDefault":true}
```

```json
{"accountId":"11111111-1111-4111-8111-111111111111","type":"EXPENSE","category":"food","amount":"100.25","description":"Lunch","date":"2026-01-31T12:00:00+05:30","isRecurring":true,"recurringInterval":"MONTHLY"}
```

Transaction output retains accountId, receiptUrl, isRecurring, recurringInterval, nextRecurringDate, lastProcessed, createdAt and updatedAt. Dates are ISO instants. calendarDate gives the configured local calendar day. The UI sends a new date at local finance noon; editing other fields preserves the original instant. Monthly windows are half-open from local month start to next month start (default Asia/Kolkata).

Filters are accountId, type, category, search (description), start inclusive, end exclusive and sort (date, -date, amount, -amount). page starts at 1; pageSize defaults to 100, maximum 200. Response is {count, results}. Unknown list filters are rejected. The account screen traverses bounded API pages so date-range charts, search, selection and local pagination cover the full account history. Loading a very large account therefore still has a frontend memory/latency cost. Dashboard category sums come directly from the backend and cover the full reporting window.

## Ledger, recurrence and delivery

Each writer locks the owner first on PostgreSQL; SQLite uses BEGIN IMMEDIATE. Grouped integer F-expression updates enforce resulting balance bounds. Editing an account move reverses the source and applies the new destination effect atomically. Historic status does not change the imported effect; client mutations cannot set status/owner or processing metadata.

Only completed, enabled, due sources with consistent schedules run. Advance from the scheduled instant. Daily/weekly preserve local time, monthly/yearly clamp the original day to the end of shorter months (January 31 → February 28/29 → March 31). Each source UUID/scheduled instant is unique. Generated entries are ordinary non-recurring transactions; editing/deleting the template preserves generated history. Editing a processed template's schedule must place its next date after its last processed occurrence. Bulk processing is bounded; rerun while dueTemplates is positive. A source whose next effect would exceed balance bounds is paused for review; other due templates continue. Reports are per user/month and alerts fire at ≥80% of the default account's monthly budget once per period. Delivery state local means available in the application; only sent records have a confirmed provider response.
