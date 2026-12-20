import { stdin as input, stdout as output } from "node:process";
import * as readline from "node:readline/promises";

const PBKDF2_ITERATIONS = 100_000;
const encoder = new TextEncoder();

function toBase64Url(bytes) {
  return Buffer.from(bytes).toString("base64url");
}

const rl = readline.createInterface({ input, output });
const passphrase = await rl.question("Admin passphrase (14 to 160 chars): ");
rl.close();

if (passphrase.length < 14 || passphrase.length > 160) {
  console.error("Passphrase must be between 14 and 160 characters.");
  process.exit(1);
}

const salt = crypto.getRandomValues(new Uint8Array(16));
const key = await crypto.subtle.importKey("raw", encoder.encode(passphrase), "PBKDF2", false, [
  "deriveBits",
]);
const bits = await crypto.subtle.deriveBits(
  { name: "PBKDF2", hash: "SHA-256", salt, iterations: PBKDF2_ITERATIONS },
  key,
  256,
);

const hash = `pbkdf2_sha256$${PBKDF2_ITERATIONS}$${toBase64Url(salt)}$${toBase64Url(new Uint8Array(bits))}`;
const sessionSecret = toBase64Url(crypto.getRandomValues(new Uint8Array(32)));

console.log(
  "\nAdd these to .dev.vars (local) or Worker secrets (prod, `cf workers secrets update`):\n",
);
console.log(`ADMIN_PASSWORD_HASH=${hash}`);
console.log(`ADMIN_SESSION_SECRET=${sessionSecret}`);
console.log(`ADMIN_SESSION_VERSION=1\n`);
