# MindCare backend lab

MindCare is a local JSON API for user accounts, counselor profiles, available
slots, and patient appointments. It uses Express, Prisma, SQLite, Vitest, and
Supertest.

New to backend development? Read [BEGINNER_CODE_FLOW.md](./BEGINNER_CODE_FLOW.md)
for a simple request-by-request walkthrough of the folders.

## Setup

Use Node.js 24 or 26 and npm. In a fresh checkout, run:

```sh
npm ci
cp .env.example .env
openssl rand -hex 32
```

Put the generated value in `JWT_SECRET` in `.env`. The default development database is `prisma/dev.db`.

```sh
npm run db:generate
npm run db:setup
npm run seed:rbac
npm run dev
```

The API runs at `http://localhost:3000`. For a browser-readable response, open `http://localhost:3000/api/counselor-profiles`.

## API

Use JSON request bodies and add `Authorization: Bearer <token>` on protected routes. Login returns the token in `token`, valid for one hour.

| Method and path | Access | Request or result |
| --- | --- | --- |
| `POST /api/auth/register` | Public | Send `name`, `email`, `password` and optional `role` (`CLIENT` by default or `COUNSELOR`). Returns `201`. |
| `POST /api/auth/login` | Public | Send `email` and `password`. Returns `200` and a token. |
| `POST /api/auth/forgot-password` | Public | Send `email`. A six-digit reset code is emailed and expires after 10 minutes. |
| `POST /api/auth/reset-password` | Public | Send `email`, `code`, and `newPassword`. Returns `200` after changing the password. |
| `GET /api/oauth/google` | Public | Starts Google OAuth2/OpenID Connect login in the browser. |
| `GET /api/oauth/google/callback` | Google callback | Verifies Google login and returns a MindCare JWT. |
| `GET /api/users/me` | Signed-in user | Returns the user's account, `200`. |
| `PATCH /api/users/me` | Signed-in user | Send `name`, `password`, or both. Returns `200`. |
| `DELETE /api/users/me` | Signed-in user | Deletes the account and its profile, if present. Returns `204`. |
| `GET /api/slots` | Public | Lists future slots that have not been booked. Optional `?counselorId=` filter. |
| `POST /api/slots` | Counselor only | Publishes a future slot with `startsAt` and `endsAt`. Returns `201`. |
| `POST /api/appointments` | Client only | Books an available `slotId`. Returns `201`. |
| `GET /api/appointments/mine` | Client or counselor | Clients see their bookings; counselors see their patient schedule. |
| `GET /api/appointments` | Admin only | Lists every appointment for supervision. |
| `POST /api/counselor-profiles` | Signed-in counselor | Send `bio`, `specialty`, and `yearsOfExperience`. Returns `201`. |
| `GET /api/counselor-profiles` | Public | Returns the directory, `200`. Use `?search=` to filter by counselor name or specialty. |
| `GET /api/counselor-profiles/:id` | Public | Returns one profile, `200`. Use the profile's `id` from the create or directory response. |
| `PATCH /api/counselor-profiles/:id` | Profile owner | Send one or more profile fields. Returns `200`. |
| `DELETE /api/counselor-profiles/:id` | Profile owner | Deletes the profile, `204`. |

`PATCH` and `DELETE` also accept `/api/counselor-profiles/me` for the signed-in counselor's own profile. The API gets the owner from the token and returns only the counselor's name from the linked account in public profile reads.

### Example requests

Register and log in with a fictional counselor account:

```sh
BASE_URL=http://localhost:3000
curl -sS -X POST "$BASE_URL/api/auth/register" \
  -H 'Content-Type: application/json' \
  -d '{"name":"Demo Counselor","email":"lab-counselor@example.test","password":"DemoPassword123!","role":"COUNSELOR"}'

curl -sS -X POST "$BASE_URL/api/auth/login" \
  -H 'Content-Type: application/json' \
  -d '{"email":"lab-counselor@example.test","password":"DemoPassword123!"}'
```

Copy the login response's `token` into `TOKEN` below:

```sh
TOKEN='<token from login>'
curl -sS -X POST "$BASE_URL/api/counselor-profiles" \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"bio":"Fictional profile for the MindCare lab.","specialty":"Stress management","yearsOfExperience":5}'

curl -sS "$BASE_URL/api/counselor-profiles?search=Stress"
```

To read, edit, or delete that profile by ID, copy the create response's `profile.id`:

```sh
PROFILE_ID='<profile.id from create>'
curl -sS "$BASE_URL/api/counselor-profiles/$PROFILE_ID"

curl -sS -X PATCH "$BASE_URL/api/counselor-profiles/$PROFILE_ID" \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"specialty":"Sleep support"}'

curl -i -X DELETE "$BASE_URL/api/counselor-profiles/$PROFILE_ID" \
  -H "Authorization: Bearer $TOKEN"
```

