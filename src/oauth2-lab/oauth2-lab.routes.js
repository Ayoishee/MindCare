import { createHash, randomBytes } from "node:crypto";
import express from "express";
import {
  allowedOAuth2Scopes,
  oauth2Clients,
  oauth2Users,
} from "./oauth2-lab.data.js";
import {
  accessTokens,
  addOAuth2Post,
  authorizationCodes,
  oauth2Posts,
} from "./oauth2-lab.store.js";
import { requireOAuth2Scope } from "./oauth2-lab.middleware.js";

export const oauth2LabRouter = express.Router();

const CODE_LIFETIME_MS = 5 * 60 * 1000;
const TOKEN_LIFETIME_SECONDS = 60 * 60;

function createRandomValue() {
  return randomBytes(32).toString("base64url");
}

function createCodeChallenge(codeVerifier) {
  return createHash("sha256").update(codeVerifier).digest("base64url");
}

function parseScopes(scope = "") {
  return [...new Set(scope.trim().split(/\s+/).filter(Boolean))];
}

function isRegisteredClient(clientId, redirectUri) {
  return oauth2Clients.some(
    (client) =>
      client.clientId === clientId && client.redirectUris.includes(redirectUri)
  );
}

// A minimal JSON version of the authorization/consent step for Postman.
oauth2LabRouter.post("/authorize", (req, res) => {
  const {
    response_type: responseType,
    client_id: clientId,
    redirect_uri: redirectUri,
    scope,
    state,
    code_challenge: codeChallenge,
    code_challenge_method: codeChallengeMethod,
    username,
    password,
  } = req.body;

  if (responseType !== "code") {
    return res.status(400).json({ error: "unsupported_response_type" });
  }

  if (!isRegisteredClient(clientId, redirectUri)) {
    return res.status(400).json({ error: "invalid_client_or_redirect_uri" });
  }

  if (!state || !codeChallenge || codeChallengeMethod !== "S256") {
    return res.status(400).json({ error: "invalid_request" });
  }

  const user = oauth2Users.find(
    (candidate) =>
      candidate.username === username && candidate.password === password
  );
  if (!user) return res.status(401).json({ error: "access_denied" });

  const scopes = parseScopes(scope);
  if (
    scopes.length === 0 ||
    scopes.some((requestedScope) => !allowedOAuth2Scopes.includes(requestedScope))
  ) {
    return res.status(400).json({ error: "invalid_scope" });
  }

  const code = createRandomValue();
  authorizationCodes.set(code, {
    clientId,
    redirectUri,
    userId: user.id,
    scopes,
    codeChallenge,
    expiresAt: Date.now() + CODE_LIFETIME_MS,
  });

  return res.status(200).json({ code, state, redirect_uri: redirectUri });
});

// The client exchanges its one-time code and private PKCE verifier for a token.
oauth2LabRouter.post("/token", express.urlencoded({ extended: false }), (req, res) => {
  const {
    grant_type: grantType,
    code,
    client_id: clientId,
    redirect_uri: redirectUri,
    code_verifier: codeVerifier,
  } = req.body;
  const savedCode = authorizationCodes.get(code);

  if (grantType !== "authorization_code") {
    return res.status(400).json({ error: "unsupported_grant_type" });
  }

  if (
    !savedCode ||
    savedCode.expiresAt <= Date.now() ||
    savedCode.clientId !== clientId ||
    savedCode.redirectUri !== redirectUri ||
    !codeVerifier ||
    createCodeChallenge(codeVerifier) !== savedCode.codeChallenge
  ) {
    return res.status(400).json({ error: "invalid_grant" });
  }

  // Authorization codes are single use, so remove the code after a valid exchange.
  authorizationCodes.delete(code);

  const accessToken = createRandomValue();
  accessTokens.set(accessToken, {
    userId: savedCode.userId,
    scopes: savedCode.scopes,
    expiresAt: Date.now() + TOKEN_LIFETIME_SECONDS * 1000,
  });

  return res.status(200).json({
    access_token: accessToken,
    token_type: "Bearer",
    expires_in: TOKEN_LIFETIME_SECONDS,
    scope: savedCode.scopes.join(" "),
  });
});

oauth2LabRouter.get("/posts", requireOAuth2Scope("posts:read"), (req, res) => {
  const posts = oauth2Posts.filter((post) => post.userId === req.oauth2.userId);
  res.status(200).json({ posts });
});

oauth2LabRouter.post("/posts", requireOAuth2Scope("posts:create"), (req, res) => {
  const title = req.body.title?.trim();
  const body = req.body.body?.trim();
  if (!title || !body) {
    return res.status(400).json({ message: "title and body are required." });
  }

  const post = {
    id: Math.max(0, ...oauth2Posts.map((item) => item.id)) + 1,
    userId: req.oauth2.userId,
    title,
    body,
  };
  addOAuth2Post(post);
  return res.status(201).json({ post });
});

oauth2LabRouter.patch(
  "/posts/:id",
  requireOAuth2Scope("posts:update"),
  (req, res) => {
    const post = oauth2Posts.find(
      (item) => item.id === Number(req.params.id) && item.userId === req.oauth2.userId
    );
    if (!post) return res.status(404).json({ message: "Post not found." });

    const title = req.body.title?.trim();
    const body = req.body.body?.trim();
    if (!title && !body) {
      return res.status(400).json({ message: "Provide title or body to update." });
    }

    if (title) post.title = title;
    if (body) post.body = body;
    return res.status(200).json({ post });
  }
);
