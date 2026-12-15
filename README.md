# IMRF Site Prototype

A React-based IMRF website prototype with a Node.js server. It includes a home page, Member Access and Employer Access screens, and an optional Telegram integration for site activity notifications. The login flow is simulated; this project does not authenticate users or provide real account access.

## App overview

- **Home page**: featured content, quick links, news, events, and a contact form whose submission is sent to Telegram so the site owner can reply.
- **Member Access and Employer Access**: UI prototypes with simulated login outcomes. Submitting a login form produces a configured success or failure state; credentials are not sent to the server or Telegram.
- **Activity tracking**: tracks page views and interactions. It sends event labels and limited metadata. Login field values, usernames and passwords are never sent. The contact form is the one place field values are sent (name, email, subject, message), because that message is meant for the site owner.
- **Node server**: serves the built app and provides health, configuration, event notification, optional Telegram webhook, and protected stats endpoints.

The in-memory event counters reset whenever the server restarts. The login screens are a prototype, not an authentication system.

## Deploy to Render

The repository includes a Render Blueprint in `render.yaml`.

1. Push the repository to your Git provider.
2. In Render, create a **Blueprint** and select the repository. Render reads the service configuration from `render.yaml`.
3. To enable Telegram notifications, set `TELEGRAM_BOT_TOKEN` and `TELEGRAM_CHAT_ID` as secret environment variables for the service. These are optional; the website runs without them.
4. Deploy. The Blueprint builds with `npm install --include=dev && npm run build`, starts with `npm start`, and checks `/api/health`.

Render supplies the `PORT` value at runtime. The Node server uses that value automatically. The Blueprint also sets `NOTIFY_EVENTS`, `NOTIFY_TIMEZONE`, and `SITE_NAME` defaults.

## Run locally

Use Node.js 22 or later and npm:

```bash
npm install
```

For local development with working API requests, run the backend and Vite in separate terminals:

```bash
npm start
```

```bash
npm run dev
```

Vite proxies `/api` to the backend at `http://localhost:8787` by default. Set `API_ORIGIN` to use a different backend address. For a production-style local run, build and start the server:

```bash
npm run build
npm start
```

The server listens on `PORT` if set, otherwise port `8787`.

## Telegram setup (optional)

Set `TELEGRAM_BOT_TOKEN` and `TELEGRAM_CHAT_ID` in the Render dashboard or in your local environment. Never commit real bot credentials. Notifications are limited to the events listed in `NOTIFY_EVENTS`; by default these are form submissions (including contact messages) and simulated login attempts/results. Page views and clicks are counted but are not sent to Telegram by default.

To enable Telegram bot commands such as `/stats` and `/health`, register the webhook once the deployed site is available:

```bash
PUBLIC_URL=https://your-render-service.onrender.com npm run bot:webhook
```

Remove the webhook with:

```bash
npm run bot:webhook:delete
```

The webhook script uses `TELEGRAM_BOT_TOKEN` and `PUBLIC_URL` from the environment. Optional settings include `TELEGRAM_WEBHOOK_SECRET` and `NOTIFY_TIMEZONE`.

## API endpoints

| Method and path | Purpose |
| --- | --- |
| `GET /api/health` | Health status and Telegram configuration status |
| `GET /api/config` | Public site name and notification settings |
| `POST /api/telegram/notify` | Receives activity events and may send configured notifications |
| `POST /api/telegram/webhook` | Receives Telegram bot updates when a webhook is configured |
| `GET /api/stats` | In-memory counters; available only when `STATS_TOKEN` is configured and supplied as a bearer token |

Useful optional environment settings:

- `NOTIFY_EVENTS`: comma-separated events to send to Telegram.
- `NOTIFY_TIMEZONE`: timezone used to format notification timestamps.
- `NOTIFY_MIN_INTERVAL_MS`: minimum interval between Telegram messages.
- `STATS_TOKEN`: enables authenticated access to `/api/stats`.
- `SITE_NAME`: site name returned by `/api/config`.
