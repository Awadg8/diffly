# Diffly

**Every change, under control.** A centralized platform to capture, track, organize and manage website change requests.

Diffly records every request to change a website, who asked for it, who did the work and how long it took. When the same feature is changed again, the new request is linked to the earlier ones, so you can see how often it changed and what the repeats cost.

- [Try it locally](#try-it-locally) (no Firebase account needed)
- [Set up Firebase](#set-up-firebase)
- [Environment variables](#environment-variables)
- [Gmail import and AI suggestions](#gmail-import-optional) (optional)
- [Deploy to production](#deploy-to-production)
- [How it works](#how-it-works)
- [Tests](#tests)
- [Limits](#limits)

## Try it locally

You need Node.js 22 or newer. The Firebase emulators also need Java 21 or newer. On Windows, Diffly uses the Java bundled with a JetBrains IDE if there is no other.

```bash
npm install
npm run dev:local
```

This starts the Firebase emulators and the app at http://localhost:3000. The public homepage is at `/`, and the app itself starts at `/dashboard`. In a second terminal, add example data:

```bash
npm run seed:local
```

The command prints one address for each role. They all use the `PASSWORD` in `scripts/seed-local.ts`. The seed script refuses to run against a real Firebase project.

Stop with Ctrl+C. Emulator data is kept in `.emulator-data/`; delete that folder to start over. To use another port, run `npm run dev:local -- -p 3100`.

## Set up Firebase

1. Create a project in the [Firebase console](https://console.firebase.google.com). The free plan is enough, unless you want [file uploads](#file-uploads-optional).
2. **Authentication**: open *Sign-in method* and enable **Email/Password**.
3. **Authentication**: open *Settings > User actions* and turn off **Enable create (sign-up)**. Only admins add people. An account without a Diffly profile can read nothing, but this stops strangers creating one at all.
4. **Firestore Database**: create a database named `(default)` in production mode. Choose the region carefully, because it can't be changed.
5. **Project settings > General**: add a web app and copy its config into `.env.local`.
6. **Project settings > Service accounts**: generate a private key. Copy `client_email` and `private_key` into `.env.local`, then delete the downloaded file.

Then configure and deploy the rules:

```bash
cp .env.example .env.local
npx firebase login
npm run deploy:rules -- --project your-project-id
```

This deploys `firestore.rules` and `firestore.indexes.json`. Indexes take a few minutes to build. Until they finish, Diffly says the database is being prepared, and fills in by itself once they are ready.

Create the first admin, then start the app:

```bash
npm run create-admin -- you@company.com "Your Name"
npm run dev
```

`create-admin` prints a link for choosing a password. Add everyone else under **Team members**; they get an email with their own link.

### File uploads (optional)

Attachments are off by default, and the app hides them. They need Firebase Storage, which requires the pay-as-you-go **Blaze** plan.

1. Upgrade the project, then create the default **Storage** bucket in production mode.
2. Deploy its rules:
   ```bash
   npm run deploy:storage -- --project your-project-id
   ```
3. Set `NEXT_PUBLIC_ENABLE_FILE_UPLOADS=true`, then rebuild or restart.

Files are uploaded to `uploads/` and moved to `attachments/` once checked. If someone closes the tab in between, the file stays in `uploads/`. In the Google Cloud console, add a lifecycle rule to the bucket: delete objects with the prefix `uploads/` after 1 day.

## Environment variables

| Variable | Needed | Where to find it |
|---|---|---|
| `NEXT_PUBLIC_FIREBASE_API_KEY`, `_AUTH_DOMAIN`, `_PROJECT_ID`, `_STORAGE_BUCKET`, `_APP_ID` | Yes | Firebase web app config. Public by design; the rules protect the data. |
| `FIREBASE_ADMIN_CLIENT_EMAIL`, `FIREBASE_ADMIN_PRIVATE_KEY` | Yes, except on Google Cloud | Service account key. **Secret.** Keep the quotes and the `\n` sequences in the private key. |
| `NEXT_PUBLIC_ENABLE_FILE_UPLOADS` | No | `true` turns on [file uploads](#file-uploads-optional) |
| `APP_URL` | Yes | Public address, without a trailing slash |
| `NEXT_PUBLIC_USE_FIREBASE_EMULATORS` | No | Leave `false`. `npm run dev:local` sets it. |
| `GOOGLE_OAUTH_CLIENT_ID`, `GOOGLE_OAUTH_CLIENT_SECRET` | For Gmail | Google Cloud OAuth client. **Secret.** |
| `INTEGRATION_ENCRYPTION_KEY` | For Gmail | 32 random bytes in base64. **Secret.** Encrypts the stored Gmail token. |
| `CRON_SECRET` | For scheduled import | Any long random string. **Secret.** |
| `ANTHROPIC_API_KEY` | For AI suggestions | [Claude Console](https://platform.claude.com). **Secret.** |
| `AI_EXTRACTION_MODEL` | No | Defaults to `claude-opus-5-6` |

Never give a secret a name that starts with `NEXT_PUBLIC_`: Next.js sends those to the browser. `NEXT_PUBLIC_` values are fixed when you build, so rebuild after changing them.

## Gmail import (optional)

Without these settings, Settings shows Gmail as "Not set up" and nothing is imported. Requests can still be recorded by hand from any source.

1. In the Google Cloud console, enable the **Gmail API**.
2. Configure the OAuth consent screen and add the scope `https://www.googleapis.com/auth/gmail.readonly`.
   - With Google Workspace, choose **Internal**. No Google review is needed.
   - **External** apps need Google's verification for this scope. In testing mode, Google ends the connection after 7 days.
3. Create an OAuth client of type **Web application** with the redirect URI `{APP_URL}/api/integrations/gmail/callback`.
4. Generate an encryption key:
   ```bash
   node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
   ```
5. Set the Gmail variables, restart, and choose **Settings > Connect Gmail**.

By default, Diffly imports mail with the Gmail label `diffly` from the last 30 days. Create that label with a filter, or change the search in Settings.

An imported email is a draft in **Incoming requests**, never an active change request. A person reviews it first. The Gmail message ID is the record's ID, so importing twice can't create duplicates.

**Automatic import.** Have a scheduler call this address, for example every 10 minutes:

```bash
curl -H "Authorization: Bearer $CRON_SECRET" https://your-domain/api/cron/gmail-sync
```

Cloud Scheduler, Vercel Cron and GitHub Actions all work.

**AI suggestions.** With `ANTHROPIC_API_KEY` set, Claude suggests the project, page and separate changes in each imported email. The sender, subject, body, attachment names and your project list are sent to Anthropic. The default model requires 30-day data retention; under zero data retention, set `AI_EXTRACTION_MODEL=claude-opus-5-5`. If a suggestion fails, the email is still imported.

## Deploy to production

Diffly is a standard Next.js server app. It can't be exported as static files, because the API routes hold the write logic.

1. Deploy the rules and indexes, as in [Set up Firebase](#set-up-firebase).
2. Set the environment variables on your host, with `APP_URL` as the public HTTPS address.
3. Deploy:
   - **Firebase App Hosting** or **Cloud Run**: connect the repository. You can leave out the two `FIREBASE_ADMIN_` variables if the service account has the *Firebase Admin SDK Administrator Service Agent* role.
   - **Vercel**: import the repository and add the variables.
   - **Your own server**: run `npm ci`, `npm run build` and `npm start` behind HTTPS.
4. Create the first admin.
5. Turn on [scheduled Firestore backups](https://firebase.google.com/docs/firestore/backups).

## How it works

```
Browser ── reads (live, limited by firestore.rules) ──> Firestore
   │
   └── writes ──> Next.js API routes ── check sign-in, role and input ──> Firestore and Storage
```

Browsers can't write records directly. Each write goes through an API route that verifies the sign-in token, reads the role from Firestore, validates the input and saves the change and its history entry in one transaction. The only exception is marking your own notifications as read.

| Folder | Contents |
|---|---|
| `src/app` | Pages and API routes |
| `src/components` | UI, by feature. `ui/` holds the shared controls. |
| `src/lib/domain` | Types, validation, permissions, status workflow and report calculations. Used by browser and server. |
| `src/lib/server` | Firebase Admin, business logic, Gmail and AI. Never sent to the browser. |
| `scripts`, `tests` | Local tools and tests |

### Roles

| Role | Can do |
|---|---|
| Admin | Everything, including people, settings and integrations |
| Project manager | Manage their projects, requests, assignments and the inbox |
| Developer | See their projects, update assigned requests, log hours, submit requests |
| Requester | Submit requests and follow their own |
| Management | Read everything, including reports |

### Collections

| Collection | Contents |
|---|---|
| `users` | Profile, role and whether the person can sign in |
| `projects` | Websites, with owner, developers and pages. IDs like `PRJ-001`. |
| `changeRequests` | IDs like `CR-0001`. `relatedRequestId` is the change it follows; `changeGroupId` is the first in the chain. |
| `changeHistory` | What changed, from what, to what, by whom and when |
| `workLogs` | Hours. A request's actual hours are always the sum of its logs. |
| `comments`, `attachments` | Belong to a request. File contents are in Storage. |
| `incomingRequests` | Inbox: emails, calls, meetings, messages and submissions awaiting review |
| `notifications` | In-app notifications |
| `settings`, `counters`, `integrations` | Departments and thresholds, last-used numbers, encrypted Gmail connection. Browsers can't read the last two. |

Records shown to some people only carry a `viewerIds` list, which the server maintains and the rules check.

### Rules the app enforces

- **Numbers are unique**, even when people save at the same moment. A counter is increased in the same transaction.
- **History is permanent.** No one can edit or delete it, admins included. Projects and requests are archived, never deleted.
- **A completed request is closed.** A further change is a follow-up request linked to it. If the work wasn't really finished, reopen it.
- **Nothing in the inbox becomes active by itself.** An admin or project manager checks each item. This is sorting, not an approval workflow.

## Tests

```bash
npm run typecheck
npm run lint
npm test
```

`npm test` runs the unit tests, then starts the emulators and tests the API routes, services and security rules against them. Close `npm run dev:local` first, since both use the same ports.

## Limits

- The app loads the 5,000 newest requests, 10,000 newest work logs and 1,000 newest inbox items, and says so when a limit is reached. Beyond that, reports need server-side totals.
- File uploads are off until you set up Storage. Files can be up to 15 MB. Attachments on imported emails are listed, not downloaded.
- WhatsApp, Figma, phone and meetings are recorded by hand. There is no automatic connection to them.
- Diffly has in-app notifications only. The only emails it sends are Firebase's password links.
