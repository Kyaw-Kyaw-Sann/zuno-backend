import type { Request } from "express";
import { AppError } from "./app.error.js";

export const getAuthenticatedUserId = (
  req: Request,
): bigint => {
  if (!req.auth) {
    throw new AppError(
      "Authentication required.",
      401,
      "UNAUTHORIZED",
    );
  }

  return req.auth.userId;
};