import { z } from "zod";

// Reusable rules keep the route controllers short and readable.
const nameField = z.string()
  .trim()
  .min(1)
  .max(100);

const emailField = z.string()
  .trim()
  .toLowerCase()
  .max(254)
  .email();

function passwordIsNotTooLong(password) {
  return Buffer.byteLength(password, "utf8") <= 72;
}

const passwordField = z.string()
  .min(8)
  .refine(
    passwordIsNotTooLong,
    "Password must be at most 72 UTF-8 bytes."
  );

function hasANameOrPassword(data) {
  return data.name !== undefined || data.password !== undefined;
}

export const registrationSchema = z.object({
  name: nameField,
  email: emailField,
  password: passwordField,
  role: z.enum(["CLIENT", "COUNSELOR"]).default("CLIENT"),
}).strict();

export const loginSchema = z.object({
  email: emailField,
  password: passwordField,
}).strict();

export const forgotPasswordSchema = z.object({
  email: emailField,
}).strict();

export const resetPasswordSchema = z.object({
  email: emailField,
  code: z.string().trim().regex(/^\d{6}$/, "Code must contain 6 digits."),
  newPassword: passwordField,
}).strict();

export const updateSchema = z.object({
  name: nameField.optional(),
  password: passwordField.optional(),
})
  .strict()
  .refine(
    hasANameOrPassword,
    "Provide a name or password to update."
  );
