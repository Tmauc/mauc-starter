import { env as workerEnv } from "cloudflare:workers";
import { SITE_CONFIG } from "../../config/site";
import type { WorkersAiBinding, WorkersAiConfig } from "../ai/workersAi";
import type { AdminAuthEnv } from "../auth/adminAuth";
import type { D1DatabaseLike } from "../db/d1Driver";

const DEFAULT_WORKERS_AI_MODEL = "@cf/meta/llama-3.3-70b-instruct-fp8-fast";
const DEFAULT_DAILY_CAP = 200;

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

function parseSafeOrigin(candidate: string | undefined): string | null {
  if (!candidate) return null;
  try {
    const parsed = new URL(candidate);
    if ((parsed.protocol === "https:" || parsed.protocol === "http:") && !parsed.username) {
      return parsed.origin;
    }
  } catch {
    return null;
  }
  return null;
}

export function normalizeSiteOrigin(raw: string | undefined, fallbackOrigin?: string): string {
  return (
    parseSafeOrigin(raw) ??
    parseSafeOrigin(fallbackOrigin) ??
    parseSafeOrigin(SITE_CONFIG.defaultSiteUrl) ??
    SITE_CONFIG.defaultSiteUrl
  );
}

export function parseDailyCap(raw: string | undefined): number {
  if (raw === undefined) return DEFAULT_DAILY_CAP;
  const parsed = Number(raw);
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > 100_000) {
    return 0;
  }
  return parsed;
}

export function readServerEnv(): AppServerEnv {
  const runtimeEnv: Record<string, unknown> = workerEnv;
  const isProd = import.meta.env.PROD;
  const nodeEnv =
    !isProd && typeof process !== "undefined" ? (process.env as Record<string, unknown>) : {};
  const pick = (key: string): string | undefined =>
    readString(runtimeEnv, key) ?? readString(nodeEnv, key);

  return {
    DB: runtimeEnv.DB as D1DatabaseLike | undefined,
    AI: readWorkersAiBinding(runtimeEnv),
    WORKERS_AI_MODEL: pick("WORKERS_AI_MODEL") ?? DEFAULT_WORKERS_AI_MODEL,
    SITE_URL: pick("SITE_URL"),
    ADMIN_PASSWORD_HASH: pick("ADMIN_PASSWORD_HASH"),
    ADMIN_SESSION_SECRET: pick("ADMIN_SESSION_SECRET"),
    ADMIN_SESSION_VERSION: pick("ADMIN_SESSION_VERSION") ?? "1",
    CF_ACCESS_TEAM_DOMAIN: pick("CF_ACCESS_TEAM_DOMAIN"),
    CF_ACCESS_AUD: pick("CF_ACCESS_AUD"),
    RATE_LIMIT_SECRET: pick("RATE_LIMIT_SECRET") ?? (isProd ? undefined : `${SITE_CONFIG.id}-dev`),
    DAILY_AI_TRANSLATION_CAP: pick("DAILY_AI_TRANSLATION_CAP"),
  };
}

export function resolveWorkersAiConfig(env: AppServerEnv): WorkersAiConfig | undefined {
  if (!env.AI) return undefined;
  return {
    binding: env.AI,
    model: env.WORKERS_AI_MODEL ?? DEFAULT_WORKERS_AI_MODEL,
  };
}
