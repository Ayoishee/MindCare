import { accessTokens } from "./oauth2-lab.store.js";

function rejectToken(res, message) {
  res.set("WWW-Authenticate", 'Bearer error="invalid_token"');
  return res.status(401).json({ message });
}

export function requireOAuth2Scope(requiredScope) {
  return function checkOAuth2Token(req, res, next) {
    const authorization = req.get("Authorization");

    if (!authorization?.startsWith("Bearer ")) {
      return rejectToken(res, "A Bearer access token is required.");
    }

    const tokenValue = authorization.slice("Bearer ".length).trim();
    const token = accessTokens.get(tokenValue);

    if (!token || token.expiresAt <= Date.now()) {
      if (token) accessTokens.delete(tokenValue);
      return rejectToken(res, "The access token is invalid or expired.");
    }

    if (!token.scopes.includes(requiredScope)) {
      res.set(
        "WWW-Authenticate",
        `Bearer error="insufficient_scope", scope="${requiredScope}"`
      );
      return res.status(403).json({
        message: `The ${requiredScope} scope is required.`,
      });
    }

    req.oauth2 = token;
    next();
  };
}
