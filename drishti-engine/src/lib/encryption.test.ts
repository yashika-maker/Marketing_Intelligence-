import { describe, it, expect } from "vitest";
import { encryptSecret, decryptSecret, maskSecret } from "./encryption.js";

describe("encryptSecret / decryptSecret", () => {
  it("round-trips a plaintext value", () => {
    const secret = "sk-live-abc123xyz789";
    const encrypted = encryptSecret(secret);
    expect(encrypted).not.toContain(secret);
    expect(decryptSecret(encrypted)).toBe(secret);
  });

  it("produces a different ciphertext each time (random IV)", () => {
    const secret = "same-secret-value";
    const a = encryptSecret(secret);
    const b = encryptSecret(secret);
    expect(a).not.toBe(b);
    expect(decryptSecret(a)).toBe(secret);
    expect(decryptSecret(b)).toBe(secret);
  });

  it("throws on a tampered payload", () => {
    const encrypted = encryptSecret("secret");
    const parts = encrypted.split(":");
    const ciphertext = parts[2]!;
    // Flip the first hex nibble to something guaranteed different, so this
    // test is deterministic regardless of what the random ciphertext starts with.
    const flipped = (ciphertext[0] === "0" ? "1" : "0") + ciphertext.slice(1);
    const tampered = [parts[0], parts[1], flipped].join(":");
    expect(() => decryptSecret(tampered)).toThrow();
  });

  it("throws on a malformed payload", () => {
    expect(() => decryptSecret("not-a-valid-payload")).toThrow("Malformed encrypted payload");
  });
});

describe("maskSecret", () => {
  it("masks the middle of a long secret", () => {
    const masked = maskSecret("sk-1234567890abcdef");
    expect(masked.startsWith("sk-1")).toBe(true);
    expect(masked.endsWith("cdef")).toBe(true);
    expect(masked).not.toContain("567890");
  });
});
