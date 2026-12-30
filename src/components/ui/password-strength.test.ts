import { describe, expect, it } from "vitest";
import {
  evaluatePasswordStrength,
  isPasswordPolicyBlocked,
  isPasswordWeak,
} from "@/components/ui/password-strength";

describe("evaluatePasswordStrength", () => {
  it("classifies weak, medium, strong, and very strong passwords", () => {
    expect(evaluatePasswordStrength("123").score).toBe(1);
    expect(evaluatePasswordStrength("123456").score).toBe(1);
    expect(evaluatePasswordStrength("aaaaaaaaaa").score).toBe(1);
    expect(evaluatePasswordStrength("A1a!").score).toBe(1);
    expect(evaluatePasswordStrength("Iglesia1").score).toBe(2);
    expect(evaluatePasswordStrength("Iglesia2026").score).toBe(3);
    expect(evaluatePasswordStrength("Iglesia2026!").score).toBe(4);
  });

  it("blocks weak passwords via isPasswordWeak and respects requireStrong flag", () => {
    expect(isPasswordWeak("")).toBe(true);
    expect(isPasswordWeak("123456")).toBe(true);
    expect(isPasswordWeak("iglesia1")).toBe(true);
    expect(isPasswordWeak("Iglesia1")).toBe(false);

    expect(isPasswordPolicyBlocked("123456", true)).toBe(true);
    expect(isPasswordPolicyBlocked("123456", false)).toBe(false);
    expect(isPasswordPolicyBlocked("123", false)).toBe(true);
  });
});
