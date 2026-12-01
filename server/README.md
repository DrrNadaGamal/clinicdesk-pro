# ClinicDesk sync server

A small Node service that lets the devices of one clinic share one database, with accounts the server checks.
It is optional: the app still runs on its own, offline, in one browser, when no server is connected.

## What it does

- Sign up a clinic (first device), sign in from any other device.
- `GET /api/sync?since=<rev>` returns the records changed since a revision.
- `POST /api/sync` with `{ device, changes: [{ store, id, data, updatedAt, deleted }] }` applies changes and returns what the caller has not seen.
- Roles are enforced here, not only in the browser: a receptionist cannot push a clinical note, an accountant cannot push a patient.
- Passwords are hashed with scrypt (random salt per user). Sessions are bearer tokens kept in `sessions`, 30 days.
- Login is throttled per IP (20 attempts per 10 minutes).

## Run it

```bash
cd server
npm start                 # http://localhost:8787, database at ./data/clinicdesk.db
PORT=9000 CDP_DB=/var/lib/clinicdesk.db CDP_ORIGIN=https://app.example.com npm start
```

Environment:

| Variable | Default | Meaning |
| --- | --- | --- |
| `PORT` | `8787` | Port to listen on |
| `CDP_DB` | `./data/clinicdesk.db` | SQLite file (Node's built-in `node:sqlite`) |
| `CDP_ORIGIN` | `*` | Allowed browser origin (CORS). Set this to the app's address in production. |
| `CDP_DEBUG` | unset | Print stack traces for failed requests |

Requires Node 22.5 or newer (`node:sqlite`). No dependencies.

## Tests

```bash
cd server && npm test     # signup/login, two-device convergence, later edit wins, clinic isolation, role enforcement
```

## In the app

Settings → **Cloud**: paste the server address, create the clinic account (first device) or sign in (other devices).
A device that already holds its own demo data is asked which copy to keep before anything is uploaded.

## What it does not do yet

- No file/attachment sync: attached files stay on the device that added them.
- No HTTPS, no backups, no monitoring: those belong to wherever this is hosted.
- Conflict rule is last-write-wins by device clock, not a field-level merge.
