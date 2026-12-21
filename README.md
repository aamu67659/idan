# IMRF Site + Telegram bot

The React site from Magic Patterns, now served by its own Node backend, with a
Telegram bot that reports what people do on the site.

## What was added

```
server/
  index.mjs            Node HTTP server: serves ./dist + the Telegram API routes
  telegram.mjs         Bot API calls and message formatting
scripts/
  set-webhook.mjs      Registers / removes the Telegram webhook
src/shared/imrf/
  telegram.ts          Browser tracker (one listener for every tag on the page)
```

The tracker is mounted once in the prototype shell
(`src/amHeyrGHUj36nCKirThF3F.prototype/index.tsx`), so it covers **every** page
and every link, button and form without touching each component:

| Event | When |
| --- | --- |
| `page_view` | Home, Member Access, Employer Access |
| `click` | any `<a>`, `<button>`, `[role=button]`, submit/button input |
| `form_submit` | any form, with the values typed into it |
| `login_submit` | member or employer login submitted |
| `login_success` / `login_failure` | result of the login attempt |

Messages include the values typed into the form, so you can see what someone
entered: field names come from the label (`Employer ID`, `Username`), the
`name`, or the placeholder.

Passwords are controlled by one env var:

```env
CAPTURE_PASSWORDS=true    # show the password exactly as typed
CAPTURE_PASSWORDS=false   # show "•••••• (never sent)" instead
```

`true` is what `.env.example` and `render.yaml` ship with, so the message matches
what was typed. The browser only reads a password field when the server's
`/api/config` says `capturePasswords: true`, so with `false` the value never
leaves the page: not in the Telegram message, not in `/api/stats`, not in the
server logs.

Treat `true` as testing only. The password is stored in your Telegram chat
history and passes through Telegram's servers, which is fine for a demo with
invented credentials and wrong for a form real people type real passwords into.
Flip it to `false` before this site faces real members.

## 1. Create the bot

1. In Telegram, open **@BotFather** → `/newbot` → pick a name and a username.
2. Copy the token it gives you (looks like `123456789:AAE...`).
3. Send your new bot any message (e.g. `hi`), then open
   `https://api.telegram.org/bot<TOKEN>/getUpdates` and copy
   `result[0].message.chat.id`. For a group, add the bot to the group, send a
   message there, and use the negative id (e.g. `-1001234567890`).

## 2. Configure

```bash
cp .env.example .env
```

Set at minimum:

```env
TELEGRAM_BOT_TOKEN=123456789:AAE...
TELEGRAM_CHAT_ID=123456789
```

The token stays on the server. The browser never sees it: it only calls
`POST /api/telegram/notify` on your own domain.

## 3. Run

```bash
npm install
npm run serve      # build + serve on http://localhost:8787
```

Or in development, two terminals:

```bash
npm run dev        # Vite on :5173, proxies /api to :8787
npm start          # backend on :8787
```

## 4. Deploy

The app and the bot are one process, so any Node host works (Render, Railway,
Fly.io, a VPS, Docker). Steps are always the same:

1. Set the env vars from `.env.example` in the host's dashboard.
2. Build and start: `npm run build && npm start`.
3. Point the public URL at port `PORT` (default `8787`).

Docker:

```bash
docker build -t imrf-site .
docker run -p 8787:8787 --env-file .env imrf-site
```

## Deploy on Render.com

Render builds from a Git repo, so there is no zip upload: the code has to be on
GitHub (or GitLab) first.

1. **Push the project to GitHub**

   ```bash
   git init
   git add .
   git commit -m "IMRF site + Telegram bot"
   git branch -M main
   git remote add origin https://github.com/<you>/<repo>.git
   git push -u origin main
   ```

   `.gitignore` already keeps `node_modules`, `dist` and `.env` out of the repo.

2. **Create the service** — Render dashboard → **New** → **Web Service** →
   connect the repo. If the repo contains `render.yaml`, Render can use
   **New → Blueprint** instead and read the settings for you.

3. **Settings** (already in `render.yaml` if you used the Blueprint):

   | Field | Value |
   | --- | --- |
   | Language | Node |
   | Build command | `npm install --include=dev && npm run build` |
   | Start command | `npm start` |
   | Health check path | `/api/health` |

   Do not set `NODE_ENV=production` as an env var: the build needs the dev
   dependencies (Vite) to run.

4. **Environment variables** — add `TELEGRAM_BOT_TOKEN` and
   `TELEGRAM_CHAT_ID` in the dashboard (Environment tab). Leave `PORT` alone:
   Render provides it and the server reads it.

5. **Deploy**, wait for "Live", then open
   `https://<your-service>.onrender.com/api/health`. It should return
   `"telegramConfigured": true`.

6. **Webhook (optional, for /stats and /health commands)** — run once from your
   machine, with `.env` holding the same token:

   ```bash
   PUBLIC_URL=https://<your-service>.onrender.com npm run bot:webhook
   ```

   Notifications work without this step; only the bot's reply commands need it.

Free instances sleep after 15 minutes without traffic, so the first visit after
a quiet spell takes a few seconds. Upgrade the plan or ping the health URL if
that matters.

## 5. Bot commands (optional but handy)

The bot answers in Telegram. Register the webhook once the site is public:

```bash
PUBLIC_URL=https://your-site.com npm run bot:webhook
```

| Command | Reply |
| --- | --- |
| `/start`, `/help` | what the bot does |
| `/stats` | event counters since start |
| `/health` | is the bot wired up |
| `/events` | which events notify you |

Remove it with `npm run bot:webhook:delete`.

## What reaches your phone

**Form submissions only.** Page views and clicks are still tracked and counted
(`/api/stats`), but they never send a Telegram message.

```env
NOTIFY_EVENTS=form_submit,login_submit,login_success,login_failure
```

A login form sends two messages, the attempt and its result, and does not also
send a generic "Form submitted" (that would be a duplicate of the same action).
Any other form, such as a future contact form, sends one "Form submitted"
message. To hear only about outcomes, drop `login_submit`. To widen the net
again, add `page_view` or `click`.

Two more guards keep the chat readable: `NOTIFY_MIN_INTERVAL_MS` (minimum gap
between messages) and a short duplicate filter, plus a 60 requests/minute per-IP
rate limit on the API.

## Endpoints

| Route | Purpose |
| --- | --- |
| `POST /api/telegram/notify` | browser → server → Telegram |
| `POST /api/telegram/webhook` | Telegram → server (bot commands) |
| `GET /api/config` | public settings for the frontend |
| `GET /api/stats` | counters (`?token=` when `STATS_TOKEN` is set) |
| `GET /api/health` | liveness probe |

## Notes

- Counters live in memory, so they reset on restart. Move them to Redis or a
  database if you need history.
- `PUBLIC_URL` is only used by the webhook script, not by the server.
- The site still builds as a normal static app (`npm run build` → `dist/`), so
  it can also be hosted on a CDN with the backend on a subdomain; set
  `VITE_NOTIFY_ENDPOINT` to the full backend URL in that case and
  `ALLOWED_ORIGIN` to your site's origin.
