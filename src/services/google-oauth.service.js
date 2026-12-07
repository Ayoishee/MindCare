import { randomBytes, timingSafeEqual } from "node:crypto";
import jwt from "jsonwebtoken";
import {
  OAuth2Client,
  CodeChallengeMethod,
} from "google-auth-library";
import { jwtSecret } from "../config/auth.js";
import { getGoogleOAuthConfig } from "../config/oauth.js";
import { loginWithGoogle } from "./account.service.js";
import { HttpError } from "../utils/http-error.js";

const transactionOptions = {
  algorithms: ["HS256"],
  audience: "google-oauth",
  issuer: "mindcare",
};

function getConfiguredClient() {
  const config = getGoogleOAuthConfig();

  if (!config) {
    throw new HttpError(503, "Google login is not configured.");
  }

  return {
    config,
    client: new OAuth2Client(config),
  };
}

function statesMatch(expected, received) {
  if (typeof expected !== "string" || typeof received !== "string") {
    return false;
  }

  const expectedBuffer = Buffer.from(expected);
  const receivedBuffer = Buffer.from(received);

  return expectedBuffer.length === receivedBuffer.length
    && timingSafeEqual(expectedBuffer, receivedBuffer);
}

export async function createGoogleAuthorization() {
  const { client } = getConfiguredClient();
  const state = randomBytes(32).toString("hex");
  const { codeVerifier, codeChallenge } = await client.generateCodeVerifierAsync();

  // The signed, short-lived transaction is kept in an HttpOnly cookie. It
  // binds the browser's state and PKCE verifier to this one login attempt.
  const transactionToken = jwt.sign(
    { state, codeVerifier },
    jwtSecret,
    {
      algorithm: "HS256",
      audience: transactionOptions.audience,
      issuer: transactionOptions.issuer,
      expiresIn: "10m",
    }
  );

  const authorizationUrl = client.generateAuthUrl({
    access_type: "online",
    scope: ["openid", "email", "profile"],
    state,
    code_challenge: codeChallenge,
    code_challenge_method: CodeChallengeMethod.S256,
    prompt: "select_account",
  });

  return { authorizationUrl, transactionToken };
}

export async function finishGoogleAuthorization(input) {
  const { config, client } = getConfiguredClient();
  let transaction;

  try {
    transaction = jwt.verify(input.transactionToken, jwtSecret, transactionOptions);
  } catch {
    throw new HttpError(401, "Google login session is missing or expired.");
  }

  const transactionIsInvalid = !transaction
    || typeof transaction !== "object"
    || typeof transaction.codeVerifier !== "string"
    || !statesMatch(transaction.state, input.state);

  if (transactionIsInvalid) {
    throw new HttpError(401, "Invalid Google login state.");
  }

  try {
    const { tokens } = await client.getToken({
      code: input.code,
      codeVerifier: transaction.codeVerifier,
    });

    if (!tokens.id_token) {
      throw new Error("Google did not return an ID token.");
    }

    const ticket = await client.verifyIdToken({
      idToken: tokens.id_token,
      audience: config.clientId,
    });
    const googleProfile = ticket.getPayload();

    if (
      !googleProfile?.sub
      || !googleProfile.email
      || googleProfile.email_verified !== true
    ) {
      throw new Error("Google account does not have a verified email.");
    }

    return loginWithGoogle({
      googleId: googleProfile.sub,
      email: googleProfile.email.toLowerCase(),
      name: googleProfile.name || googleProfile.email.split("@")[0],
    });
  } catch (error) {
    if (error instanceof HttpError) {
      throw error;
    }

    throw new HttpError(401, "Google login could not be completed.");
  }
}
