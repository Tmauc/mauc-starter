import { Schema } from "effect";
import { LOCALES } from "./types";

export const LocaleSchema = Schema.Literal(...LOCALES);

export const TranslateBatchRequestSchema = Schema.Struct({
  sourceLocale: LocaleSchema,
  targetLocale: LocaleSchema,
  entries: Schema.Record({
    key: Schema.String.pipe(Schema.minLength(1), Schema.maxLength(80)),
    value: Schema.String.pipe(Schema.minLength(1), Schema.maxLength(1200)),
  }),
  persist: Schema.optional(Schema.Boolean),
});
