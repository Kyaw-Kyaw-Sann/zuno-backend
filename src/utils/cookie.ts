import { doubleCsrf } from "csrf-csrf";
import type { CookieOptions, Request, Response } from "express";
import { env } from "../config/env.js";
import { hashToken } from "./token.js";

const isProduction = env.NODE_ENV === "production";

export const REFRESH_COOKIE_NAME = isProduction
  ? "__Host-zuno_refresh"
  : "zuno_refresh";

const refreshCookieOptions: CookieOptions = {
  httpOnly: true,
  secure: isProduction,
  sameSite: "lax",
  path: "/",
};

const { generateCsrfToken } = doubleCsrf({
  getSecret: () => env.CSRF_SECRET,
  getSessionIdentifier: (req) => {
    const token: unknown = req.cookies?.[REFRESH_COOKIE_NAME];
    return typeof token === "string" ? hashToken(token) : "";
  },
  cookieName: isProduction ? "__Host-zuno_csrf" : "zuno_csrf",
  cookieOptions: { ...refreshCookieOptions, httpOnly: false },
});

export const setRefreshCookie = (
  res: Response,
  token: string,
  expiresAt: Date,
): void => {
  res.cookie(REFRESH_COOKIE_NAME, token, {
    ...refreshCookieOptions,
    expires: expiresAt,
  });
};

export const clearRefreshCookie = (
  res: Response,
): void => {
  res.clearCookie(
    REFRESH_COOKIE_NAME,
    refreshCookieOptions,
  );
};

export function setSessionCookies(req: Request, res: Response, token: string, expiresAt: Date) {
  setRefreshCookie(res, token, expiresAt);
  // Bind the CSRF token to the new refresh cookie before the browser sends it back.
  req.cookies[REFRESH_COOKIE_NAME] = token;
  const csrfToken = generateCsrfToken(req, res, {
    overwrite: true,
    cookieOptions: { expires: expiresAt },
  });
  res.set("X-CSRF-Token", csrfToken);
}
