import { randomBytes, createCipheriv, createDecipheriv } from "node:crypto";
import { env } from "../config/env.js";
import { logger } from "./logger.js";

// AES-256-GCM at rest for gated-source API keys (X, News), per the
// "secure keys" principle: encrypted at rest, never logged, never returned
// to a client in plaintext once stored.

const ALGORITHM = "aes-256-gcm";
const IV_LENGTH = 12; // recommended for GCM

function resolveKey(): Buffer {
  if (env.ENCRYPTION_KEY) {
    return Buffer.from(env.ENCRYPTION_KEY, "hex");
  }
  logger.warn(
    "ENCRYPTION_KEY is not set — using a random ephemeral key for this process. " +
      "Encrypted values will NOT survive a restart. Set ENCRYPTION_KEY before storing real keys."
  );
  return randomBytes(32);
}

// Resolved once per process. In ephemeral mode this intentionally means a
// restart invalidates previously "encrypted" values — that's the point.
const KEY = resolveKey();

/**
 * Encrypts a plaintext secret (e.g. a provider API key) for storage.
 * Output format: "<ivHex>:<authTagHex>:<ciphertextHex>"
 */
export function encryptSecret(plaintext: string): string {
  const iv = randomBytes(IV_LENGTH);
  const cipher = createCipheriv(ALGORITHM, KEY, iv);
  const ciphertext = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return [iv.toString("hex"), authTag.toString("hex"), ciphertext.toString("hex")].join(":");
}

/**
 * Decrypts a value produced by encryptSecret. Throws if the payload is
 * malformed or the auth tag doesn't verify (tampered/corrupted/wrong key).
 */
export function decryptSecret(payload: string): string {
  const parts = payload.split(":");
  if (parts.length !== 3) {
    throw new Error("Malformed encrypted payload");
  }
  const [ivHex, authTagHex, ciphertextHex] = parts as [string, string, string];
  const decipher = createDecipheriv(ALGORITHM, KEY, Buffer.from(ivHex, "hex"));
  decipher.setAuthTag(Buffer.from(authTagHex, "hex"));
  const plaintext = Buffer.concat([
    decipher.update(Buffer.from(ciphertextHex, "hex")),
    decipher.final(),
  ]);
  return plaintext.toString("utf8");
}

/** Masks a secret for safe display/logging, e.g. "sk-ab••••••••wxyz". */
export function maskSecret(plaintext: string): string {
  if (plaintext.length <= 8) return "•".repeat(plaintext.length);
  return `${plaintext.slice(0, 4)}${"•".repeat(8)}${plaintext.slice(-4)}`;
}
