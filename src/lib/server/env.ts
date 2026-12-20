import { SITE_CONFIG } from "../../config/site";
import type { WorkersAiBinding, WorkersAiConfig } from "../ai/workersAi";
import type { AdminAuthEnv } from "../auth/adminAuth";
import type { D1DatabaseLike } from "../db/d1Driver";

const DEFAULT_WORKERS_AI_MODEL = "@cf/meta/llama-3.3-70b-instruct-fp8-fast";

export interface AppServerEnv extends AdminAuthEnv {
  readonly DB?: D1DatabaseLike;
  readonly AI?: WorkersAiBinding;
  readonly WORKERS_AI_MODEL?: string;
  readonly SITE_URL?: string;
  readonly RATE_LIMIT_SECRET?: string;
  readonly DAILY_AI_TRANSLATION_CAP?: string;
}

function readString(source: Record<string, unknown>, key: string): string | undefined {
  const val = source[key];
  return typeof val === "string" && val.trim().length > 0 ? val.trim() : undefined;
}

function readWorkersAiBinding(source: Record<string, unknown>): WorkersAiBinding | undefined {
  const candidate = source.AI as { readonly run?: unknown } | undefined;
  return candidate && typeof candidate.run === "function"
    ? (candidate as WorkersAiBinding)
    : undefined;
}

export function readServerEnv(locals: App.Locals | undefined): AppServerEnv {
  const runtimeEnv: Record<string, unknown> = locals?.runtime?.env ?? {};
  const isProd = import.meta.env.PROD;
  const nodeEnv =
    !isProd && typeof process !== "undefined" ? (process.env as Record<string, unknown>) : {};
  const pick = (key: string): string | undefined =>
    readString(runtimeEnv, key) ?? readString(nodeEnv, key);
  const pickOr = (key: string, fallback: string): string => pick(key) ?? fallback;

  return {
    DB: runtimeEnv.DB as D1DatabaseLike | undefined,
    AI: readWorkersAiBinding(runtimeEnv),
    WORKERS_AI_MODEL: pickOr("WORKERS_AI_MODEL", DEFAULT_WORKERS_AI_MODEL),
    SITE_URL: pickOr("SITE_URL", SITE_CONFIG.defaultSiteUrl),
    ADMIN_PASSWORD_HASH: pick("ADMIN_PASSWORD_HASH"),
    ADMIN_SESSION_SECRET: pick("ADMIN_SESSION_SECRET"),
    ADMIN_SESSION_VERSION: pickOr("ADMIN_SESSION_VERSION", "1"),
    CF_ACCESS_TEAM_DOMAIN: pick("CF_ACCESS_TEAM_DOMAIN"),
    CF_ACCESS_AUD: pick("CF_ACCESS_AUD"),
    RATE_LIMIT_SECRET: pickOr("RATE_LIMIT_SECRET", `${SITE_CONFIG.id}-daily-pepper`),
    DAILY_AI_TRANSLATION_CAP: pickOr("DAILY_AI_TRANSLATION_CAP", "200"),
  };
}

export function resolveWorkersAiConfig(env: AppServerEnv): WorkersAiConfig | undefined {
  if (!env.AI) return undefined;
  return {
    binding: env.AI,
    model: env.WORKERS_AI_MODEL ?? DEFAULT_WORKERS_AI_MODEL,
  };
}