## Automated demonstration

```sh
npm test
```

This command demonstrates both create → read → update → delete flows. Supertest sends requests through Express. The suite applies the checked-in migrations to a temporary SQLite database, uses Prisma for real data operations, and resets that temporary database between sequential tests.

| Feature | Test case | Expected result |
| --- | --- | --- |
| Accounts | Register valid details | `201`; email normalized and password stored as a hash |
| Accounts | Register an existing email or invalid input | `409` for a duplicate, `400` for invalid input |
| Accounts | Log in with valid or incorrect credentials | `200` with a one-hour JWT, or `401` |
| Accounts | Start Google OAuth with state and PKCE | `302` to Google's authorization page |
| Accounts | Link or create a verified Google account | Existing role is preserved or new role is `CLIENT` |
| Accounts | Access a protected route without a valid token | `401` |
| Accounts | Read or change one's own account | `200`; name and password can be updated |
| Accounts | Submit disallowed fields on update | `400`; role, email, and ownership stay intact |
| Accounts | Read account responses | Passwords and hashes are absent |
| Accounts | Delete one's account | `204`; the old token gets `401` |
| Appointments | Counselor publishes an available future slot | `201` |
| Appointments | Client books an available slot | `201`; the slot cannot be booked twice |
| Appointments | Client or counselor reads their own schedule | `200` with only related appointments |
| Appointments | Admin supervises every appointment | `200` |
| Appointments | Use the wrong role for an action | `403` |
| Appointments | Use a missing, invalid, or expired JWT | `401` |
| Profiles | Create one's own profile | `201`; owner comes from the token |
| Profiles | Create a second profile or submit invalid fields | `409` for a duplicate, `400` for invalid fields |
| Profiles | Create without login or as a client | `401` without login, `403` for a client |
| Profiles | List and search by name or specialty | `200` with matching profiles |
| Profiles | Read one profile by ID | `200` with the profile and counselor name |
| Profiles | Update one's own profile | `200` with the updated fields |
| Profiles | Target another counselor's profile for update or deletion | `403`; the other profile stays intact |
| Profiles | Delete one's own profile | `204`; reading it by ID afterward returns `404` |
| Profiles | Delete the account that owns a profile | `204` for account deletion; the profile is also deleted |

## JWT and role-based authorization lab

Run `npm run seed:rbac` once to create or refresh these local demonstration
accounts:

| Role | Email | Password |
| --- | --- | --- |
| `ADMIN` | `admin@mindcare.test` | `AdminPassword123!` |
| `CLIENT` (patient) | `client@mindcare.test` | `ClientPassword123!` |
| `COUNSELOR` (doctor) | `doctor@mindcare.test` | `DoctorPassword123!` |

`POST /api/auth/login` checks the submitted email and password. A successful
response contains a signed, one-hour JWT with three important claims:

- `sub`: the user's database ID
- `role`: the user's role
- `exp`: the expiry time, added by `jsonwebtoken`

Protected appointment routes run two separate middleware guards in order:

1. `authenticate` verifies the Bearer token, its signature, expiry, user ID,
   role, and current database account. Missing, malformed, invalid, stale, and
   expired tokens receive **401 Unauthorized**.
2. `authorizeRoles(...)` checks whether the authenticated user has an allowed
   role. A valid token with the wrong role receives **403 Forbidden** because
   the user's identity is known but that action is not allowed.

In short, **authentication** proves who the user is; **authorization** decides
what that authenticated user may do. A `401` means valid authentication is
missing, while a `403` means authentication succeeded but permission was
denied.

### Local login and Google OAuth2

MindCare supports two sign-in choices:

1. **Local login:** `POST /api/auth/login` checks the password hash and returns
   a MindCare Bearer JWT.
2. **Google login:** `GET /api/oauth/google` starts Google's authorization-code
   flow. MindCare uses PKCE, a signed `state` transaction in an HttpOnly cookie,
   and Google's verified OpenID Connect ID token. A successful callback returns
   the same type of MindCare Bearer JWT.

The deprecated OAuth password grant is intentionally not used. Local passwords
are handled only by MindCare's own first-party login endpoint.

To configure Google login:

