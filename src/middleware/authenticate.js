import jwt from "jsonwebtoken";
import { jwtSecret } from "../config/auth.js";
import { findAuthenticatedUserById } from "../repositories/user.repository.js";

export async function authenticate(req, res, next) {
  // A protected request must contain: Authorization: Bearer <token>
  const authorization = req.get("authorization") || "";
  const match = /^Bearer ([^\s]+)$/i.exec(authorization);

  if (!match) {
    return res.status(401).json({
      message: "Login required.",
    });
  }

  let payload;

  try {
    // jwt.verify checks the signature and the expiration time.
    payload = jwt.verify(match[1], jwtSecret, {
      algorithms: ["HS256"],
    });
  } catch {
    return res.status(401).json({
      message: "Invalid or expired token.",
    });
  }

  const payloadIsInvalid = !payload
    || typeof payload !== "object"
    || typeof payload.sub !== "string"
    || typeof payload.role !== "string";

  if (payloadIsInvalid) {
    return res.status(401).json({
      message: "Invalid token.",
    });
  }

  const user = await findAuthenticatedUserById(payload.sub);

  if (!user) {
    return res.status(401).json({
      message: "Account no longer exists.",
    });
  }

  // Reject a stale token if the account's role has changed since login.
  if (payload.role !== user.role) {
    return res.status(401).json({
      message: "Token role is no longer valid.",
    });
  }

  // Make the logged-in user available to the next controller.
  req.user = user;
  req.auth = {
    userId: payload.sub,
    role: payload.role,
  };
  next();
}
