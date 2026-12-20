import { Schema } from "effect";

export const LocaleSchema = Schema.Literal("en", "fr");

export const TranslateBatchRequestSchema = Schema.Struct({
  sourceLocale: LocaleSchema,
  targetLocale: LocaleSchema,
  entries: Schema.Record({
    key: Schema.String.pipe(Schema.minLength(1), Schema.maxLength(80)),
    value: Schema.String.pipe(Schema.minLength(1), Schema.maxLength(1200)),
  }),
  persist: Schema.optional(Schema.Boolean),
});
