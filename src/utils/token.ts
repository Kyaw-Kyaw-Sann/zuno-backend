import jwt from "jsonwebtoken";
import { randomBytes, createHash } from "node:crypto";
import { env } from "../config/env.js";

export const generateAccessToken = (userId: bigint): string => {
  return jwt.sign({}, env.JWT_ACCESS_SECRET, {
    subject: userId.toString(),
    algorithm: "HS256",
    expiresIn: env.JWT_ACCESS_EXPIRES_IN_SECONDS,
    issuer: "zuno",
    audience: "zuno-api",
  });
};

export const verifyAccessToken = (token: string): string => {
  const payload = jwt.verify(token, env.JWT_ACCESS_SECRET, {
    algorithms: ["HS256"],
    issuer: "zuno",
    audience: "zuno-api",
  });

  if (
    typeof payload === "string" ||
    typeof payload.sub !== "string" ||
    !/^[1-9]\d*$/.test(payload.sub)
  ) {
    throw new Error("Invalid access token payload.");
  }

  return payload.sub;
};

export const generateRandomToken = (): string => {
  return randomBytes(32).toString("hex");
};

export const hashToken = (token: string): string => {
  return createHash("sha256").update(token).digest("hex");
};

export const getRefreshTokenExpiry = (): Date => {
  return new Date(
    Date.now() +
      env.REFRESH_TOKEN_EXPIRES_IN_DAYS * 24 * 60 * 60 * 1000,
  );
};
