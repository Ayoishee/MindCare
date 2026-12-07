import {
  registerAccount,
  loginAccount,
  requestPasswordReset,
  resetPasswordWithCode,
  getAccount,
  updateAccount,
  deleteAccount,
} from "../services/account.service.js";
import {
  registrationSchema,
  loginSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
  updateSchema,
} from "../validation/account.validation.js";

export async function register(req, res) {
  // 1. Validate the information sent by the browser.
  const input = registrationSchema.parse(req.body);

  // 2. Ask the service to create the account.
  const user = await registerAccount(input);

  // 3. Send the new public user data back to the browser.
  res.status(201).json({ user });
}

export async function login(req, res) {
  const input = loginSchema.parse(req.body);
  const result = await loginAccount(input);
  res.json(result);
}

export async function forgotPassword(req, res) {
  const input = forgotPasswordSchema.parse(req.body);
  const result = await requestPasswordReset(input.email);
  res.json(result);
}

export async function resetPassword(req, res) {
  const input = resetPasswordSchema.parse(req.body);
  await resetPasswordWithCode(input);
  res.json({ message: "Password reset successfully." });
}

export async function getMe(req, res) {
  const user = await getAccount(req.user.id);
  res.json({ user });
}

export async function updateMe(req, res) {
  const input = updateSchema.parse(req.body);
  const user = await updateAccount(req.user.id, input);
  res.json({ user });
}

export async function deleteMe(req, res) {
  await deleteAccount(req.user.id);
  res.status(204).end();
}
