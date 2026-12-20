import { Schema } from "effect";
import { LOCALES } from "./types";

export const LocaleSchema = Schema.Literals(LOCALES);

export const TranslateBatchRequestSchema = Schema.Struct({
  sourceLocale: LocaleSchema,
  targetLocale: LocaleSchema,
  entries: Schema.Record(
    Schema.String.check(Schema.isMinLength(1), Schema.isMaxLength(80)),
    Schema.String.check(Schema.isMinLength(1), Schema.isMaxLength(1200)),
  ),
  persist: Schema.optional(Schema.Boolean),
});
