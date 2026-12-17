import { describe, expect, it } from "vitest";
import { evaluatePasswordStrength, isPasswordWeak } from "@/components/ui/password-strength";

describe("evaluatePasswordStrength", () => {
  it("classifies weak, medium, strong, and very strong passwords", () => {
    expect(evaluatePasswordStrength("123").score).toBe(1);
    expect(evaluatePasswordStrength("iglesia").score).toBe(1);
    expect(evaluatePasswordStrength("Iglesia1").score).toBe(3);
    expect(evaluatePasswordStrength("Iglesia2026!").score).toBe(4);
  });

  it("blocks weak passwords via isPasswordWeak", () => {
    expect(isPasswordWeak("")).toBe(true);
    expect(isPasswordWeak("1234")).toBe(true);
    expect(isPasswordWeak("iglesia")).toBe(true);
    expect(isPasswordWeak("iglesia1")).toBe(false);
    expect(isPasswordWeak("Iglesia1")).toBe(false);
  });
});
