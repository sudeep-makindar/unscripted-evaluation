# Unscripted '26 online evaluation

Teams log in at `/`, pick a round and book a slot. Organisers use `/admin` to set up rounds, panels, meeting links and teams.

## Slides
The Slides tab in `/admin` holds the deck. Create template (logos or speaker photo), timer and QR slides, and pick which one is presenting. Present fills that screen; `/present` is the same thing in its own window. The projector has no controls, everything is changed from admin. If the internet drops, the open page keeps running. Needs the `stage` and `photos` tables: run `npm run db:setup` before deploying.

## Run locally
    npm install
    npm run db:setup -- --mock
    npm run build && npm start

Secrets are in `.env.local` (never committed or uploaded): `DATABASE_URL`, `SESSION_SECRET`, `CREDENTIAL_SECRET`, `ADMIN_PASSWORD`.

## Things to know
- Team passwords are derived from `CREDENTIAL_SECRET`, not stored. Use the same value wherever the app runs, and never change it after mailing the passwords.
- All times are entered and shown in IST.
- Live needs a Postgres (Neon) `DATABASE_URL`; run `npm run db:setup` once against it. `pglite://` is for local testing only.
- `scripts/test-flow.mjs` tests the whole flow against an empty local database.
- Change the admin password with `npm run admin:password`, then redeploy.
