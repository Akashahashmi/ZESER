# ZESER — Voice-First Restaurant Discovery & Ordering

ZESER is a React/Vite + Express/TypeScript web application featuring voice-first restaurant discovery (OpenStreetMap Nominatim & Overpass), AI natural-language understanding (Google Gemini), multi-tier text-to-speech (ElevenLabs Free Plan with Gemini Charon and browser Web Speech fallbacks), Firebase Google Authentication, and PostgreSQL / Cloud SQL order persistence via Drizzle ORM.

## Live Demo

Try ZESER here: https://zeser-zero-fictional.ai.studio/

---

## 1. Prerequisites

1. **Docker Desktop / Docker Engine** (for containerized run):
   - **Windows**: Install [Docker Desktop for Windows](https://docs.docker.com/desktop/install/windows-install/) (with WSL 2 backend enabled) and ensure it is running before running `docker` commands.
   - **macOS**: Install [Docker Desktop for Mac](https://docs.docker.com/desktop/install/mac-install/) and launch it so the Docker daemon is active.
   - **Linux**: Install Docker Engine and ensure your user can run `docker` (or prefix commands with `sudo`).
2. **Git**: Needed to clone the repository (`git --version`).
3. **Network access**: Outbound HTTPS from the host/container is required for OpenStreetMap Overpass/Nominatim, Gemini API, ElevenLabs API, and Firebase public signing-key verification.
4. **Optional PostgreSQL / Cloud SQL database**: Required only if testing authenticated order history persistence (`/api/orders`). Without a database, ZESER still boots cleanly for restaurant discovery, menus, cart, voice interaction, and local demo confirmation.

---

## 2. Clone & Configure Environment Variables

### Clone the Repository
```bash
git clone https://github.com/Akashahashmi/ZESER.git
cd ZESER
```

### Create a Local `.env` File (Never Commit Secrets)
Copy `.env.example` to `.env` and fill in the values you want to enable. `.gitignore` and `.dockerignore` automatically exclude `.env` from Git and from the Docker image.

- **macOS / Linux (Bash / Zsh)**:
  ```bash
  cp .env.example .env
  ```
- **Windows (PowerShell)**:
  ```powershell
  Copy-Item .env.example .env
  ```
- **Windows (Command Prompt)**:
  ```cmd
  copy .env.example .env
  ```

### Environment Variable Reference (Names Only)

| Variable Name | Required? | Purpose & Feature Dependency |
| :--- | :--- | :--- |
| `PORT` | Optional (default `3000`) | TCP port the Express server binds to on `0.0.0.0`. Hosting platforms (such as Cloud Run) inject this automatically. |
| `APP_URL` | Optional | Public origin added to the `/api/*` CORS allowlist alongside `http://localhost:3000` and the request host. |
| `ALLOWED_ORIGINS` | Optional | Comma-separated list of additional origins allowed by `/api/*` CORS checks. |
| `GEMINI_API_KEY` | Recommended | Server-side Google Gemini API key powering `/api/assistant/understand` tool calling, Gemini `Charon` TTS fallback, and `/api/speech/transcribe`. Without it, ZESER uses local deterministic command parsing and browser speech fallback. |
| `ELEVENLABS_API_KEY` | Optional | Server-side ElevenLabs Free-plan API key for primary `/api/speech/tts` audio generation. Without it, ZESER falls back to Gemini `Charon` TTS or browser `SpeechSynthesis`. |
| `ELEVENLABS_VOICE_ID` | Optional | Premade Free-plan-compatible ElevenLabs voice ID (defaults to premade Adam). |
| `ELEVENLABS_MODEL_ID` | Optional | Free-plan-compatible ElevenLabs model ID (defaults to `eleven_flash_v2_5`). |
| `SQL_HOST` | Required for DB persistence | PostgreSQL / Cloud SQL host reachable from inside the container. |
| `SQL_USER` | Required for DB persistence | PostgreSQL runtime username used by Drizzle ORM (`src/db/index.ts`). |
| `SQL_PASSWORD` | Required for DB persistence | PostgreSQL runtime password. |
| `SQL_DB_NAME` | Required for DB persistence | PostgreSQL database name. |
| `SQL_ADMIN_USER` | Schema push only | Admin username used exclusively when running `npx drizzle-kit push --config=src/db/drizzle.config.ts`. |
| `SQL_ADMIN_PASSWORD` | Schema push only | Admin password used exclusively when pushing Drizzle schema migrations. |

---

## 3. Build & Run with Docker

### Step 1: Build the Production Image
The multi-stage `Dockerfile` builds the Vite frontend (`npm run build`), installs runtime-only dependencies (`--omit=dev --legacy-peer-deps`), runs as the non-root `node` user, exposes `PORT`, and configures a `HEALTHCHECK` against `/api/health`.

**macOS / Linux / Windows (same command):**
```bash
docker build -t zeser:latest .
```

### Step 2: Run the Container (Injecting `.env` at Runtime)

- **macOS / Linux / Windows PowerShell**:
  ```bash
  docker run --rm --name zeser -p 3000:3000 --env-file .env zeser:latest
  ```
- **Running without a `.env` file (inline flags, macOS / Linux)**:
  ```bash
  docker run --rm --name zeser -p 3000:3000 \
    -e PORT=3000 \
    -e GEMINI_API_KEY="YOUR_GEMINI_API_KEY" \
    -e ELEVENLABS_API_KEY="YOUR_ELEVENLABS_API_KEY" \
    zeser:latest
  ```
- **Running without a `.env` file (inline flags, Windows PowerShell)**:
  ```powershell
  docker run --rm --name zeser -p 3000:3000 `
    -e PORT=3000 `
    -e GEMINI_API_KEY="YOUR_GEMINI_API_KEY" `
    -e ELEVENLABS_API_KEY="YOUR_ELEVENLABS_API_KEY" `
    zeser:latest
  ```

### Step 3: Open ZESER
Visit **`http://localhost:3000`** in Chrome or Edge.

---

## 4. External Integrations & Requirements

| Integration | Configuration Source | Needs Credentials? | Needs Internet? | Behavior When Unconfigured / Offline |
| :--- | :--- | :--- | :--- | :--- |
| **OpenStreetMap Overpass & Nominatim** | No key required | No | Yes | Falls back cleanly to clearly labelled Sample Demo Restaurants when offline or rate-limited. |
| **Google Gemini (`@google/genai`)** | `GEMINI_API_KEY` | Yes (for live LLM/TTS) | Yes | Falls back to built-in deterministic command parser for ordering and browser `SpeechSynthesis` for audio. |
| **ElevenLabs Free Plan TTS** | `ELEVENLABS_API_KEY` | Yes (for ElevenLabs audio) | Yes | Falls back cleanly to Gemini `Charon` server TTS or browser `SpeechSynthesis`. |
| **Firebase Authentication (Google Sign-In)** | `firebase-applet-config.json` (public Web SDK config; `firebase-admin` verifies JWTs via Google public certs) | Public client config already included | Yes | Guest discovery, cart, and local demo confirmation work without signing in; saving/loading account order history requires signing in. |
| **Cloud SQL / PostgreSQL + Drizzle ORM** | `SQL_HOST`, `SQL_USER`, `SQL_PASSWORD`, `SQL_DB_NAME` | Yes (for order persistence) | Depends on DB host | Server still boots (`GET /api/health` returns `databaseConfigured: false`); `/api/orders` returns `503` while guest checkout continues locally. |

If pointing at a fresh PostgreSQL database, push the Drizzle schema (`users` and `orders` tables) once before signing in to save orders:
```bash
npx drizzle-kit push --config=src/db/drizzle.config.ts
```

---

## 5. Basic Functionality Checks for Judges

### API & Container Health Checks
- **macOS / Linux**:
  ```bash
  curl http://localhost:3000/api/health
  curl http://localhost:3000/api/config
  curl -i http://localhost:3000/api/orders
  ```
- **Windows PowerShell**:
  ```powershell
  Invoke-RestMethod http://localhost:3000/api/health
  Invoke-RestMethod http://localhost:3000/api/config
  try { Invoke-WebRequest http://localhost:3000/api/orders } catch { $_.Exception.Response.StatusCode }
  ```
Expected results:
- `/api/health` -> `200 OK` with `{"status":"ok","service":"zeser",...}`
- `/api/config` -> `200 OK` showing configured providers without exposing any secret values
- `/api/orders` (without `Authorization: Bearer <token>`) -> `401 Unauthorized`

### Browser End-to-End Walkthrough
1. Open `http://localhost:3000` in Chrome or Edge and verify the opening intro animation completes at the top of the hero page.
2. Allow **Location** (or click a city preset such as `Indiranagar, Bengaluru`) and verify nearby restaurants load.
3. Allow **Microphone** access (or type `"Find vegetarian biryani"` in the command bar) and verify ZESER responds and speaks.
4. Open a restaurant menu, add items to the cart, open checkout, and confirm a demo order in the confirmation dialog.
5. *(Optional, requires reachable PostgreSQL + schema pushed)* Sign in with Google (`Sign in`), place an order, reload the page, and confirm saved orders persist in your account drawer.

---

## 6. Troubleshooting

- **Missing credentials (`GEMINI_API_KEY`, `ELEVENLABS_API_KEY`, or `SQL_*`)**:
  - Check `GET /api/config` (`hasGeminiKey`, `hasElevenLabsKey`, `ttsProvider`) and `GET /api/health` (`databaseConfigured`).
  - Confirm `--env-file .env` was passed to `docker run` and that `.env` has no extra quotes or trailing spaces.
- **Port conflict (`port is already allocated` on `3000`)**:
  - Map a different host port: `docker run --rm -p 3001:3000 --env-file .env zeser:latest` (open `http://localhost:3001`), or override `PORT`:
    `docker run --rm -p 8080:8080 -e PORT=8080 --env-file .env zeser:latest`.
- **Database connectivity (`Could not load orders` / timeout inside Docker)**:
  - Inside a container, `SQL_HOST=localhost` points to the container itself, not your host PC. If PostgreSQL or the Cloud SQL Auth Proxy runs on your host machine, set `SQL_HOST=host.docker.internal` (Windows/macOS) or add `--add-host=host.docker.internal:host-gateway` on Linux.
  - Ensure `users` and `orders` tables exist by running `npx drizzle-kit push --config=src/db/drizzle.config.ts`.
  - If using Google Cloud SQL private IP, connect through Cloud SQL Auth Proxy rather than exposing the private IP directly.
- **Voice-provider failures or blocked audio/mic**:
  - Browsers restrict `SpeechRecognition` and microphone access to `http://localhost` or `https://` origins; open `http://localhost:3000` (not `0.0.0.0:3000`) in Chrome or Edge.
  - If ElevenLabs quota/auth fails or `ELEVENLABS_API_KEY` is unset, ZESER automatically falls back to Gemini `Charon` TTS or browser `SpeechSynthesis` and displays a Retry / text fallback notice without breaking ordering.

---

## 7. Local Development (Without Docker)
```bash
npm install
npm run dev
```
Production build and start without Docker:
```bash
npm run build
NODE_ENV=production npm start
```
