import {
  createGoogleAuthorization,
  finishGoogleAuthorization,
} from "../services/google-oauth.service.js";
import { HttpError } from "../utils/http-error.js";

const transactionCookie = "mindcare_google_oauth";
const cookiePath = "/api/oauth/google";

function readCookie(req, name) {
  const cookieHeader = req.get("cookie") || "";

  for (const part of cookieHeader.split(";")) {
    const [key, ...valueParts] = part.trim().split("=");

    if (key === name) {
      return decodeURIComponent(valueParts.join("="));
    }
  }

  return undefined;
}

function cookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: cookiePath,
  };
}

export async function beginGoogleLogin(req, res) {
  const result = await createGoogleAuthorization();

  res.cookie(transactionCookie, result.transactionToken, {
    ...cookieOptions(),
    maxAge: 10 * 60 * 1000,
  });
  res.redirect(result.authorizationUrl);
}

export async function completeGoogleLogin(req, res) {
  res.clearCookie(transactionCookie, cookieOptions());

  if (req.query.error) {
    throw new HttpError(401, "Google login was cancelled.");
  }

  const code = req.query.code;
  const state = req.query.state;
  const transactionToken = readCookie(req, transactionCookie);

  if (
    typeof code !== "string"
    || typeof state !== "string"
    || !transactionToken
  ) {
    throw new HttpError(401, "Invalid Google login response.");
  }

  const login = await finishGoogleAuthorization({
    code,
    state,
    transactionToken,
  });

  res.json({ ...login, loginMethod: "google" });
}
