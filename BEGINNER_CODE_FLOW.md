# MindCare beginner code flow

MindCare uses the same basic idea as the backend tutorial:

```text
request -> route -> controller -> database -> response
```

MindCare separates the middle work into two small extra layers:

```text
request
  -> route
  -> authentication (only for protected routes)
  -> authorization (only when a particular role is required)
  -> controller
  -> validation
  -> service
  -> repository
  -> Prisma and SQLite
  -> JSON response
```

## What each folder does

| Folder | Simple question it answers |
| --- | --- |
| `routes` | Which controller should handle this URL? |
| `controllers` | What came in, and what response should go out? |
| `validation` | Is the submitted information valid? |
| `services` | What business work or permission check is needed? |
| `repositories` | What should be read from or written to the database? |
| `middleware` | May this request continue? |
| `config` | How are authentication and the database configured? |

## Example: register an account

The browser sends:

```http
POST /api/auth/register
```

Follow the code in this order:

1. `src/routes/account.routes.js` sends the request to `register`.
2. `src/controllers/account.controller.js` validates the request body.
3. `src/services/account.service.js` hashes the password.
4. `src/repositories/user.repository.js` asks Prisma to create the user.
5. `prisma/schema.prisma` describes the `User` database table.
6. The controller returns status `201` and the public user information.

## Example: read the logged-in account

The browser sends:

```http
GET /api/users/me
Authorization: Bearer <token>
```

Follow the code in this order:

1. `src/routes/account.routes.js` runs `authenticate` first.
2. `src/middleware/authenticate.js` verifies the token and sets `req.user`.
3. `getMe` in the account controller reads `req.user.id`.
4. The service and repository find that user.
5. The controller sends the user as JSON.

## Example: log in and receive a JWT

The browser or Postman sends:

```http
POST /api/auth/login
Content-Type: application/json

{
  "email": "admin@mindcare.test",
  "password": "AdminPassword123!"
}
```

Follow the code in this order:

1. `src/routes/account.routes.js` sends the request to the `login` controller.
2. `src/controllers/account.controller.js` validates the email and password.
3. `src/services/account.service.js` finds the user and compares the password
   with the saved hash.
4. The service signs a JWT containing `sub` (user ID), `role`, and `exp`
   (expiry time).
5. The controller returns the token. The Postman post-response script saves it
   as the collection variable `{{token}}`.

## Example: appointment booking workflow

A counselor first publishes a time:

```http
POST /api/slots
Authorization: Bearer {{token}}

{
  "startsAt": "2035-01-15T10:00:00.000Z",
  "endsAt": "2035-01-15T10:30:00.000Z"
}
```

Then a client selects the returned slot and books it:

```http
POST /api/appointments
Authorization: Bearer {{token}}

{
  "slotId": "<the selected slot ID>"
}
```

Follow the code in this order:

1. `src/routes/slot.routes.js` allows a `COUNSELOR` to publish a slot.
2. `src/routes/appointment.routes.js` allows only a `CLIENT` to book it.
3. `authenticate` verifies the JWT before either private action.
4. `authorizeRoles(...)` verifies the correct role.
5. `src/controllers/appointment.controller.js` validates the request data.
6. `src/services/appointment.service.js` applies rules such as future times,
   no overlapping doctor slots, and no double booking.
7. `src/repositories/appointment.repository.js` reads or writes the Prisma
   database records.

After booking:

- The client reads their bookings from `GET /api/appointments/mine`.
- The counselor reads their patient schedule from the same endpoint.
- The admin supervises everything with `GET /api/appointments`.

Remember:

- Authentication asks: **Who are you?**
- Authorization asks: **Are you allowed to do this?**
- `401` means the request is not successfully authenticated.
- `403` means the user is authenticated but does not have permission.

## Example: two login choices

Local login follows the account route, controller, and service described above.
Google login follows a redirect flow:

```text
browser
  -> GET /api/oauth/google
  -> Google sign-in and consent screen
  -> GET /api/oauth/google/callback
  -> verified Google identity
  -> MindCare account and JWT
```

The important files are:

- `src/routes/oauth.routes.js`: defines the start and callback URLs.
- `src/controllers/oauth.controller.js`: manages the secure transaction cookie.
- `src/services/google-oauth.service.js`: creates the Google URL, checks
  `state` and PKCE, exchanges the code, and verifies the Google ID token.
- `src/services/account.service.js`: links or creates the MindCare account and
  issues the normal role-aware JWT.

A new Google account becomes a `CLIENT`. Google credentials stay in `.env` and
must never be saved in Git.

## How to study the project

Learn one request at a time. Start with registration, then login, then
`GET /api/users/me`. Do not try to understand every file at once.
