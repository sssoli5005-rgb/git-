import { describe, expect, it } from "vitest";
import { buildSystemPrompt } from "./scanner";

describe("artifact scanner system prompt", () => {
  it("includes the visual decision steps and the full protected-artifact catalog", () => {
    const prompt = buildSystemPrompt();

    expect(prompt).toContain("=== الخطوة 1: استخراج البصمة البصرية ===");
    expect(prompt).toContain("=== الخطوة 2: مطابقة البصمة ===");
    expect(prompt).toContain("=== الخطوة 3: قواعد التمييز ===");
    expect(prompt).toContain('"id": "obelisk"');
    expect(prompt).toContain('"visualSignature"');
    expect(prompt).toContain('"disambiguation": "لو رأس ابن آوى = أنوبيس"');
    expect(prompt).toContain('"id": "sekhmet-lioness"');
  });
});
