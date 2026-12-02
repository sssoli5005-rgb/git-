import { describe, expect, it, vi } from "vitest";
import { handleSpeechTranscription } from "./speech-transcription-api";

function audioRequest(language = "ar", size = 10) {
  const request = new Request("https://athara.test/api/voice/transcribe", { method: "POST" });
  const audio = {
    size,
    type: "audio/webm",
    arrayBuffer: async () => new ArrayBuffer(size),
  };
  const form = { get: (name: string) => name === "audio" ? audio : name === "language" ? language : null } as unknown as FormData;
  Object.defineProperty(request, "formData", { value: async () => form });
  return request;
}

describe("isolated speech transcription providers", () => {
  it("returns a clear configuration response when no voice provider or AI binding exists", async () => {
    const response = await handleSpeechTranscription(audioRequest(), {});
    expect(response.status).toBe(503);
    await expect(response.json()).resolves.toMatchObject({ code: "speech_providers_not_configured" });
  });

  it("uses the Cloudflare Workers AI Whisper fallback when external keys are not configured", async () => {
    const ai = { run: vi.fn().mockResolvedValue({ text: "أهلاً بك في مصر" }) };
    const response = await handleSpeechTranscription(audioRequest("ar"), { AI: ai });
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({
      text: "أهلاً بك في مصر",
      providersUsed: ["cloudflare-whisper-turbo"],
      agreement: 1,
    });
    expect(ai.run).toHaveBeenCalledWith("@cf/openai/whisper-large-v3-turbo", expect.objectContaining({
      task: "transcribe", language: "ar",
    }));
  });

  it("uses Cloudflare Whisper if a configured external provider fails", async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(new Response("rate limited", { status: 429 }));
    const ai = { run: vi.fn().mockResolvedValue({ text: "اختبار التسجيل الصوتي" }) };
    const response = await handleSpeechTranscription(audioRequest("ar"), {
      DEEPGRAM_STT_API_KEY: "test-key", AI: ai,
    }, fetcher);
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({
      text: "اختبار التسجيل الصوتي",
      providersUsed: ["cloudflare-whisper-turbo"],
      providersFailed: 1,
    });
  });


  it("retries with the standard Cloudflare Whisper model when turbo is unavailable", async () => {
    const ai = { run: vi.fn()
      .mockRejectedValueOnce(new Error("turbo temporarily unavailable"))
      .mockResolvedValueOnce({ text: "تم تحويل التسجيل" }) };
    const response = await handleSpeechTranscription(audioRequest("ar"), { AI: ai });
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({
      text: "تم تحويل التسجيل",
      providersUsed: ["cloudflare-whisper"],
      agreement: 1,
    });
    expect(ai.run.mock.calls.map(([model]) => model)).toEqual([
      "@cf/openai/whisper-large-v3-turbo",
      "@cf/openai/whisper",
    ]);
  });

  it("rejects empty audio before calling a provider", async () => {
    const request = audioRequest("ar", 0);
    const fetcher = vi.fn();
    const response = await handleSpeechTranscription(request, { DEEPGRAM_STT_API_KEY: "test" }, fetcher);
    expect(response.status).toBe(400);
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("uses Deepgram with the selected Arabic language and returns its transcript", async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(Response.json({
      results: { channels: [{ alternatives: [{ transcript: "أهلاً بك في مصر", confidence: 0.97 }] }] },
    }));
    const response = await handleSpeechTranscription(audioRequest("ar"), {
      DEEPGRAM_STT_API_KEY: "voice-only-test-key",
    }, fetcher);
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({
      text: "أهلاً بك في مصر",
      providersUsed: ["deepgram"],
      agreement: 1,
    });
    expect(String(fetcher.mock.calls[0]?.[0])).toContain("language=ar");
    expect(fetcher.mock.calls[0]?.[1]?.headers).toMatchObject({ Authorization: "Token voice-only-test-key" });
  });

  it("does not expose provider keys in failed responses", async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(new Response("no", { status: 429 }));
    const response = await handleSpeechTranscription(audioRequest(), {
      DEEPGRAM_STT_API_KEY: "secret-do-not-return",
    }, fetcher);
    const body = await response.text();
    expect(response.status).toBe(502);
    expect(body).not.toContain("secret-do-not-return");
    expect(body).toContain("speech_transcription_failed");
  });

  it("rejects requests with the wrong HTTP method", async () => {
    const response = await handleSpeechTranscription(new Request("https://athara.test/api/voice/transcribe"), {});
    expect(response.status).toBe(405);
  });
});
