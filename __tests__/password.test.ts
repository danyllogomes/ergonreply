import { describe, expect, it } from "vitest";
import { hashPassword, isValidPassword, verifyPassword } from "../lib/password";

describe("password hashing", () => {
  it("verifies the password it hashed and rejects any other", async () => {
    const hash = await hashPassword("correct horse battery");
    expect(hash.startsWith("scrypt$")).toBe(true);
    expect(hash).not.toContain("correct horse battery");
    expect(await verifyPassword("correct horse battery", hash)).toBe(true);
    expect(await verifyPassword("correct horse batterx", hash)).toBe(false);
  });

  it("salts each hash", async () => {
    expect(await hashPassword("same password")).not.toBe(
      await hashPassword("same password")
    );
  });

  it("rejects a missing or malformed stored hash", async () => {
    expect(await verifyPassword("anything", null)).toBe(false);
    expect(await verifyPassword("anything", "")).toBe(false);
    expect(await verifyPassword("anything", "plaintext")).toBe(false);
    expect(await verifyPassword("anything", "scrypt$x$y$z$a$b")).toBe(false);
  });

  it("enforces the length bounds", () => {
    expect(isValidPassword("1234567")).toBe(false);
    expect(isValidPassword("12345678")).toBe(true);
    expect(isValidPassword("a".repeat(201))).toBe(false);
    expect(isValidPassword(12345678)).toBe(false);
  });
});
