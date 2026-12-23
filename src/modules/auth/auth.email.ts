import { env } from "../../config/env.js";
import { sendEmail } from "../../lib/mailer.js";

export const sendVerificationEmail = async (
  email: string,
  token: string,
): Promise<void> => {
  const url = new URL("/verify-email", env.FRONTEND_URL);
  url.searchParams.set("token", token);

  await sendEmail({
    to: email,
    subject: "Verify your Zuno account",
    text: `
Welcome to Zuno!

Please verify your email address by visiting the link below:

${url.toString()}

If you did not create this account, please ignore this email.

Zuno — Plan. Build. Deliver.
    `.trim(),
  });
};

export const sendPasswordResetEmail = async (
  email: string,
  token: string,
): Promise<void> => {
  const url = new URL("/reset-password", env.FRONTEND_URL);
  url.searchParams.set("token", token);

  await sendEmail({
    to: email,
    subject: "Reset your Zuno password",
    text: `
We received a request to reset your Zuno password.

Reset your password using the link below:

${url.toString()}

If you did not request a password reset, please ignore this email.

Zuno — Plan. Build. Deliver.
    `.trim(),
  });
};
