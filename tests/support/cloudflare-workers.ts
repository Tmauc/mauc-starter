// Node stand-in for the workerd-only `cloudflare:workers` module: no bindings outside Workers.
export const env: Record<string, unknown> = {};
