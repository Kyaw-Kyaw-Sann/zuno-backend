import nodemailer from "nodemailer";
import { env } from "../config/env.js";

export const transporter = nodemailer.createTransport({
  host: env.SMTP_HOST,
  port: env.SMTP_PORT,
  secure: env.SMTP_SECURE,

  // Require encrypted SMTP connections in production.
  requireTLS: env.NODE_ENV === "production" && !env.SMTP_SECURE,

  // Local Mailpit does not require authentication.
  ...(env.SMTP_USER && env.SMTP_PASS
    ? {
        auth: {
          user: env.SMTP_USER,
          pass: env.SMTP_PASS,
        },
      }
    : {}),
});

type SendEmailOptions = {
  to: string;
  subject: string;
  text: string;
};

export const sendEmail = async ({
  to,
  subject,
  text,
}: SendEmailOptions): Promise<void> => {
  await transporter.sendMail({
    from: env.EMAIL_FROM,
    to,
    subject,
    text,
  });
};