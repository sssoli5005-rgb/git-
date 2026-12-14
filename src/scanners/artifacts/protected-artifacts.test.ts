import { describe, expect, it } from "vitest";
import { matchArtifactByFeatures } from "./protected-artifacts";

describe("protected artifact feature matching", () => {
  it("requires two distinctive exact feature labels", () => {
    expect(matchArtifactByFeatures(["تمثال نصفي لامرأة", "تاج أزرق طويل ذو قمة مسطحة"])?.id).toBe(
      "nefertiti",
    );
    expect(matchArtifactByFeatures(["تمثال نصفي لامرأة"])).toBeNull();
  });

  it("does not match artifacts from generic partial descriptions", () => {
    expect(matchArtifactByFeatures(["تمثال ملكي", "تاج"])).toBeNull();
  });
});
