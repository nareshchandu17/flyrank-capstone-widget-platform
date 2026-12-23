import "dotenv/config";
import { z } from "zod";

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().default(4000),
  DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),
  JWT_SECRET: z.string().min(16, "JWT_SECRET must be at least 16 characters"),
  JWT_EXPIRES_IN: z.string().default("7d"),
  FRONTEND_URL: z.string().default("http://localhost:5173"),
  PUBLIC_API_URL: z.string().default("http://localhost:4000"),
  PUBLIC_APP_URL: z.string().url().optional(),
  TRUST_PROXY: z.coerce.number().int().min(0).default(1),

  RATE_LIMIT_WINDOW_MS: z.coerce.number().default(60_000),
  RATE_LIMIT_MAX_PER_IP: z.coerce.number().default(20),
  RATE_LIMIT_MAX_PER_WIDGET: z.coerce.number().default(60),

  GEO_PROVIDER_TIMEOUT_MS: z.coerce.number().default(2000),
  SMTP_HOST: z.string().default("localhost"),
  SMTP_PORT: z.coerce.number().default(1025),
  SMTP_FROM: z.string().default("no-reply@widget-platform.local"),

  GEMINI_API_KEY: z.string().optional(),
  GEMINI_MODEL: z.string().min(1).default("gemini-3.5-flash-lite"),
  AI_DAILY_TENANT_LIMIT: z.coerce.number().int().positive().default(50),
  AI_TIMEOUT_MS: z.coerce.number().int().min(1000).max(60000).default(12000),
  AI_SPAM_THRESHOLD: z.coerce.number().min(0.1).max(0.99).default(0.7),
});

function loadEnv() {
  const parsed = envSchema.safeParse(process.env);
  if (!parsed.success) {
    console.error("Invalid environment configuration:", parsed.error.flatten().fieldErrors);
    process.exit(1);
  }
  return parsed.data;
}

export const env = loadEnv();
