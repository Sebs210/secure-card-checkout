# Secure Card Checkout

A credit-card payment checkout: a React Native app that walks a customer through
seven screens, and a NestJS API that reserves stock, charges the card through a
payment provider's sandbox, and assigns the delivery.

| | |
|---|---|
| **Backend** | NestJS 11 · TypeScript 5.9 · Prisma 7 · PostgreSQL 17 · hexagonal architecture |
| **Mobile** | React Native 0.86 · React 19.2 · Redux Toolkit · encrypted persistence |
| **Tests** | **660 tests.** API 99.53% statements · Mobile 96.78% statements |
| **Deployment** | AWS Lambda + API Gateway + Neon Postgres, live and verified end to end |

---

## Evaluating this submission

Three ways to check it, from zero setup to full local build.

**1. Look — no install needed.** The seven screens, captured on an emulator
running the shipped APK against the live cloud backend:

| 1. Splash | 2. Products | 3. Cart | 4. Checkout |
|:---:|:---:|:---:|:---:|
| ![Splash](docs/screenshots/1-splash.png) | ![Products](docs/screenshots/2-products.png) | ![Cart](docs/screenshots/3-cart.png) | ![Checkout](docs/screenshots/4-checkout.png) |

| 5. Card backdrop (VISA detected) | 6. Payment summary | 7. Approved |
|:---:|:---:|:---:|
| ![Card](docs/screenshots/5-card-backdrop.png) | ![Summary](docs/screenshots/6-summary-backdrop.png) | ![Result](docs/screenshots/7-result-approved.png) |

**2. Try the live API — no install needed.** The backend is deployed and
answering right now:

- Swagger UI: **https://icd2dubh55.execute-api.us-east-1.amazonaws.com/docs**
- `GET /products`, `POST /checkout/quote`, `POST /payments`, `GET /payments/{id}`

**3. Run the app.** Install the signed APK on an Android phone or emulator — it
talks to the live API above, so no backend setup is needed:

```
artifacts/app-release.apk        (Android 7.0+, ~66 MB)
```

Then walk the flow with the sandbox test cards:

| Card number | Result |
|---|---|
| `4242 4242 4242 4242` | **Approved** |
| `4111 1111 1111 1111` | **Declined** (unhappy path → toast) |
| any expiry in the future, any 3-digit CVV | accepted by the sandbox |

