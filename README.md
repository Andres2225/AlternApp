# AlternApp

AlternApp is a school wallet for internal Alternativos Santarrosanos (AS) transfers, school-store purchases, budgets, savings goals, and financial activity reporting. It does not connect to banks or process real-money payments.

## Run locally

From `AlternativeCash/`:

```sh
npm ci
export DATABASE_URL="postgres://..."
export SESSION_SECRET="$(openssl rand -hex 32)"
npm run db:migrate
npm run dev
```

Set `BOOTSTRAP_ADMIN_EMAIL` and `BOOTSTRAP_ADMIN_PASSWORD` before the first application startup to create an administrator; `BOOTSTRAP_ADMIN_NAME` is optional. The password must be at least 10 characters. Remove the bootstrap variables after the account is created. New self-service registrations are always student accounts; administrators assign staff roles from the admin panel.

Use `npm run check` for the TypeScript check and `npm run build` for a production build. Production deployments must provide a stable `SESSION_SECRET` and `DATABASE_URL`; sessions are stored in PostgreSQL.

## Security note

An earlier public revision included default administrator credentials. They are no longer seeded by the application, but those values remain in Git history. If this app was ever deployed, immediately reset any existing administrator passwords and rotate its session secret. Do not reuse the old accounts or credentials.
