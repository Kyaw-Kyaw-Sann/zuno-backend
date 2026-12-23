import { Session } from "node:inspector";
import { env } from "../../config/env.js";
import { prisma } from "../../lib/prisma.js";
import { AppError } from "../../utils/app.error.js";
import { hashPassword, verifyPassword } from "../../utils/password.js";
import {
  generateAccessToken,
  generateRandomToken,
  getRefreshTokenExpiry,
  hashToken,
} from "../../utils/token.js";
import { sendPasswordResetEmail, sendVerificationEmail } from "./auth.email.js";
import type {
  ForgotPasswordInput,
  LoginInput,
  RegisterInput,
  ResendVerificationInput,
  VerifyEmailInput,
} from "./auth.schema.js";

export const registerUser = async (input: RegisterInput) => {
  const { name, email, password } = input;

  const existingUser = await prisma.user.findUnique({
    where: { email },
    select: { id: true },
  });

  if (existingUser) {
    throw new AppError("Email already exists.", 409, "EMAIL_ALREADY_EXISTS");
  }

  const passwordHash = await hashPassword(password);

  const verificationToken = generateRandomToken();
  const tokenHash = hashToken(verificationToken);

  // Verification token expires after 24 hours.
  const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);

  // Nested writes are atomic: all three records succeed or roll back.
  const user = await prisma.user
    .create({
      data: {
        name,
        email,

        authAccounts: {
          create: {
            provider: "LOCAL",
            providerAccountId: email,
            passwordHash,
          },
        },

        verificationTokens: {
          create: {
            tokenHash,
            purpose: "EMAIL_VERIFY",
            expiresAt,
          },
        },
      },

      select: {
        id: true,
        name: true,
        email: true,
        emailVerifiedAt: true,
        status: true,
      },
    })
    .catch((error: unknown) => {
      // Handle concurrent registration with the same email.
      if (
        typeof error === "object" &&
        error !== null &&
        "code" in error &&
        error.code === "P2002"
      ) {
        throw new AppError(
          "Email already exists.",
          409,
          "EMAIL_ALREADY_EXISTS",
        );
      }

      throw error;
    });

  let verificationEmailSent = false;

  // Send email after the database transaction succeeds.
  try {
    await sendVerificationEmail(user.email, verificationToken);

    verificationEmailSent = true;
  } catch {
    // Keep the account; the user can request another verification email.
    console.error("Failed to send verification email.");
  }

  return {
    user: {
      id: user.id.toString(),
      name: user.name,
      email: user.email,
      emailVerified: user.emailVerifiedAt !== null,
      status: user.status,
    },
    verificationEmailSent,
  };
};

