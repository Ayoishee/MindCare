import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import {
  createHmac,
  randomInt,
  randomUUID,
  timingSafeEqual,
} from "node:crypto";
import { jwtSecret } from "../config/auth.js";
import {
  createUser,
  findUserByEmail,
  findUserByGoogleId,
  linkUserToGoogle,
  createGoogleUser,
  findPublicUserById,
  updateUser,
  updateUserPassword,
  deleteUser,
} from "../repositories/user.repository.js";
import {
  createPasswordResetCode,
  findLatestPasswordResetCode,
  increasePasswordResetAttempts,
  markPasswordResetCodeUsed,
  removeUnusedPasswordResetCodes,
} from "../repositories/password-reset.repository.js";
import { sendPasswordResetEmail } from "./email.service.js";
import { HttpError } from "../utils/http-error.js";

export async function registerAccount(input) {
  // Never save the real password. Save only its secure hash.
  const passwordHash = await bcrypt.hash(input.password, 10);

  const newUser = {
    name: input.name,
    email: input.email,
    passwordHash,
    role: input.role,
  };

  return createUser(newUser);
}

export async function loginAccount(input) {
  // Step 1: Find the account by its email address.
  const user = await findUserByEmail(input.email);

  if (!user) {
    throw new HttpError(401, "Invalid email or password.");
  }

  // Step 2: Compare the submitted password with the saved password hash.
  const passwordIsCorrect = await bcrypt.compare(
    input.password,
    user.passwordHash
  );

  if (!passwordIsCorrect) {
    throw new HttpError(401, "Invalid email or password.");
  }

  return createLoginResult(user);
}

const passwordResetMessage =
  "If an account exists for that email, a reset code has been sent.";

function hashResetCode(code) {
  return createHmac("sha256", jwtSecret).update(code).digest("hex");
}

export async function requestPasswordReset(email) {
  const user = await findUserByEmail(email);

  // Always return the same message so callers cannot discover registered emails.
  if (!user) {
    return { message: passwordResetMessage };
  }

  const code = randomInt(100000, 1000000).toString();
  const expiresAt = new Date(Date.now() + 10 * 60 * 1000);

  await removeUnusedPasswordResetCodes(user.id);
  await createPasswordResetCode({
    userId: user.id,
    codeHash: hashResetCode(code),
    expiresAt,
  });

  await sendPasswordResetEmail({
    recipient: user.email,
    name: user.name,
    code,
  });

  const result = { message: passwordResetMessage };

  // This makes local Postman testing possible without email. Never enable it
  // in production; Gmail mode does not need it.
  if (
    process.env.NODE_ENV !== "production"
    && process.env.PASSWORD_RESET_DEBUG_CODE === "true"
  ) {
    result.resetCode = code;
  }

  return result;
}

export async function resetPasswordWithCode(input) {
  const user = await findUserByEmail(input.email);
  const reset = user
    ? await findLatestPasswordResetCode(user.id)
    : null;

  const invalid =
    !reset
    || reset.usedAt
    || reset.expiresAt.getTime() <= Date.now()
    || reset.attempts >= 5;

  if (invalid) {
    throw new HttpError(400, "Invalid or expired reset code.");
  }

  const expected = Buffer.from(reset.codeHash, "hex");
  const received = Buffer.from(hashResetCode(input.code), "hex");

  if (!timingSafeEqual(expected, received)) {
    await increasePasswordResetAttempts(reset.id);
    throw new HttpError(400, "Invalid or expired reset code.");
  }

  const passwordHash = await bcrypt.hash(input.newPassword, 10);
  await updateUserPassword(user.id, passwordHash);
  await markPasswordResetCodeUsed(reset.id);
}

function createLoginResult(user) {
  // Sign a JWT containing the user's role. jsonwebtoken adds the issued-at
  // time (iat) and expiry time (exp); subject becomes sub.
  const token = jwt.sign(
    { role: user.role },
    jwtSecret,
    {
      algorithm: "HS256",
      subject: user.id,
      expiresIn: "1h",
    }
  );

  return {
    token,
    tokenType: "Bearer",
    expiresIn: 3600,
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
    },
  };
}

export async function loginWithGoogle(googleProfile) {
  let user = await findUserByGoogleId(googleProfile.googleId);

  if (!user) {
    const matchingEmail = await findUserByEmail(googleProfile.email);

    if (matchingEmail?.googleId) {
      throw new HttpError(409, "This email is linked to another Google account.");
    }

    if (matchingEmail) {
      // A verified Google email may safely connect to the same local account.
      user = await linkUserToGoogle(matchingEmail.id, googleProfile.googleId);
    } else {
      // Google users do not use this password. A random hash keeps the existing
      // database structure compatible while making local password login fail.
      const passwordHash = await bcrypt.hash(randomUUID(), 10);

      user = await createGoogleUser({
        name: googleProfile.name,
        email: googleProfile.email,
        passwordHash,
        googleId: googleProfile.googleId,
        role: "CLIENT",
      });
    }
  }

  return createLoginResult(user);
}

export function getAccount(id) {
  return findPublicUserById(id);
}

export async function updateAccount(id, input) {
  const changes = {};

  if (input.name !== undefined) {
    changes.name = input.name;
  }

  if (input.password !== undefined) {
    changes.passwordHash = await bcrypt.hash(input.password, 10);
  }

  return updateUser(id, changes);
}

export function deleteAccount(id) {
  return deleteUser(id);
}
