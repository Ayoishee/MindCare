import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { jwtSecret } from "../config/auth.js";
import {
  createUser,
  findUserByEmail,
  findPublicUserById,
  updateUser,
  deleteUser,
} from "../repositories/user.repository.js";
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

  // Step 3: Sign a JWT containing the user's role. jsonwebtoken adds the
  // issued-at time (iat) and expiry time (exp); subject becomes sub.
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
