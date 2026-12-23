import "dotenv/config";
import { z } from "zod";

const envSchema = z.object({
  PORT: z
    .string()
    .regex(/^\d+$/)
    .transform(Number)
    .pipe(z.number().int().min(1).max(65535))
    .default(3000),

  NODE_ENV: z
    .enum(["development", "test", "production"])
    .default("development"),

  DATABASE_URL: z.string().min(1),

  FRONTEND_URL: z.url(),

  JWT_ACCESS_SECRET: z.string().min(64),

  JWT_ACCESS_EXPIRES_IN_SECONDS: z.coerce
    .number()
    .int()
    .positive()
    .default(900),

  REFRESH_TOKEN_EXPIRES_IN_DAYS: z.coerce
    .number()
    .int()
    .positive()
    .default(7),

  CSRF_SECRET: z.string().min(64),
  SMTP_HOST: z.string().min(1),

SMTP_PORT: z.coerce
  .number()
  .int()
  .min(1)
  .max(65535)
  .default(1025),

// Avoid z.coerce.boolean() because "false" becomes true.
SMTP_SECURE: z
  .enum(["true", "false"])
  .default("false")
  .transform((value) => value === "true"),

SMTP_USER: z.string().default(""),
SMTP_PASS: z.string().default(""),

EMAIL_FROM: z.string().min(1),
});

const result = envSchema.safeParse(process.env);

if (!result.success) {
  console.error(
    "Invalid environment variables:",
    result.error.issues.map((issue) => issue.path.join(".")),
  );

  throw new Error("Invalid environment configuration.");
}

export const env = result.data;