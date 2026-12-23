import { z } from "zod";

// register
const emailSchema = z.string().trim().toLowerCase().max(255).pipe(z.email());

export const registerSchema = z.object({
  name: z.string().trim().min(2).max(100),

  email: emailSchema,

  password: z.string().min(8).max(128),
});

export type RegisterInput = z.infer<typeof registerSchema>;

// verify email and resend
export const verifyEmailSchema = z.object({
  token: z.string().regex(/^[a-f0-9]{64}$/),
});

export const resendVerificationSchema = z.object({
  email: emailSchema,
});

export type VerifyEmailInput = z.infer<typeof verifyEmailSchema>;

export type ResendVerificationInput = z.infer<
  typeof resendVerificationSchema
>;

// login
export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email().max(255)),
  password: z.string().min(1).max(128),
});

export type LoginInput = z.infer<typeof loginSchema>;

// forgot passwword
export const forgotPasswordSchema = z.object({
  email: emailSchema,
});

export type ForgotPasswordInput = z.infer<
  typeof forgotPasswordSchema
>;

// reset password
