import type { RequestHandler } from "express";
import { prisma } from "../lib/prisma.js";
import { AppError } from "../utils/app.error.js";
import { verifyAccessToken } from "../utils/token.js";

export const authenticate: RequestHandler = async (
  req,
  _res,
  next,
) => {
  const authorization = req.get("Authorization");

  if (!authorization) {
    throw new AppError(
      "Authentication required.",
      401,
      "UNAUTHORIZED",
    );
  }

  const [scheme, token, extra] = authorization.split(" ");

  if (
    scheme?.toLowerCase() !== "bearer" ||
    !token ||
    extra !== undefined
  ) {
    throw new AppError(
      "Invalid authorization header.",
      401,
      "UNAUTHORIZED",
    );
  }

  let userId: bigint;

  try {
    userId = BigInt(verifyAccessToken(token));
  } catch {
    throw new AppError(
      "Invalid or expired access token.",
      401,
      "INVALID_ACCESS_TOKEN",
    );
  }

  // Check the current account status instead of trusting JWT claims.
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      status: true,
      emailVerifiedAt: true,
    },
  });

  if (!user) {
    throw new AppError(
      "Authentication required.",
      401,
      "UNAUTHORIZED",
    );
  }

  if (user.status !== "ACTIVE") {
    throw new AppError(
      "Your account has been suspended.",
      403,
      "ACCOUNT_SUSPENDED",
    );
  }

  if (!user.emailVerifiedAt) {
    throw new AppError(
      "Please verify your email address.",
      403,
      "EMAIL_NOT_VERIFIED",
    );
  }

  req.auth = {
    userId: user.id,
  };

  next();
};