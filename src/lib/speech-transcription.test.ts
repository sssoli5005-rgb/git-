import { describe, expect, it } from "vitest";

import { normalizeTranscriptionText, resampleAudioBuffer } from "./speech-transcription";

describe("normalizeTranscriptionText", () => {
  it("collapses whitespace and preserves multilingual text", () => {
    expect(normalizeTranscriptionText("  مرحبًا\n\tworld   again  ")).toBe("مرحبًا world again");
  });

  it("returns an empty string for missing or blank model output", () => {
    expect(normalizeTranscriptionText(undefined)).toBe("");
    expect(normalizeTranscriptionText("   ")).toBe("");
  });
});

describe("resampleAudioBuffer", () => {
  it("converts stereo input to mono at the requested sample rate", () => {
    const left = Float32Array.from([1, 1, 1, 1]);
    const right = Float32Array.from([-1, -1, -1, -1]);
    const result = resampleAudioBuffer({
      length: 4,
      numberOfChannels: 2,
      sampleRate: 48_000,
      getChannelData: (channel) => (channel === 0 ? left : right),
    }, 16_000);

    expect(result).toHaveLength(1);
    expect(result[0]).toBe(0);
  });

  it("preserves mono samples when the sample rate is unchanged", () => {
    const samples = Float32Array.from([0, 0.5, -0.5, 1]);
    const result = resampleAudioBuffer({
      length: samples.length,
      numberOfChannels: 1,
      sampleRate: 16_000,
      getChannelData: () => samples,
    });

    expect(Array.from(result)).toEqual(Array.from(samples));
  });

  it("rejects invalid audio buffers", () => {
    expect(() =>
      resampleAudioBuffer({
        length: 0,
        numberOfChannels: 1,
        sampleRate: 16_000,
        getChannelData: () => new Float32Array(),
      }),
    ).toThrow("Invalid audio buffer");
  });
});