1. In [Google Cloud Console](https://console.cloud.google.com/apis/credentials),
   create an OAuth client with application type **Web application**.
2. Add this exact authorized redirect URI:

   ```text
   http://localhost:3000/api/oauth/google/callback
   ```

3. Copy `.env.example` to `.env` and enter the credentials:

   ```env
   GOOGLE_CLIENT_ID="your-client-id.apps.googleusercontent.com"
   GOOGLE_CLIENT_SECRET="your-client-secret"
   GOOGLE_REDIRECT_URI="http://localhost:3000/api/oauth/google/callback"
   ```

4. Restart MindCare and open
   `http://localhost:3000/api/oauth/google` in a browser.
5. After successful Google login, the callback response contains `token`. Send
   it to protected APIs as `Authorization: Bearer <token>`.

New Google users receive the `CLIENT` role. If the verified Google email
matches an existing MindCare account, Google is linked to that account and its
existing role is preserved. Never commit the real Google client secret. If the
server port changes, update both `GOOGLE_REDIRECT_URI` and the authorized
redirect URI in Google Cloud so they match exactly.

## OAuth 2.0 scope lab

This project also contains a small, self-contained OAuth 2.0 assignment under
`/api/oauth2`. It combines an authorization server and resource server in the
same Express backend. Its users, authorization codes, access tokens, and posts
are kept in memory, so restarting the server resets this lab data. It does not
replace MindCare's real Prisma accounts, Google login, JWT/RBAC, or appointments.

The lab demonstrates Authorization Code with PKCE (`S256`), exact redirect URI
matching, `state`, one-time authorization codes, Bearer access tokens, and these
permissions:

- `posts:read` — read the signed-in lab user's posts.
- `posts:create` — create a post owned by that user.
- `posts:update` — update only a post owned by that user.

The endpoints are:

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `POST` | `/api/oauth2/authorize` | Check the lab user's credentials and issue an authorization code. |
| `POST` | `/api/oauth2/token` | Exchange the code and PKCE verifier for an access token. |
| `GET` | `/api/oauth2/posts` | Requires `posts:read`. |
| `POST` | `/api/oauth2/posts` | Requires `posts:create`. |
| `PATCH` | `/api/oauth2/posts/:id` | Requires `posts:update` and ownership. |

Import
[`postman/MindCare-OAuth2-Scope-Lab.postman_collection.json`](./postman/MindCare-OAuth2-Scope-Lab.postman_collection.json),
start the API with `npm run dev`, and run all eight requests in order. Postman
automatically saves the authorization code and access token. Requests 1–5 show
the successful flow; requests 6–8 prove that a read-only token receives `403`
when it tries to update a post. A missing or invalid token receives `401`.

The lab users are `alice` / `Alice123!` and `bob` / `Bob123!`. This handwritten
server is intentionally small for learning; a production application should use
a maintained OAuth/OIDC provider and library.

## Gmail password reset

Password reset is separate from Google OAuth. It sends a six-digit code to the
email stored on the MindCare account. The code expires after 10 minutes, is
stored as a hash, can be used only once, and is blocked after five wrong tries.

Add these values to `.env` to send real Gmail messages:

```env
GMAIL_USER="your-address@gmail.com"
GMAIL_APP_PASSWORD="your-16-character-google-app-password"
MAIL_FROM="MindCare <your-address@gmail.com>"
PASSWORD_RESET_DEBUG_CODE=false
```

Use a Google App Password, not your normal Gmail password. For a local-only
demonstration without email, set `PASSWORD_RESET_DEBUG_CODE=true`; the first
Postman response will then include and automatically save the temporary code.
Never enable that debug option in production.

Import `postman/MindCare-Password-Reset.postman_collection.json` and follow the
requests in order. With Gmail enabled, copy the code from the email into the
collection variable named `resetCode` before running request 2.

### Appointment workflow

The roles have separate responsibilities:

1. A `COUNSELOR` creates a public profile and publishes future availability
   using `POST /api/slots`.
2. A `CLIENT` browses `GET /api/slots` and books one with
   `POST /api/appointments`.
3. The database allows only one appointment for each slot, preventing double
   booking.
4. The client uses `GET /api/appointments/mine` to see their own bookings.
5. The counselor uses the same endpoint to see which patient to treat and at
   what time.
6. An `ADMIN` uses `GET /api/appointments` to supervise all appointments. The
   admin does not publish slots or book appointments.

### Postman

1. Import
   [`postman/MindCare-JWT-RBAC.postman_collection.json`](./postman/MindCare-JWT-RBAC.postman_collection.json).
2. Set the collection variable `jwtSecret` to exactly the same value as
   `JWT_SECRET` in `.env`. It is used only to create the deliberately expired
   token in the final local lab test.
3. Start the API with `npm run dev` and run the collection from top to bottom.

Each login request has a post-response script that saves `body.token` as the
collection variable `{{token}}`, so later requests send
`Authorization: Bearer {{token}}` without manual copying. The collection
demonstrates the complete counselor → slot → client booking → counselor
schedule → admin supervision workflow. It also tests incorrect roles (`403`)
and missing, invalid, and expired tokens (`401`). The same cases are covered by
`npm test`.

## Lab responsibilities

| Member | Feature and shared work |
| --- | --- |
| Asshifa | Account routes, validation, authentication, account tests, Express and database setup |
| Prottasha Saha Ayoishee | Counselor routes, directory search, ownership checks, profile tests, test setup and database isolation |

For the demo, each member can trace one request through validation, the Prisma database operation, and the Express response, then show the matching integration test.
