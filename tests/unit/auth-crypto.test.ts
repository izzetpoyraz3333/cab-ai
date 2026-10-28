import { describe, expect, it } from "vitest";
import { decrypt, encrypt, hashPassword, safeEqual, verifyPassword } from "@/lib/security/crypto";
import {
  base32Decode,
  base32Encode,
  generateRecoveryCodes,
  generateTotpSecret,
  hashRecoveryCode,
  hotp,
  otpauthUri,
  verifyTotpCode,
} from "@/lib/security/totp";
import { packState, unpackState, validateClaims } from "@/lib/auth/google";

describe("password hashing (scrypt)", () => {
  it("verifies the right password and rejects others", async () => {
    const hash = await hashPassword("correct horse 1");
    expect(hash).toMatch(/^scrypt\$\d+\$\d+\$\d+\$[\w-]+\$[\w-]+$/);
    expect(await verifyPassword("correct horse 1", hash)).toBe(true);
    expect(await verifyPassword("correct horse 2", hash)).toBe(false);
  });

  it("salts every hash", async () => {
    expect(await hashPassword("same-password-1")).not.toBe(await hashPassword("same-password-1"));
  });

  it("rejects malformed stored hashes instead of throwing", async () => {
    expect(await verifyPassword("x", "not-a-hash")).toBe(false);
  });

  it("compares strings in constant time without throwing on length mismatch", () => {
    expect(safeEqual("abc", "abc")).toBe(true);
    expect(safeEqual("abc", "abcd")).toBe(false);
  });
});

describe("secret encryption (AES-256-GCM)", () => {
  const secret = "s".repeat(40);

  it("round-trips and uses a fresh IV each time", () => {
    const a = encrypt("JBSWY3DPEHPK3PXP", secret, "totp");
    expect(a).not.toBe(encrypt("JBSWY3DPEHPK3PXP", secret, "totp"));
    expect(decrypt(a, secret, "totp")).toBe("JBSWY3DPEHPK3PXP");
  });

  it("fails with the wrong key, wrong purpose or tampered data", () => {
    const c = encrypt("secret value", secret, "totp");
    expect(() => decrypt(c, "t".repeat(40), "totp")).toThrow();
    expect(() => decrypt(c, secret, "other")).toThrow();
    const [iv, tag, data] = c.split(".");
    const flipped = data.slice(0, -2) + (data.at(-2) === "A" ? "B" : "A") + data.at(-1);
    expect(() => decrypt([iv, tag, flipped].join("."), secret, "totp")).toThrow();
  });
});

describe("TOTP (RFC 6238)", () => {
  // RFC 6238 Appendix B, SHA-1 key "12345678901234567890", 8 digits.
  const key = Buffer.from("12345678901234567890");
  it.each([
    [59, "94287082"],
    [1111111109, "07081804"],
    [1111111111, "14050471"],
    [1234567890, "89005924"],
    [2000000000, "69279037"],
    [20000000000, "65353130"],
  ])("T=%i → %s", (t, expected) => {
    expect(hotp(key, Math.floor(t / 30), "sha1", 8)).toBe(expected);
  });

  it("base32 round-trips (RFC 4648 vector)", () => {
    expect(base32Encode(Buffer.from("foobar"))).toBe("MZXW6YTBOI");
    expect(base32Decode("MZXW6YTBOI").toString()).toBe("foobar");
    expect(base32Decode(generateTotpSecret())).toHaveLength(20);
  });

  it("accepts ±1 step of drift and refuses replays", () => {
    const secret = generateTotpSecret();
    const now = 1_800_000_000_000;
    const step = Math.floor(now / 30_000);
    const code = hotp(base32Decode(secret), step);
    expect(verifyTotpCode(secret, code, null, now)).toBe(step);
    expect(verifyTotpCode(secret, hotp(base32Decode(secret), step - 1), null, now)).toBe(step - 1);
    expect(verifyTotpCode(secret, hotp(base32Decode(secret), step - 2), null, now)).toBeNull();
    // Already used at this step → rejected.
    expect(verifyTotpCode(secret, code, step, now)).toBeNull();
    expect(verifyTotpCode(secret, "12345", null, now)).toBeNull();
  });

  it("builds a standard otpauth URI", () => {
    const uri = otpauthUri("JBSWY3DPEHPK3PXP", "ada@example.com");
    expect(uri).toMatch(/^otpauth:\/\/totp\/VYRA%20AI%3Aada%40example\.com\?/);
    expect(new URL(uri).searchParams.get("secret")).toBe("JBSWY3DPEHPK3PXP");
  });

  it("recovery codes are unique and hashed case-insensitively", () => {
    const { codes, hashes } = generateRecoveryCodes();
    expect(new Set(codes).size).toBe(10);
    expect(codes[0]).toMatch(/^[A-Z2-9]{4}-[A-Z2-9]{4}$/);
    expect(hashRecoveryCode(codes[0].toLowerCase().replace("-", ""))).toBe(hashes[0]);
  });
});

describe("Google sign-in", () => {
  const state = { state: "s", verifier: "v", nonce: "n-123", next: "/dashboard", exp: Date.now() + 60_000 };

  it("signed state cookies round-trip and reject tampering or expiry", () => {
    const cookie = packState(state);
    expect(unpackState(cookie)).toEqual(state);
    const [payload, mac] = cookie.split(".");
    const forged = Buffer.from(JSON.stringify({ ...state, next: "https://evil.example" })).toString("base64url");
    expect(unpackState(`${forged}.${mac}`)).toBeNull();
    expect(unpackState(`${payload}.x${mac.slice(1)}`)).toBeNull();
    expect(unpackState(packState({ ...state, exp: Date.now() - 1 }))).toBeNull();
    expect(unpackState(undefined)).toBeNull();
  });

  const claims = {
    iss: "https://accounts.google.com",
    aud: "client-id",
    exp: Math.floor(Date.now() / 1000) + 300,
    nonce: "n-123",
    sub: "1234567890",
    email: "Ada@Example.com",
    email_verified: true,
    picture: "http://insecure.example/a.png",
    locale: "tr-TR",
  };
  const expected = { clientId: "client-id", nonce: "n-123" };

  it("accepts valid claims and normalises the profile", () => {
    expect(validateClaims(claims, expected)).toEqual({
      sub: "1234567890",
      email: "ada@example.com",
      emailVerified: true,
      name: undefined,
      picture: undefined,
      locale: "tr",
    });
  });

  it.each([
    ["issuer", { iss: "https://evil.example" }],
    ["audience", { aud: "other-client" }],
    ["expiry", { exp: Math.floor(Date.now() / 1000) - 1 }],
    ["nonce", { nonce: "replayed" }],
    ["subject", { sub: undefined }],
  ])("rejects a bad %s", (_label, override) => {
    expect(validateClaims({ ...claims, ...override }, expected)).toBeNull();
  });
});
