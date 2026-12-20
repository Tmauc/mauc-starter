const EMAIL_RE = /\b[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}\b/g;
const SECRET_RE =
  /\b(?:sk-[a-zA-Z0-9]{16,}|gh[pousr]_[a-zA-Z0-9]{20,}|AIza[0-9A-Za-z_-]{20,}|eyJ[a-zA-Z0-9_-]{12,}\.[a-zA-Z0-9_-]{12,}\.[a-zA-Z0-9_-]{8,})\b/g;
const BEARER_RE = /\bBearer\s+[a-zA-Z0-9._-]{12,}\b/gi;
const IBAN_RE = /\b[A-Z]{2}\d{2}[A-Z0-9]{10,28}\b/g;
const CARD_RE = /\b(?:\d[ -]*?){13,19}\b/g;
const PHONE_RE = /(?:\+?\d{1,3}[\s.-]?)?(?:\(0\)|0)?[1-9](?:[\s.-]?\d{2}){4}\b/g;
const IPV4_RE = /\b(?:\d{1,3}\.){3}\d{1,3}\b/g;

export function scrubPii(input: string): string {
  return input
    .replace(SECRET_RE, "[REDACTED_SECRET]")
    .replace(BEARER_RE, "Bearer [REDACTED_SECRET]")
    .replace(EMAIL_RE, "[EMAIL]")
    .replace(IBAN_RE, "[IBAN]")
    .replace(CARD_RE, "[CARD]")
    .replace(PHONE_RE, "[PHONE]")
    .replace(IPV4_RE, "[IP]");
}
