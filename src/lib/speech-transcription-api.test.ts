import { describe, expect, it, vi } from "vitest";
import { handleSpeechTranscription } from "./speech-transcription-api";

function multipartRequest(parts: Array<{ name: string; value: string; filename?: string; contentType?: string }>) {
  const boundary = "----athara-voice-test-boundary";
  const body = parts.map((part) => {
    const disposition = `Content-Disposition: form-data; name="${part.name}"${part.filename ? `; filename="${part.filename}"` : ""}`;
    return `--${boundary}\r\n${disposition}\r\n${part.filename ? `Content-Type: ${part.contentType ?? "application/octet-stream"}\r\n` : ""}\r\n${part.value}\r\n`;
  }).join("") + `--${boundary}--\r\n`;
  return new Request("https://athara.test/api/voice/transcribe", {
    method: "POST",
    headers: { "content-type": `multipart/form-data; boundary=${boundary}` },
    body,
  });
}

function audioRequest(language = "ar") {
  return multipartRequest([
    { name: "audio", value: "fake audio", filename: "recording.webm", contentType: "audio/webm" },
    { name: "language", value: language },
  ]);
}

describe("isolated speech transcription providers", () => {
  it("returns a clear configuration response when no voice provider keys exist", async () => {
    const response = await handleSpeechTranscription(audioRequest(), {});
    expect(response.status).toBe(503);
    await expect(response.json()).resolves.toMatchObject({ code: "speech_providers_not_configured" });
  });

  it("rejects empty audio before calling a provider", async () => {
    const request = multipartRequest([
      { name: "audio", value: "", filename: "empty.webm", contentType: "audio/webm" },
    ]);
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
