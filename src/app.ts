import express from "express";
import cors from "cors";
import helmet from "helmet";
import cookieParser from "cookie-parser";

import { env } from "./config/env.js";
import { errorHandler } from "./middlewares/error.middleware.js";
import { authRouter } from "./modules/auth/auth.routes.js";

export const app = express();

app.disable("x-powered-by");

// Global middlewares
app.use(helmet());

app.use(
  cors({
    origin: env.FRONTEND_URL,
    credentials: true,
    // Allow frontend JavaScript to read the CSRF response header.
    exposedHeaders: ["X-CSRF-Token"],
  }),
);

app.use(express.json({ limit: "100kb" }));
app.use(cookieParser());

// Health endpoint
app.get("/api/health", (_req, res) => {
  res.status(200).json({
    message: "Server is healthy.",
  });
});

// API routes will be registered here.

app.use("/api/v1/auth", authRouter);

// Not found handler
app.use((_req, res) => {
  res.status(404).json({
    success: false,
    error: {
      code: "NOT_FOUND",
      message: "Route not found.",
    },
  });
});

// Global error handler
app.use(errorHandler);
