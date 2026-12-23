import { Router } from "express";
import { forgotPassword, login, logout, refresh, register, resendVerification, verifyEmail } from "./auth.controller.js";
import { forgotPasswordSchema, loginSchema, registerSchema, resendVerificationSchema, verifyEmailSchema } from "./auth.schema.js";
import { validateBody } from "../../middlewares/validate.middleware.js";
import { authRateLimiter, loginRateLimiter, resendVerificationRateLimiter } from "../../middlewares/rate-limit.middleware.js";
import { authenticate } from "../../middlewares/auth.middleware.js";
import { getAuthenticatedUserId } from "../../utils/auth.js";
import { protectLogout, protectRefresh } from "../../middlewares/csrf.middleware.js";

export const authRouter = Router();

authRouter.post(
  "/register",
  authRateLimiter,
  validateBody(registerSchema),
  register,
);

authRouter.post(
  "/verify-email",
  validateBody(verifyEmailSchema),
  verifyEmail,
);

authRouter.post(
  "/email-verification/resend",
  resendVerificationRateLimiter,
  validateBody(resendVerificationSchema),
  resendVerification,
);

authRouter.post(
  "/login",
  loginRateLimiter,
  validateBody(loginSchema),
  login,
);

// Temporary route for authentication middleware testing.
authRouter.get("/test-protected", authenticate, (req, res) => {
  const userId = getAuthenticatedUserId(req);

  res.status(200).json({
    success: true,
    data: {
      userId: userId.toString(),
    },
  });
});

authRouter.post(
  "/refresh",
  protectRefresh,
  refresh,
);

authRouter.post(
  "/logout",
  protectLogout,
  logout,
);

authRouter.post(
  "/password/forgot",
  authRateLimiter,
  validateBody(forgotPasswordSchema),
  forgotPassword,
);