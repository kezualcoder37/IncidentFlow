# IncidentFlow

IncidentFlow gives engineering teams one place to track service incidents from the first report through resolution. Each incident records its impact, owner, severity and a chronological history of decisions.

![IncidentFlow dashboard with incident volume and active incidents grouped by severity](screenshots/overview.png)

## Features

- **Triage** incidents by service, owner, severity or status. Use **My queue** to focus on work assigned to you.
- **Coordinate a response** by posting updates, reassigning ownership and moving between Investigating, Identified, Monitoring and Resolved. Resolution and reopening require a note.
- **Review trends** over 7, 14 or 30 days. The dashboard shows reports, resolutions, active incidents and average resolution time.
- **Manage a team** with separate workspaces, single-use responder invitations and admin controls for services and archival.

## Run locally

Use Node.js 22.13+ on the 22.x line or Node.js 24 LTS, npm and Git.

```sh
git clone https://github.com/kezualcoder37/IncidentFlow.git
cd IncidentFlow
npm ci
npm run build
npm start
```

Open [http://127.0.0.1:4000](http://127.0.0.1:4000). Select **Explore demo workspace** to try an isolated set of sample incidents without credentials. The demo expires after 24 hours. Signing out ends access to that demo.

To start with an empty workspace, choose **Create a workspace**, then add a service and declare your first incident. Use **Team → Invite member** to generate a private link. Each link works once, for 24 hours, and should be opened while signed out.

### MongoDB and configuration

By default the app starts a local MongoDB process on loopback. The first run downloads a platform-specific MongoDB 8 binary and may take several minutes. WiredTiger stores data in `.data/mongodb` across restarts.

To use an existing MongoDB instance, copy `.env.example` to `.env` and set `MONGODB_URI` to a connection string that includes the database name. Keep `.env` private. Set `ENABLE_DEMO=false` to disable sample workspaces.

For development, stop the built app and run `npm run dev`. Vite serves [http://127.0.0.1:5173](http://127.0.0.1:5173) and proxies API requests to port 4000.

## Technology and architecture

| Layer | Implementation |
| --- | --- |
| Client | React, React Router, Vite, Recharts, Lucide and responsive CSS in `src/` |
| API | Node.js and Express in `server/`, with Zod validation and rate limits |
| Storage | MongoDB and Mongoose for workspaces, users, invitations, sessions, services and incidents |
| Workflow | Shared status transitions in `shared/workflow.js`, enforced by the API |

Express serves the built frontend and the same-origin `/api` routes. Passwords use salted scrypt hashes. An HTTP-only cookie holds an opaque session token, and MongoDB stores its digest. The server derives workspace access from the signed-in user.

A workspace counter allocates incident numbers atomically. Each update saves the new incident state and timeline entry in a single document. A stale version returns HTTP 409 so concurrent changes cannot silently overwrite one another.

## Screenshots

| Sign in | Incident response |
| --- | --- |
| [![Sign-in screen and demo entry](screenshots/sign-in.png)](screenshots/sign-in.png) | [![Incident timeline and status form](screenshots/incident.png)](screenshots/incident.png) |

[View the mobile dashboard](screenshots/mobile.png)

## Testing

```sh
npm run check
npx playwright install chromium --only-shell
npm run test:e2e
```

`npm run check` runs lint, the API suite and the production build. The browser tests use that build. Both suites start isolated MongoDB processes and leave application data untouched.

- **10 API tests passed** covering authentication, authorization, workspace isolation, validation, invitations, concurrent writes and the incident lifecycle.
- **2 Chromium tests passed** covering account creation, incident handling, a teammate joining, and mobile search and filters.

## Known limitations

- The visible workspace refreshes every 30 seconds and loads the full incident history. This design targets small teams.
- Charts use UTC calendar days and the latest resolution for each incident. A reopened incident counts as active until resolved again.
- The bundled database is for local use. Production mode requires an external `MONGODB_URI` and HTTPS for secure session cookies.

## Code0 verification

No Code0 development activities could be verified. The CodeZero extension required Frigga sign-in. The test results above come from local runs.
