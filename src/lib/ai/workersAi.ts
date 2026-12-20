import { Effect } from "effect";

export interface WorkersAiBinding {
  readonly run: (model: string, inputs: Record<string, unknown>) => Promise<unknown>;
}

export interface WorkersAiConfig {
  readonly binding: WorkersAiBinding;
  readonly model: string;
}

export interface WorkersAiCallOptions {
  readonly maxTokens?: number;
  readonly timeoutMs?: number;
  readonly jsonSchema?: Record<string, unknown>;
}

const DEFAULT_TIMEOUT_MS = 28_000;

function extractWorkersAiText(payload: unknown): string {
  if (typeof payload === "string") return payload;
  if (!payload || typeof payload !== "object") return "";
  const record = payload as Record<string, unknown>;
  if (typeof record.response === "string") return record.response;
  if (record.response && typeof record.response === "object") {
    return JSON.stringify(record.response);
  }
  const choices = record.choices;
  if (Array.isArray(choices) && choices.length > 0) {
    const first = choices[0] as { message?: { content?: unknown } } | undefined;
    if (typeof first?.message?.content === "string") return first.message.content;
  }
  return "";
}

export function callWorkersAiRaw(
  config: WorkersAiConfig,
  systemPrompt: string,
  userPayload: string,
  options: WorkersAiCallOptions = {},
): Effect.Effect<string, Error> {
  const maxTokens = options.maxTokens ?? 2048;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  return Effect.tryPromise({
    try: async () => {
      let timer: ReturnType<typeof setTimeout> | undefined;
      try {
        const timeoutPromise = new Promise<never>((_, reject) => {
          timer = setTimeout(() => {
            reject(new Error("Workers AI request timed out"));
          }, timeoutMs);
        });
        const responseFormat = options.jsonSchema
          ? { type: "json_schema", json_schema: options.jsonSchema }
          : { type: "json_object" };
        const raw = await Promise.race([
          config.binding.run(config.model, {
            messages: [
              { role: "system", content: systemPrompt },
              { role: "user", content: userPayload },
            ],
            temperature: 0.2,
            max_tokens: maxTokens,
            response_format: responseFormat,
          }),
          timeoutPromise,
        ]);
        const text = extractWorkersAiText(raw).trim();
        if (!text) throw new Error("Empty Workers AI response");
        return text;
      } finally {
        if (timer) clearTimeout(timer);
      }
    },
    catch: (err) => (err instanceof Error ? err : new Error("Workers AI call failed")),
  });
}
