import { createHash } from "node:crypto";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import request from "supertest";

let app;
let resetOAuth2Lab;

const clientId = "postman-client";
const redirectUri = "http://localhost:3000/oauth2/callback";
const codeVerifier = "mindcare-oauth2-code-verifier-123456789012345678901234567890";
const codeChallenge = createHash("sha256")
  .update(codeVerifier)
  .digest("base64url");

beforeAll(async () => {
  process.env.JWT_SECRET = "test-only-mindcare-secret-at-least-32-characters";
  process.env.NODE_ENV = "test";
  ({ app } = await import("../src/app.js"));
  ({ resetOAuth2Lab } = await import("../src/oauth2-lab/oauth2-lab.store.js"));
});

beforeEach(() => resetOAuth2Lab());

async function obtainToken(scopes) {
  const state = "postman-state-example";
  const authorization = await request(app)
    .post("/api/oauth2/authorize")
    .send({
      response_type: "code",
      client_id: clientId,
      redirect_uri: redirectUri,
      scope: scopes,
      state,
      code_challenge: codeChallenge,
      code_challenge_method: "S256",
      username: "alice",
      password: "Alice123!",
    })
    .expect(200);

  expect(authorization.body.state).toBe(state);

  const token = await request(app)
    .post("/api/oauth2/token")
    .type("form")
    .send({
      grant_type: "authorization_code",
      code: authorization.body.code,
      client_id: clientId,
      redirect_uri: redirectUri,
      code_verifier: codeVerifier,
    })
    .expect(200);

  return token.body.access_token;
}

describe("OAuth 2.0 scope lab", () => {
  it("completes Authorization Code with PKCE and reads the owner's posts", async () => {
    const token = await obtainToken("posts:read");
    const response = await request(app)
      .get("/api/oauth2/posts")
      .auth(token, { type: "bearer" })
      .expect(200);

    expect(response.body.posts).toHaveLength(1);
    expect(response.body.posts[0].userId).toBe(1);
  });

  it("returns 403 when the token does not have the required scope", async () => {
    const token = await obtainToken("posts:read");
    await request(app)
      .patch("/api/oauth2/posts/1")
      .auth(token, { type: "bearer" })
      .send({ title: "Not allowed" })
      .expect(403, { message: "The posts:update scope is required." });
  });

  it("creates and updates posts when the correct scopes were granted", async () => {
    const token = await obtainToken("posts:create posts:update");
    const created = await request(app)
      .post("/api/oauth2/posts")
      .auth(token, { type: "bearer" })
      .send({ title: "OAuth lab", body: "Created with a scoped token." })
      .expect(201);

    await request(app)
      .patch(`/api/oauth2/posts/${created.body.post.id}`)
      .auth(token, { type: "bearer" })
      .send({ title: "Updated OAuth lab" })
      .expect(200);

    // Bob owns post 2, so Alice's token cannot update it.
    await request(app)
      .patch("/api/oauth2/posts/2")
      .auth(token, { type: "bearer" })
      .send({ title: "Wrong owner" })
      .expect(404);
  });

  it("rejects missing tokens and an incorrect PKCE verifier", async () => {
    await request(app).get("/api/oauth2/posts").expect(401);

    const authorization = await request(app)
      .post("/api/oauth2/authorize")
      .send({
        response_type: "code",
        client_id: clientId,
        redirect_uri: redirectUri,
        scope: "posts:read",
        state: "state-value",
        code_challenge: codeChallenge,
        code_challenge_method: "S256",
        username: "alice",
        password: "Alice123!",
      })
      .expect(200);

    await request(app)
      .post("/api/oauth2/token")
      .type("form")
      .send({
        grant_type: "authorization_code",
        code: authorization.body.code,
        client_id: clientId,
        redirect_uri: redirectUri,
        code_verifier: "incorrect-verifier",
      })
      .expect(400, { error: "invalid_grant" });
  });
});
