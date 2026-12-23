import { doubleCsrf } from "csrf-csrf";
import { env } from "../config/env.js";
import { REFRESH_COOKIE_NAME } from "../utils/cookie.js";
import { AppError } from "../utils/app.error.js";
import type { RequestHandler, Response } from "express";

const isProduction = env.NODE_ENV === "production";

export const CSRF_COOKIE_NAME = isProduction
  ? "__Host-zuno_csrf"
  : "zuno_csrf";

export const {
  generateCsrfToken,
  doubleCsrfProtection,
  invalidCsrfTokenError,
  validateRequest
} = doubleCsrf({
  getSecret: () => env.CSRF_SECRET,

  // Bind CSRF tokens to the current refresh session.
  getSessionIdentifier: (req) =>
    req.cookies[REFRESH_COOKIE_NAME] ?? "",

  cookieName: CSRF_COOKIE_NAME,

  cookieOptions: {
    httpOnly: true,
    secure: isProduction,
    sameSite: "lax",
    path: "/",
  },

  getCsrfTokenFromRequest: (req) =>
    req.get("X-CSRF-Token"),
});

export const protectRefresh: RequestHandler = (req, _res, next) => {
  const refreshToken: unknown = req.cookies?.[REFRESH_COOKIE_NAME];

  if (
    typeof refreshToken !== "string" ||
    !/^[a-f0-9]{64}$/.test(refreshToken)
  ) {
    throw new AppError(
      "Invalid refresh token.",
      401,
      "INVALID_REFRESH_TOKEN",
    );
  }

  // Browser requests must come from our frontend.
  const origin = req.get("Origin");

  if (origin !== new URL(env.FRONTEND_URL).origin) {
    throw new AppError(
      "Origin validation failed.",
      403,
      "CSRF_VALIDATION_FAILED",
    );
  }

  // Validate the signed CSRF cookie against the request header.
  if (!validateRequest(req)) {
    throw new AppError(
      "CSRF validation failed.",
      403,
      "CSRF_VALIDATION_FAILED",
    );
  }

  next();
};

export const protectLogout: RequestHandler = (req, _res, next) => {
  if (req.get("Origin") !== new URL(env.FRONTEND_URL).origin) {
    throw new AppError(
      "Origin validation failed.",
      403,
      "CSRF_VALIDATION_FAILED",
    );
  }

  // After logout, the browser has no refresh cookie.
  // Allow repeated logout requests to finish successfully.
  if (req.cookies?.[REFRESH_COOKIE_NAME] === undefined) {
    next();
    return;
  }

  if (!validateRequest(req)) {
    throw new AppError(
      "CSRF validation failed.",
      403,
      "CSRF_VALIDATION_FAILED",
    );
  }

  next();
};

export const clearCsrfCookie = (res: Response): void => {
  // Use the same cookie options used when issuing the CSRF cookie.
  res.clearCookie(CSRF_COOKIE_NAME, {
    httpOnly: true,
    secure: isProduction,
    sameSite: "lax",
    path: "/",
  });
};