export const loginUser = async (input: LoginInput) => {
  const { email, password } = input;

  const user = await prisma.user.findUnique({
    where: { email },
    select: {
      id: true,
      name: true,
      email: true,
      emailVerifiedAt: true,
      status: true,
      authAccounts: {
        where: { provider: "LOCAL" },
        select: { passwordHash: true },
      },
    },
  });

  const passwordHash = user?.authAccounts[0]?.passwordHash;

  // Use the same error for unknown accounts and incorrect passwords.
  if (!user || !passwordHash) {
    throw new AppError(
      "Invalid email or password.",
      401,
      "INVALID_CREDENTIALS",
    );
  }

  const isPasswordValid = await verifyPassword(
    password,
    passwordHash,
  );

  if (!isPasswordValid) {
    throw new AppError(
      "Invalid email or password.",
      401,
      "INVALID_CREDENTIALS",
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

  const accessToken = generateAccessToken(user.id);
  const refreshToken = generateRandomToken();
  const expiresAt = getRefreshTokenExpiry();

  // Store only the refresh token hash.
  await prisma.authSession.create({
    data: {
      userId: user.id,
      refreshTokenHash: hashToken(refreshToken),
      expiresAt,
    },
  });

  return {
    data: {
      accessToken,
      tokenType: "Bearer",
      expiresIn: env.JWT_ACCESS_EXPIRES_IN_SECONDS,
      user: {
        id: user.id.toString(),
        name: user.name,
        email: user.email,
        emailVerified: true,
        status: user.status,
      },
    },
    refreshToken,
    expiresAt,
  };
};

export const verifyUserEmail = async (input: VerifyEmailInput) => {
  const tokenHash = hashToken(input.token);

  await prisma.$transaction(async (tx) => {
    const now = new Date();

    const verificationToken = await tx.verificationToken.findUnique({
      where: { tokenHash },
      include: {
        user: {
          select: {
            id: true,
            emailVerifiedAt: true,
          },
        },
      },
    });

    if (
      !verificationToken ||
      verificationToken.purpose !== "EMAIL_VERIFY" ||
      verificationToken.usedAt ||
      verificationToken.expiresAt <= now
    ) {
      throw new AppError(
        "Invalid or expired verification token.",
        400,
        "INVALID_OR_EXPIRED_TOKEN",
      );
    }

    if (verificationToken.user.emailVerifiedAt) {
      throw new AppError(
        "Email is already verified.",
        409,
        "EMAIL_ALREADY_VERIFIED",
      );
    }

    // Conditional update prevents concurrent verification.
    const updatedUser = await tx.user.updateMany({
      where: {
        id: verificationToken.userId,
        emailVerifiedAt: null,
      },
      data: {
        emailVerifiedAt: now,
      },
    });

    if (updatedUser.count !== 1) {
      throw new AppError(
        "Email is already verified.",
        409,
        "EMAIL_ALREADY_VERIFIED",
      );
    }

    // Atomically consume the token.
    const consumedToken = await tx.verificationToken.updateMany({
      where: {
        id: verificationToken.id,
        usedAt: null,
        expiresAt: { gt: now },
      },
      data: {
        usedAt: now,
      },
    });

    if (consumedToken.count !== 1) {
      throw new AppError(
        "Invalid or expired verification token.",
        400,
        "INVALID_OR_EXPIRED_TOKEN",
      );
    }
  });

  return {
    emailVerified: true,
    message: "Email verified successfully.",
  };
};

export const resendVerificationEmail = async (
  input: ResendVerificationInput,
) => {
  // Return the same response regardless of account existence.
  const response = {
    message: "If verification is required, an email will be sent.",
  };

  const user = await prisma.user.findUnique({
    where: { email: input.email },
    select: {
      id: true,
      email: true,
      emailVerifiedAt: true,
      status: true,
    },
  });

  if (!user || user.emailVerifiedAt || user.status !== "ACTIVE") {
    return response;
  }

  const verificationToken = generateRandomToken();

  await prisma.verificationToken.create({
    data: {
      userId: user.id,
      tokenHash: hashToken(verificationToken),
      purpose: "EMAIL_VERIFY",

      // Verification token expires after 24 hours.
      expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
    },
  });

  try {
    await sendVerificationEmail(user.email, verificationToken);
  } catch {
    // Do not expose email delivery failures or account existence.
    console.error("Failed to resend verification email.");
  }

  return response;
};

export const refreshUserSession = async (refreshToken: string) => {
  const tokenHash = hashToken(refreshToken);

  const session = await prisma.authSession.findUnique({
    where: {
      refreshTokenHash: tokenHash,
    },
    include: {
      user: {
        select: {
          id: true,
          status: true,
          emailVerifiedAt: true,
        },
      },
    },
  });

  if (!session || session.revokedAt) {
    throw new AppError(
      "Invalid refresh token.",
      401,
      "INVALID_REFRESH_TOKEN",
    );
  }

  const now = new Date();

  if (session.expiresAt <= now) {
    throw new AppError(
      "Session expired. Please sign in again.",
      401,
      "SESSION_EXPIRED",
    );
  }

  if (session.user.status !== "ACTIVE") {
    throw new AppError(
      "Your account has been suspended.",
      403,
      "ACCOUNT_SUSPENDED",
    );
  }

  if (!session.user.emailVerifiedAt) {
    throw new AppError(
      "Invalid refresh session.",
      401,
      "INVALID_REFRESH_TOKEN",
    );
  }

  const accessToken = generateAccessToken(session.user.id);
  const newRefreshToken = generateRandomToken();

  // Compare and replace the old hash in one atomic database operation.
  // Concurrent requests using the same token can succeed only once.
  const updatedSession = await prisma.authSession.updateMany({
    where: {
      id: session.id,
      refreshTokenHash: tokenHash,
      revokedAt: null,
      expiresAt: {
        gt: new Date(),
      },
    },
    data: {
      refreshTokenHash: hashToken(newRefreshToken),
    },
  });

  if (updatedSession.count !== 1) {
    throw new AppError(
      "Invalid refresh token.",
      401,
      "INVALID_REFRESH_TOKEN",
    );
  }

  return {
    data: {
      accessToken,
      tokenType: "Bearer",
      expiresIn: env.JWT_ACCESS_EXPIRES_IN_SECONDS,
    },
    refreshToken: newRefreshToken,

    // Keep the expiry originally assigned at login.
    expiresAt: session.expiresAt,
  };
};

export const logoutUser = async (refreshToken: string): Promise<void> => {
  await prisma.authSession.updateMany({
    where: {
      refreshTokenHash: hashToken(refreshToken),
      revokedAt: null,
    },
    data: {
      revokedAt: new Date(),
    },
  });
};

export const forgotUserPassword = async (
  input: ForgotPasswordInput,
) => {
  const response = {
    message: "If the account is eligible, a reset email will be sent.",
  };

  const user = await prisma.user.findUnique({
    where: {
      email: input.email,
    },
    select: {
      id: true,
      email: true,
      status: true,
      authAccounts: {
        where: {
          provider: "LOCAL",
        },
        select: {
          passwordHash: true,
        },
      },
    },
  });

  // Google-only and suspended accounts receive the same public response.
  if (
    !user ||
    user.status !== "ACTIVE" ||
    !user.authAccounts[0]?.passwordHash
  ) {
    return response;
  }

  const resetToken = generateRandomToken();

  await prisma.verificationToken.create({
    data: {
      userId: user.id,

      // Store the hash. Send the original token only by email.
      tokenHash: hashToken(resetToken),
      purpose: "PASSWORD_RESET",
      expiresAt: new Date(
        Date.now() + 30 * 60 * 1000,
      ),
    },
  });

  try {
    // Send after the token has been saved successfully.
    await sendPasswordResetEmail(
      user.email,
      resetToken,
    );
  } catch {
    // Keep the public response generic even if email delivery fails.
    console.error("Failed to send password reset email.");
  }

  return response;
};