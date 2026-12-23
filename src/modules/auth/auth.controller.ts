import type { RequestHandler } from "express";
import { env } from "../../config/env.js";
import { AppError } from "../../utils/app.error.js";
import {
  clearRefreshCookie,
  REFRESH_COOKIE_NAME,
  setRefreshCookie,
  setSessionCookies,
} from "../../utils/cookie.js";
import type {
  ForgotPasswordInput,
  LoginInput,
  RegisterInput,
  ResendVerificationInput,
  VerifyEmailInput,
} from "./auth.schema.js";
import {
  forgotUserPassword,
  loginUser,
  logoutUser,
  refreshUserSession,
  registerUser,
  resendVerificationEmail,
  verifyUserEmail,
} from "./auth.service.js";
import { clearCsrfCookie, generateCsrfToken } from "../../middlewares/csrf.middleware.js";

export const register: RequestHandler<
  Record<string, never>,
  unknown,
  RegisterInput
> = async (req, res) => {
  const data = await registerUser(req.body);

  res.status(201).json({
    success: true,
    data,
  });
};

export const login: RequestHandler<
  Record<string, never>,
  unknown,
  LoginInput
> = async (req, res) => {
  const { data, refreshToken, expiresAt } = await loginUser(req.body);

  setRefreshCookie(res, refreshToken, expiresAt);

  // Bind the new CSRF token to the newly created refresh token.
  req.cookies[REFRESH_COOKIE_NAME] = refreshToken;

  const csrfToken = generateCsrfToken(req, res, {
    overwrite: true,
  });

  res.setHeader("X-CSRF-Token", csrfToken);
  res.setHeader("Cache-Control", "no-store");

  // Never include the refresh token in the JSON response.
  res.status(200).json({
    success: true,
    data,
  });
};

export const verifyEmail: RequestHandler<
  Record<string, never>,
  unknown,
  VerifyEmailInput
> = async (req, res) => {
  const data = await verifyUserEmail(req.body);

  res.status(200).json({
    success: true,
    data,
  });
};

export const resendVerification: RequestHandler<
  Record<string, never>,
  unknown,
  ResendVerificationInput
> = async (req, res) => {
  const data = await resendVerificationEmail(req.body);

  res.status(200).json({
    success: true,
    data,
  });
};

export const refresh: RequestHandler = async (req, res) => {
  const refreshToken: string = req.cookies[REFRESH_COOKIE_NAME];

  const result = await refreshUserSession(refreshToken);

  setRefreshCookie(
    res,
    result.refreshToken,
    result.expiresAt,
  );

  // CSRF tokens are bound to the refresh token.
  // Generate a new CSRF token whenever the refresh token rotates.
  req.cookies[REFRESH_COOKIE_NAME] = result.refreshToken;

  const csrfToken = generateCsrfToken(req, res, {
    overwrite: true,
    cookieOptions: {
      expires: result.expiresAt,
    },
  });

  res.setHeader("X-CSRF-Token", csrfToken);
  res.setHeader("Cache-Control", "no-store");

  res.status(200).json({
    success: true,
    data: result.data,
  });
};

export const logout: RequestHandler = async (req, res) => {
  const refreshToken: unknown = req.cookies?.[REFRESH_COOKIE_NAME];

  if (typeof refreshToken === "string") {
    await logoutUser(refreshToken);
  }

  clearRefreshCookie(res);
  clearCsrfCookie(res);

  res.setHeader("Cache-Control", "no-store");

  // A 204 response has no JSON body.
  res.status(204).end();
};

export const forgotPassword: RequestHandler<
  Record<string, never>,
  unknown,
  ForgotPasswordInput
> = async (req, res) => {
  const data = await forgotUserPassword(req.body);

  res.setHeader("Cache-Control", "no-store");

  res.status(200).json({
    success: true,
    data,
  });
};