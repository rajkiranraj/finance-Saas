# Clerk authentication and profiles

WelthIQ uses Clerk for sign-in, sign-up, account recovery and profile management in both deployments. Next.js renders Clerk at `/sign-in`, `/sign-up` and `/profile`. Django REST Framework verifies the session and authorizes access to financial records. Each installation has its own ledger database. Internet access to Clerk is required to sign in and to refresh the session and profile.

## Configure an installation

1. In the Clerk Dashboard, choose the application that owns the existing identities. Configure the intended sign-in methods and verified primary email addresses. Use development keys on localhost and the matching production instance and domain for an HTTPS release.
2. Put `CLERK_PUBLISHABLE_KEY` and `CLERK_SECRET_KEY` from that instance in the private environment file. Django derives the issuer from the publishable key. Set `DJANGO_CSRF_TRUSTED_ORIGINS` to the exact frontend origins, including the local port. Django compares the session's authorized party against these origins.
3. Store both keys in the root `.env`. Export it in each native process’s shell before starting Django, Next.js or the scheduler. Compose reads the same file. Restart the processes or recreate the containers after changing keys.
4. Open `/sign-in`, then `/dashboard`. The avatar menu opens the Clerk profile at `/profile` and provides sign-out. Recovery and verification challenges follow the factors configured in Clerk.

The secret key stays in server processes. Build the frontend without private environment files. Use Clerk’s default session token with its session-token category and the frontend origin as its authorized party. Django rejects custom JWT templates and other token types. The browser obtains a short-lived Clerk session token and sends it as an Authorization bearer to Django. The server-rendered UI uses the same type of token. Finance endpoints ignore browser cookies. The optional staff audit site accepts a verified Clerk session on read-only requests.

## Existing accounts

The finance owner UUID remains the foreign key for accounts, transactions and budgets. A signed-in Clerk subject maps to the unique `clerk_id`. A new subject can provision a new finance owner using Clerk's verified primary email. A collision with an existing owner's email returns HTTP 409 for operator review. Django refreshes name, image and verified primary email on an authenticated request after the 60-second profile cache expires. Notification delivery looks up the verified address again before sending.

An import that retained the original Clerk ID can use the original Clerk instance directly. For an existing Django-only owner, independently verify the owner's identity, finance UUID and Clerk subject. Preview one explicit binding, review the result, then apply it only to the intended installation.

```sh
python backend/manage.py link_clerk_user --user "$FINANCE_USER_UUID" --clerk-id "$CLERK_USER_ID"
python backend/manage.py link_clerk_user --user "$FINANCE_USER_UUID" --clerk-id "$CLERK_USER_ID" --apply
```

The command checks the verified primary email and existing bindings, preserves the ledger UUID and retires the owner's local password. Disabling a finance owner locally prevents further API access. Clerk suspensions, deletions and profile changes are checked on refresh. Locally verified JWTs can remain valid until expiry after a remote session ends.

## Optional staff audit

Set `ENABLE_ADMIN=1` only on an installation with a protected staff access layer. Use an explicitly authorized, already-linked staff account with Django model view permissions. After Clerk sign-in, open `/api/v1/admin/`. The audit site supports read-only finance inspection. Staff privileges come from the finance database. Clerk profile fields cannot grant them.

## Rollback

This authentication change needs no new database migration. To roll back an authentication release, stop writes and jobs, snapshot the current database and retain its keys and reviewed bindings. Restore the previous approved application release and its config together in a separate installation. Reconcile any new owners and ledger writes and verify legitimate access before switching traffic. A restored password-based release needs its own identity recovery process for owners created under Clerk. See the data migration runbook for full database rollback.
