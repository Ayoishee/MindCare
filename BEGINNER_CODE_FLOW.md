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

## How to study the project

Learn one request at a time. Start with registration, then login, then
`GET /api/users/me`. Do not try to understand every file at once.
