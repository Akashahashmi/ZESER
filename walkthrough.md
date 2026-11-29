# Security Summary

This walkthrough documents the production-readiness and security audit findings resolved across ZESER (`server.ts`, database helpers, and React components).

## Files Reviewed & Hardened
- `server.ts` — Express server, security headers, strict CORS allowlist, JSON `Content-Type` enforcement, route-scoped body size limits, sliding-window rate limiting, OpenStreetMap Overpass/Nominatim sanitization, Gemini assistant input bounding & tool allowlisting, TTS error sanitization, authoritative order pricing/status verification, and global error handling.
- `src/db/index.ts` & `src/db/users.ts` — Cloud SQL configuration readiness helper (`isDatabaseConfigured`) and reference conflict protection (`OrderConflictError`) preventing cross-user order collisions.
- `src/middleware/auth.ts` & `src/lib/firebase-admin.ts` — Firebase ID token verification for protected `/api/orders` endpoints.
- `src/data/demoRestaurants.ts` — Canonical menu item catalog (`getCanonicalMenuItemById`) for authoritative server-side order pricing.
- `src/utils/safeUrl.ts`, `src/components/RestaurantDetail.tsx`, `src/components/RestaurantResults.tsx`, `src/components/VoiceAssistant.tsx` — External URL scheme sanitization blocking `javascript:` and `data:` links before rendering.

## Issues Resolved

| Severity | Finding | Resolution | Status |
| :--- | :--- | :--- | :--- |
| High | Client-trusted order prices, fees, taxes, totals, and status on `POST /api/orders` | Recomputed item prices via `getCanonicalMenuItemById`, clamped integer quantities (`1..50`), computed delivery fee (`₹35`/`₹0`), 5% demo GST, total, and authoritative status exclusively on the server in `server.ts`. | Fixed |
| High | Cross-user order reference collision silently ignored (`onConflictDoNothing`) in `src/db/users.ts` | Replaced blind `onConflictDoNothing` with an explicit ownership check on `referenceId`: idempotent for the owning user, and throws `OrderConflictError` (`HTTP 409`) if another user already owns that reference. | Fixed |
| High | Unsafe URL scheme injection (`javascript:` / `data:`) via OpenStreetMap `website` tags or grounding links | Added `sanitizeExternalHttpUrl` in `src/utils/safeUrl.ts` permitting only `http:` and `https:` protocols, enforced both on the Overpass server response in `server.ts` and in `RestaurantDetail.tsx`, `RestaurantResults.tsx`, and `VoiceAssistant.tsx`. | Fixed |
| Medium | Missing security headers, wildcard/unrestricted CORS, unscoped 6 MB body limit, and missing `Content-Type` enforcement | Added `X-Content-Type-Options`, `Referrer-Policy`, `X-DNS-Prefetch-Control`, `Permissions-Policy`, `Cross-Origin-Opener-Policy: same-origin-allow-popups`, conditional `Strict-Transport-Security`, explicit `/api/*` origin allowlist (`403` on untrusted origins), `415` JSON `Content-Type` check, and `256kb` default limit (`6mb` scoped strictly to `/api/speech/transcribe`). | Fixed |
| Medium | Unbounded AI context payloads, unvalidated tool arguments, and premature `submitOrder` execution | Bounded `message` (`<= 600` chars), `restaurants`, `cart`, `menu`, and `history` arrays; enforced an explicit tool allowlist (`ALLOWED_ASSISTANT_TOOLS`) with clamped arguments; prevented `submitOrder` from bypassing the confirmation modal (`beginCheckout` fallback when `isConfirmOpen` is false). | Fixed |
| Medium | Unbounded API endpoints & raw upstream error forwarding in TTS/orders routes | Added sliding-window rate limiters across `/api/places/*`, `/api/assistant/understand`, `/api/speech/*`, and `/api/orders`; stripped raw upstream error strings from `/api/speech/tts` and `/api/orders` responses; added `503` readiness guard when DB env vars are unset and global error middleware. | Fixed |

