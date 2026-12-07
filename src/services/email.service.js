import nodemailer from "nodemailer";
import { HttpError } from "../utils/http-error.js";

function gmailSettings() {
  const user = process.env.GMAIL_USER;
  const appPassword = process.env.GMAIL_APP_PASSWORD?.replaceAll(" ", "");

  if (!user || !appPassword) {
    return null;
  }

  return { user, appPassword };
}

export async function sendPasswordResetEmail({ recipient, name, code }) {
  const settings = gmailSettings();

  // Automated tests and local debug mode do not send real email.
  if (
    process.env.NODE_ENV === "test"
    || process.env.PASSWORD_RESET_DEBUG_CODE === "true"
  ) {
    return;
  }

  if (!settings) {
    throw new HttpError(503, "Password reset email is not configured.");
  }

  const transporter = nodemailer.createTransport({
    service: "gmail",
    auth: {
      user: settings.user,
      pass: settings.appPassword,
    },
  });

  await transporter.sendMail({
    from: process.env.MAIL_FROM || `MindCare <${settings.user}>`,
    to: recipient,
    subject: "Your MindCare password reset code",
    text: `Hello ${name},\n\nYour MindCare password reset code is ${code}. It expires in 10 minutes.\n\nIf you did not request this, you can ignore this email.`,
  });
}