Full build-and-run instructions are under [Running it](#running-it).

> **A note on the live URL.** The AWS account hosting it is on a 6-month Free
> Plan that closes in late July 2026, so the URL is up for the evaluation window.
> If it ever stops answering, everything runs locally in minutes — or redeploys
> with one script in `apps/api/deploy/`.

---

## Table of contents

- [Evaluating this submission](#evaluating-this-submission)
- [What it does](#what-it-does)
- [Running it](#running-it)
- [Test results](#test-results)
- [Verified on a device, not just in tests](#verified-on-a-device-not-just-in-tests)
- [Architecture](#architecture)
- [The payment flow, and why it is shaped this way](#the-payment-flow-and-why-it-is-shaped-this-way)
- [Security](#security)
- [Deployment](#deployment)
- [Things I found along the way](#things-i-found-along-the-way)
- [What I would do next](#what-i-would-do-next)

---

## What it does

The seven steps the brief asks for:

1. **Splash** — animated, drawn in JavaScript. Doubles as the window in which the
   catalog and checkout session are fetched, so the first real screen is already
   populated.
2. **Home of products** — six products with live availability, a sold-out badge
   and a low-stock warning.
3. **Select product** — add 1 to N units, capped at what is actually on the shelf.
4. **Checkout** — contact and delivery details, then a *Pay with credit card*
   button that opens a Material backdrop.
5. **Credit card info** — validated with Luhn, brand detection and expiry rules.
   The Visa and Mastercard marks appear the instant the brand becomes knowable.
6. **Payment summary** — a second backdrop showing the amounts, then the charge.
   The unhappy path raises a toast.
7. **Final transaction status** — approved, declined, error or voided, with the
   transaction number, and back to the store.

The app survives being killed mid-payment: a `PENDING` transaction resumes
polling on the next cold start.

---

## Running it

### Prerequisites

| Tool | Version | Why |
|---|---|---|
| Node | **≥ 22.11.0** | React Native 0.86 refuses to build on less |
| JDK | 17 | Gradle 9.3.1 + Kotlin 2.1.20 |
| Android SDK | platform 36, build-tools 36.0.0, NDK 27.1.12297006 | RN 0.86's template |
| Docker | any | local Postgres |

```bash
node --version   # must be >= 22.11.0
```

### Backend

```bash
cd apps/api
cp .env.example .env          # then fill in the payment provider's sandbox keys
npm ci
npx prisma generate

docker compose up -d postgres # from the repository root
npx prisma migrate deploy
npm run build && node dist/infrastructure/persistence/prisma/seed

npm run start:dev             # http://localhost:3000, Swagger at /docs
```

Or the whole thing at once, from the repository root:

```bash
docker compose up --build
```

### Mobile

```bash
cd apps/mobile
npm ci

npm start                     # Metro
npm run android               # in a second terminal
```

On the Android emulator the app talks to `http://10.0.2.2:3000`, which is how the
emulator reaches the host machine's `localhost`. A release build talks to the
deployed backend instead — see [Deployment](#deployment).

### Tests

```bash
cd apps/api    && npm run test:cov
cd apps/mobile && npm run test:cov
```

Both suites fail if coverage drops below 80%; the threshold is enforced in
`jest.config`, not merely reported.

### The signed APK

Already built, at [`artifacts/app-release.apk`](artifacts/). To rebuild:

```bash
cd apps/mobile/android
./gradlew assembleRelease
# app/build/outputs/apk/release/app-release.apk
```

The release keystore is committed on purpose so the artifact is reproducible.
A real project would inject the signing credentials from a CI secret store.

---

## Test results

Both thresholds are set to 80% and enforced. Reproduce with `npm run test:cov`.

### Backend — 311 tests, 22 suites

```
-----------------------------------|---------|----------|---------|---------|
File                               | % Stmts | % Branch | % Funcs | % Lines |
-----------------------------------|---------|----------|---------|---------|
All files                          |   99.53 |    90.98 |     100 |   99.51 |
 application                       |     100 |      100 |     100 |     100 |
 application/use-cases             |     100 |      100 |     100 |     100 |
 domain/catalog                    |     100 |      100 |     100 |     100 |
 domain/delivery                   |     100 |      100 |     100 |     100 |
 domain/payment                    |     100 |      100 |     100 |     100 |
 domain/pricing                    |     100 |      100 |     100 |     100 |
 domain/shared                     |   98.27 |      100 |     100 |   98.27 |
 infrastructure/config             |     100 |       75 |     100 |     100 |
 infrastructure/gateway            |    97.80 |    94.59 |     100 |   97.77 |
 infrastructure/http               |     100 |    77.77 |     100 |     100 |
 infrastructure/persistence/prisma |     100 |    86.95 |     100 |     100 |
 infrastructure/system             |     100 |      100 |     100 |     100 |
-----------------------------------|---------|----------|---------|---------|
Test Suites: 22 passed, 22 total
Tests:       311 passed, 311 total
```

Every use case and every domain entity is at 100%. The whole business flow runs
against in-memory repositories and a fake gateway, so the suite finishes in about
five seconds without Docker.

### Mobile — 349 tests, 21 suites

```
-----------------------------|---------|----------|---------|---------|
File                         | % Stmts | % Branch | % Funcs | % Lines |
-----------------------------|---------|----------|---------|---------|
All files                    |   96.78 |    89.27 |   94.83 |    96.70 |
 app/encrypt-transform.ts    |     100 |      100 |     100 |     100 |
 app/secure-key.ts           |     100 |      100 |     100 |     100 |
 app/store.ts                |     100 |      100 |     100 |     100 |
 app/uuid.ts                 |     100 |      100 |     100 |     100 |
 data/checkout-api.ts        |     100 |      100 |     100 |     100 |
 data/http.ts                |   97.05 |    96.42 |   88.88 |     100 |
 domain/card.ts              |     100 |    98.36 |     100 |     100 |
 domain/money.ts             |     100 |      100 |     100 |     100 |
 features/cart/*             |     100 |      100 |     100 |     100 |
 features/checkout/*         |   96.29 |    85.71 |   96.15 |   95.83 |
 features/products/*         |     100 |    88.23 |     100 |     100 |
 screens/*                   |   96.42 |    88.23 |   96.15 |   95.94 |
 ui/components/*             |   95.31 |    86.53 |   94.11 |   95.00 |
-----------------------------|---------|----------|---------|---------|
Test Suites: 21 passed, 21 total
Tests:       349 passed, 349 total
```

Some tests worth pointing at:

- **`signature.service.spec.ts`** pins the integrity signature to the exact
  worked example the payment provider publishes. If the concatenation order ever
  changes, every charge in production would be rejected, and this test would say
  so first.
- **`architecture.spec.ts`** fails the build if any file under `domain/` imports
  Nest, Prisma, axios, or an outer layer. The hexagon's inner boundary is
  enforced, not merely documented.
- **`finalize-transaction.use-case.spec.ts`** proves settlement is idempotent.
  The webhook and the polling reconciliation race on every single payment.
- **`store.spec.ts`** asserts that what reaches AsyncStorage is ciphertext, and
  that the product id it was given never appears in it.

---

## Verified on a device, not just in tests

The whole flow was driven on an Android emulator (API 35) against the real
sandbox, and the results checked in Postgres:

```
Payment approved
Transaction number  SCC-F0225251-7997-4C8B-AF4D-C9DA6E845230
Amount              $ 861.300
Card                VISA •••• 4242
```

```sql
-- what the database says about that transaction
status = APPROVED   totalInCents = 86130000
card   = {"brand": "VISA", "lastFour": "4242", "installments": 1}
-- the delivery it produced
ASSIGNED | buyer@example.com | 2 × KBD-001
-- stock, which went 11 -> 9
```

Two things this proved that no unit test could:

**The Android Keystore really does back the AES key.** On first launch,
`RNKeychainManager` reports `No entry found for service` and then
`Selected storage: KeystoreAESGCM_NoAuth`.

**The persisted state really is unreadable.** After a force-stop the cart
survives, and pulling the app's SQLite file off the device shows only ciphertext:

```
persist:secure-card-checkout -> {"cart":"U2FsdGVkX1/TqcjuZ4B7zTVxcnk…",
                                 "checkout":"U2FsdGVkX19unLvfysGdsRR8…"}
```

`U2FsdGVk` is base64 for `Salted__`, crypto-js's AES header. Neither
`prod_keyboard` nor `quantity` appears anywhere in the file.

It also found three defects that 337 passing tests had not — see
[Things I found along the way](#things-i-found-along-the-way).

---

## Architecture

### Backend: hexagonal, and enforced

```
apps/api/src/
├── domain/           pure TypeScript. No Nest, no Prisma, no HTTP.
│   ├── shared/       Money (integer cents), DomainError, DeliveryAddress
│   ├── catalog/      Product + its repository port
│   ├── payment/      Transaction aggregate, status machine + port
│   ├── delivery/     Delivery + port
│   └── pricing/      FeePolicy
├── application/      use cases, orchestrating the domain through ports
│   ├── ports/        PaymentGateway, UnitOfWork, Clock, IdGenerator
│   └── use-cases/    seven of them
└── infrastructure/   the only layer that knows the outside world exists
    ├── http/         controllers, DTOs, the exception filter
    ├── persistence/  Prisma adapters + a serializable unit of work
    ├── gateway/      the provider's HTTP API + the signature scheme
    └── system/       clock, id generator
```

Dependencies point inwards, always. `app.module.ts` is the composition root: the
one file that decides which concrete class satisfies which port. Because the
domain and the application layers know nothing of Nest, they are unit tested
without a container, a database or a network.

Two consequences worth calling out:

- The `Clock` and `IdGenerator` are ports, so tests assert exact timestamps and
  exact references rather than tolerating drift.
- `PaymentGateway` is expressed in *our* vocabulary. No provider name, no HTTP,
  no signature scheme leaks through it. Swapping processors means writing one
  new adapter and changing one line of `app.module.ts`.

### Mobile: Flux, kept honest

```
apps/mobile/src/
├── app/          store, encrypted persistence, the Keystore-backed key
├── domain/       card validation, money formatting — pure functions
├── data/         our API, and the provider's tokenization endpoint
├── features/     products, cart, checkout — slice + selectors + components
├── screens/      the seven screens
└── ui/           theme tokens, the responsive scale, shared components
```

Component → thunk → action → reducer → selector → component. No business logic
in a screen; no `useState` holding anything the store should own.

The one deliberate exception: **the card number and CVV live in the card form's
local state and nowhere else.** Putting them in Redux would mean the encrypted
persistence layer would faithfully encrypt and keep them. They are gone the
moment the sheet unmounts.

---

## The payment flow, and why it is shaped this way

```
  app                          our API                     provider
   │                              │                            │
   │  GET /checkout/session       │                            │
   ├─────────────────────────────►│  GET /merchants/{pubkey}   │
   │  ◄── url + public key ───────┤◄──────────────────────────►│
   │                              │                            │
   │  POST /tokens/cards  (PAN + CVV go straight here)         │
   ├───────────────────────────────────────────────────────────►
   │  ◄────────────────── tok_… ────────────────────────────────┤
   │                              │                            │
   │  POST /payments {token}      │ 1. reserve stock           │
   ├─────────────────────────────►│ 2. create PENDING txn      │
   │  ◄── {id, reference, PENDING}│ 3. sign + POST /transactions
   │                              ├───────────────────────────►│
   │  GET /payments/{id}  (poll)  │                            │
   ├─────────────────────────────►│  GET /transactions/{id}    │
   │  ◄── APPROVED ───────────────┤◄───────────────────────────┤
   │                              │ 4. confirm stock           │
   │                              │ 5. assign the delivery     │
```

**The card never touches our backend.** The app tokenizes it directly against the
provider using the public key it was handed by `/checkout/session`. Our server
only ever sees `tok_…`. This is what the provider's own documentation
recommends, and it keeps the backend out of PCI-DSS scope.

**The app ships with no provider URL or key baked in.** It asks
`GET /checkout/session` for them. Rotating a key therefore never requires a new
app release.

**The order total is computed from the catalog, never from the client.** The DTO
has no `amount` field, and `forbidNonWhitelisted` rejects a request that tries to
smuggle one in. The summary screen calls `POST /checkout/quote` for the same
server-side figure — reimplementing the fee policy in the app would drift the
first time the free-shipping threshold moved, and the customer would be quoted
one total and charged another.

**Stock is reserved, not decremented.** A product carries `stock` and
`reservedStock`; only the difference is sellable. A `PENDING` payment therefore
holds its units without overselling them or hiding the product from the catalog.
Approval confirms the reservation; any terminal failure releases it.

**Card authorisation is asynchronous.** I verified this against the live sandbox:
`POST /transactions` answers `PENDING` and the terminal status lands seconds
later. So the app polls `GET /payments/{id}`, which reconciles against the
provider on read, and the webhook does the same from the other direction. They
race on every payment. `Transaction.settle()` returns `false` on a same-status
re-settle, which short-circuits before any stock is touched — that is what makes
the whole thing idempotent.

**A failed charge is not the same as an unknown one.**

| The provider says | What it means | What we do |
|---|---|---|
| 4xx | The request was understood and refused. No charge exists. | Fail the transaction, release the stock. |
| 429, 5xx, timeout | The outcome is *unknown*. The charge may exist. | Leave it `PENDING`. Releasing the stock could mean shipping nothing for a payment that later settles. |

A `PENDING` transaction that never received a gateway id expires after ten
minutes, on read, and releases its stock. There is no cron on Lambda, so the
sweep happens where the reader already is.

**`POST /payments` is idempotent.** The app mints one `Idempotency-Key` per order
and reuses it across retries, so retrying after a declined card cannot
double-charge.

**Two concurrent checkouts cannot both reserve the last unit.** The unit of work
runs at `SERIALIZABLE` isolation and retries the loser of a serialization
conflict, up to three times. The charge itself happens *outside* the database
transaction: a network round-trip while holding row locks is how a payment API
deadlocks under load.

### API

| | | |
|---|---|---|
| `GET` | `/products` | catalog with live availability |
| `GET` | `/checkout/session` | tokenization URL + public key + acceptance tokens |
| `POST` | `/checkout/quote` | price a cart, fees included, reserving nothing |
| `POST` | `/payments` | reserve, open a PENDING transaction, charge |
| `GET` | `/payments/:id` | status, reconciled against the provider if pending |
| `POST` | `/payments/webhook` | inbound events, checksum verified |
| `GET` | `/health` · `/docs` | liveness · Swagger |

---

## Security

**The card.** The PAN and CVV go from the text field straight to the provider
over TLS. They are never dispatched to Redux, never sent to our backend, never
written to disk. What is persisted is `{brand, lastFour, installments}` — I check
this in the database in `chore(api): …verified against the live sandbox`, and in
`checkout.slice.spec.ts` I assert the serialized store contains neither the PAN
nor a `cvv` key.

**The persisted state.** AsyncStorage is a plaintext SQLite file, readable from
an adb backup or a rooted device. The `cart` and `checkout` slices are therefore
encrypted with **AES-256-CBC** before they reach it. The key is generated on
first launch from the platform CSPRNG and stored in the **Android Keystore** —
never in the bundle, never in source control.

React Native ships no Web Crypto, so `globalThis.crypto` exists only because
`react-native-get-random-values` is imported in `index.js`. Without it the code
*throws* rather than falling back to `Math.random`, which would produce a
guessable key. A slice that cannot be decrypted — rotated key, tampered payload —
is dropped, not thrown on: crashing on every launch is a worse failure.

**Secrets.** The private key, the integrity secret and the events secret are
server-only and validated at boot; the process refuses to start without them. A
missing integrity secret would otherwise surface hours later as every charge
being rejected. `GET /checkout/session` is asserted to expose none of them.

**Webhooks.** Every inbound event's checksum is verified against the events
secret with a constant-time comparison before anything is trusted. An unverified
event is indistinguishable from an attacker POSTing `{"status":"APPROVED"}` for
their own transaction. Every other path returns 2xx, because any non-2xx makes
the provider retry.

**The gateway's transaction id is never exposed** to the client, and neither is a
product's physical or reserved stock — that would let a client infer how many
payments are in flight.

---

## Deployment

The backend runs on **AWS Lambda behind a Function URL**, with **Neon** for
Postgres. This costs **$0/month, permanently**, which took some care:

- AWS reorganised its free tier on **15 July 2025**. Accounts created after that
  date get a six-month plan with credits, not the old twelve-month per-service
  free tier. What survives, on every account, is the **Always Free** tier.
- Lambda is Always Free: 1M requests and 400,000 GB-seconds a month, forever.
- **A Function URL adds no per-request charge.** API Gateway's free tier lapses
  after twelve months and then costs $1 per million requests. So: Function URL.
- The function is packaged as a **zip, not a container image**. Container images
  require ECR, whose free tier is twelve months only.
- **RDS, Aurora, App Runner and Fargate are never free forever.** Aurora
  Serverless can scale compute to zero but still bills for storage. Hence Neon,
  whose free tier is permanent and whose Postgres scales to zero.
- Prisma 7 compiles a **query compiler** instead of shipping a Rust engine, so
  there is no native binary to match against the Lambda runtime — the usual
  `binaryTargets` dance is simply gone.
- CloudWatch Logs is the only thing that could ever produce a bill (5 GB free,
  and Lambda logs forever by default). The deploy script caps retention at seven
  days.

### Getting past a locked-down AWS account

Reaching a public URL on this account took three attempts, and the journey is
worth recording because it is entirely about a new-account restriction, not the
application.

1. **Lambda Function URL** — `403 AccessDeniedException`, even with
   `AuthType: NONE` and a resource policy allowing `lambda:InvokeFunctionUrl` to
   everyone. I proved this is account-level by deploying a hello-world function
   with the same policy: also 403. Accounts on AWS's post-July-2025 Free Plan
   block anonymous Function URL invocation, and there is no API for it in
   `aws-cli` 2.35.
2. **CloudFront + OAC** — the correct long-term fix (CloudFront signs each origin
   request, so the anonymous path disappears). The origin signature was rejected
   and could not be diagnosed without CloudFront access logs. A directly
   SigV4-signed request to the same function URL returns 200, so the function is
   fine; the OAC handshake was the sticking point.
3. **API Gateway HTTP API** — works. It invokes the Lambda through its own
   resource permission rather than the public function URL, sidestepping both the
   account block and OAC entirely. A proxy integration forwards every route and
   method to the same Nest app.

**Live API:** `https://icd2dubh55.execute-api.us-east-1.amazonaws.com`
(Swagger at `/docs`.) Verified end to end from the cloud: tokenize a card, POST a
payment, poll it from PENDING to APPROVED, all against the real sandbox.

> This account is on the 6-month Free Plan, which closes in late July 2026, so
> the URL is live for the evaluation window rather than forever. API Gateway's
> free tier is 12 months — more than enough here — versus a Function URL's zero
> per-request cost. All three scripts are in `apps/api/deploy/`; the CloudFront
> one is the path to finish for a durable $0 deployment.

```powershell
cd apps/api
$env:PAYMENT_API_URL = '...'          # and the four keys, see .env.example
./deploy/deploy.ps1 -DatabaseUrl "postgresql://…-pooler…/db?sslmode=require" `
    -MigrationDatabaseUrl "postgresql://…(direct, no -pooler)…"
./deploy/front-with-apigateway.ps1
```bash
node scripts/set-api-url.mjs https://xxxx.lambda-url.us-east-1.on.aws/
cd apps/mobile/android && ./gradlew assembleRelease
```

A `Dockerfile` and a `docker-compose.yml` are included too, and the API runs as a
non-root user with a healthcheck.

---

## Things I found along the way

Four claims I checked rather than assumed, each of which changed the code:

**The provider's documentation contradicts itself on the webhook checksum.** It
publishes a worked example, and the checksum it prints is *not* the SHA-256 of
the string it prints beside it (their value starts `3476DDA5…`; the true digest
is `5a18ec5e…`). I verified this by hand. The test therefore pins the digest the
documented *algorithm* actually yields; using their published value would have
encoded their typo as truth. The integrity-signature example, by contrast, checks
out exactly, and is pinned as published.

**The sandbox rejects unknown cards at tokenization, not at charge time.** The
common summary — "any card other than the two test PANs yields a final status of
`ERROR`" — is wrong. It returns HTTP 422 from `POST /tokens/cards`. That decides
*where* the mobile app has to surface the error, and it is why `tokenizeCard`
translates a 422 into an actionable message.

**Signing a non-primitive would have weakened the webhook check.** `String({})`
is the constant `"[object Object]"`, so any event carrying an object at a signed
path would have hashed identically. `resolvePath` now refuses anything that is
not a primitive. ESLint's `no-base-to-string` found this; it is not a rule I
would have thought to look for.

**A new AWS account blocks public Lambda Function URLs, and says nothing about
it.** The URL answers `403 AccessDeniedException` with `AuthType: NONE` and a
resource policy allowing `lambda:InvokeFunctionUrl` to `*`. Nothing in the
response, the policy, or the CLI hints at why. I isolated it by deploying a
hello-world function in the same account with the same policy: also 403. So it is
the account, not the code — accounts on AWS's post-July-2025 Free Plan block it,
and no API exists to turn it off. The fix was API Gateway, which
invokes the Lambda by its own permission rather than the blocked public URL.

**React Native has no `crypto`.** I grepped `Libraries/Core` rather than trusting
it. crypto-js 4.2 throws when it finds no CSPRNG, so this would have failed at
runtime, on device, at the moment the user first opened the app.

Three defects of my own, none of which 337 passing unit tests caught, and all of
which ten minutes of tapping through the app on a device did:

- **A rejected payment stranded the user on an empty result screen.**
  `submitPayment.pending` moves the step to `PROCESSING`, which navigates to
  Result; when the charge was rejected the step fell back to `SUMMARY` and
  nothing navigated back. The navigator now follows the step in both directions.
- **Tapping a product card opened the cart**, so tapping a product you had not
  added yet landed you on "Your cart is empty". The card now adds the product.
- **The checkout `step` was being persisted**, so the app reopened halfway
  through a checkout, on a summary screen whose card details had died with the
  form's local state. Only the payment and its idempotency key are persisted now
  — which is exactly what the brief asks for and nothing more.

Three defects in the tooling, for anyone hitting the same walls:

- **The RN 0.86 scaffold's `jest.config.js` names `@react-native/jest-preset`
  but its `package.json` never declares it.** `npm test` fails on a fresh
  scaffold until you install it.
- **Testing Library v14 made `render()` and `fireEvent()` async**, for React 19's
  concurrent root. Every test needs `await`, and the failure mode — "`render`
  function has not been called" — points nowhere near the cause.
- **`nest build` deletes `dist/` but leaves `tsconfig.build.tsbuildinfo`**, after
  which an incremental `tsc` believes it is up to date and silently emits
  nothing. `incremental: false` in `tsconfig.build.json`.

---

## What I would do next

Honest gaps, in the order I would close them:

1. **No integration test against a real Postgres.** The Prisma adapters are
   covered with a stubbed client, which proves the queries are *shaped* right but
   not that they *run*. Testcontainers would fix this, and would let me assert
   the serializable retry actually fires under concurrency.
2. **The gateway webhook is not registered automatically.** The Function URL has
   to be pasted into the provider's dashboard by hand. Everything else about the
   deploy is scripted.
3. **`react-native-keychain` failing means the app refuses to start.** That is
   the right call — the alternative is persisting in plaintext — but a device
   with a broken Keystore deserves a graceful degradation to a memory-only store
   with a warning, rather than an error screen.
4. **No 3-D Secure.** The provider supports it; the brief did not ask for it, and
   it would have doubled the size of the payment state machine.
5. **The catalog is not paginated.** Six products do not need it. Sixty thousand
   would.

---

Built with the Claude Code CLI, as the brief suggests. Every architectural
decision, and every one of the four findings above, is recorded in the commit
messages.