## Safeguards Verified
- **Secrets Isolation**: All server credentials (`GEMINI_API_KEY`, `ELEVENLABS_API_KEY`, `SQL_*`) stay server-side in `process.env`; `.env*` is gitignored; client bundles in `dist/assets/` contain zero server keys and no source maps.
- **Authentication & Token Handling**: Firebase Auth ID tokens are kept in memory via `AuthContext.tsx` (`getIdToken()`), never persisted in `localStorage` or `sessionStorage`, and verified via `adminAuth.verifyIdToken` in `src/middleware/auth.ts`.
- **SQL Injection Resistance**: Cloud SQL queries in `src/db/users.ts` use parameterized Drizzle ORM queries (`eq`, `innerJoin`, `.values(...)`) with zero raw SQL string interpolation.
- **XSS Prevention**: UI renders plain JSX text throughout; no `dangerouslySetInnerHTML`, `eval`, or `new Function` calls exist in `src/`.

---

## PoC Verification

### 1. Order Price Tampering & Cross-User Reference Hijacking (`POST /api/orders`)
- **Attack Vector (Before Fix)**:
  1. An authenticated client intercepts `POST /api/orders` and alters `menuItem.priceInr` / `totalInr` to `1` (`₹1` for a ₹340 biryani) or sets a spoofed `status: "Paid & Dispatched"`, OR submits a `referenceId` already owned by another user.
  2. Previously, `server.ts` accepted `subtotalInr`, `totalInr`, and `status` directly from `req.body`, and `createOrderForUser` used `.onConflictDoNothing()`, returning `201 Created` echoing the requester's payload even if another user owned that `referenceId`.
- **Verification Trace (After Fix)**:
  1. `server.ts` (`POST /api/orders`) ignores client pricing/status fields, resolves every submitted `menuItem.id` against `CANONICAL_MENU_MAP` via `getCanonicalMenuItemById` (`src/data/demoRestaurants.ts`), rejects unknown IDs with `400`, validates integer quantities (`1..50`), recomputes `subtotalInr`, `demoDeliveryFeeInr` (`35` delivery / `0` pickup), `demoTaxesInr` (`Math.round(subtotalInr * 0.05)`), and `totalInr`, and sets `status = 'Demo Confirmation Recorded (No Live Partner Dispatch)'`.
  2. `src/db/users.ts` (`createOrderForUser`) queries existing rows by `referenceId` first: if `existing.userId !== dbUser.id`, it throws `OrderConflictError`, which `server.ts` maps to `HTTP 409 Conflict`.

### 2. Malicious External Link Injection (`javascript:` / `data:` URLs)
- **Attack Vector (Before Fix)**:
  1. OpenStreetMap `tags.website` or `tags['contact:website']` could contain `javascript:alert(document.domain)` or `data:text/html,...`.
  2. Previously, `/api/places/search` passed `tags.website` straight to `RestaurantDetail.tsx` (`<a href={restaurant.website}>`), enabling script execution upon link click.
- **Verification Trace (After Fix)**:
  1. `sanitizeExternalHttpUrl` in `src/utils/safeUrl.ts` parses the candidate string with `new URL(...)` and returns `undefined` unless `parsed.protocol === 'http:' || parsed.protocol === 'https:'`.
  2. Enforced on the server in `server.ts` (`/api/places/search`) before returning `website`, and enforced again defensively in `RestaurantDetail.tsx`, `RestaurantResults.tsx`, and `VoiceAssistant.tsx` before rendering any external `<a>` element.

### 3. Unauthenticated Access, Forged Cross-Origin Requests & Confirmation Bypass
- **Verification Trace**:
  1. **Missing Auth Token**: `GET /api/orders` and `POST /api/orders` invoke `requireAuth` (`src/middleware/auth.ts`), returning `401 Unauthorized` when `Authorization: Bearer <idToken>` is absent or invalid.
  2. **Untrusted Cross-Origin Requests**: Requests to `/api/*` with a non-allowlisted `Origin` header (e.g., `https://evil.example`) are blocked with `403 Forbidden` (`Cross-origin request denied.`).
  3. **Premature AI Checkout Confirmation**: In `server.ts` (`/api/assistant/understand`), `sanitizeAssistantAction` checks `contextMeta.isConfirmOpen`; if `false`, any `submitOrder` function call emitted by the model is downgraded to `beginCheckout`, guaranteeing that explicit user confirmation in `OrderConfirmationModal` cannot be bypassed.
