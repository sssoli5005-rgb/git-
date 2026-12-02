export type SpeechTranscriptionEnv = {
  DEEPGRAM_STT_API_KEY?: unknown;
  ASSEMBLYAI_STT_API_KEY?: unknown;
  AZURE_SPEECH_KEY?: unknown;
  AZURE_SPEECH_ENDPOINT?: unknown;
  AI?: {
    run: (model: string, input: Record<string, unknown>) => Promise<unknown>;
  };
};

type ProviderResult = {
  provider: "deepgram" | "assemblyai" | "azure" | "cloudflare-whisper" | "cloudflare-whisper-turbo";
  text: string;
  confidence: number | null;
};

type ProviderFailure = {
  provider: string;
  reason: string;
};

const MAX_AUDIO_BYTES = 15 * 1024 * 1024;
const PROVIDER_TIMEOUT_MS = 45_000;

function configuredString(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function normalizeText(value: unknown): string {
  return typeof value === "string"
    ? value.normalize("NFKC").toLocaleLowerCase().replace(/[\u064B-\u065F\u0670\u0640]/gu, "")
        .replace(/[^\p{L}\p{N}\s]/gu, " ").replace(/\s+/gu, " ").trim()
    : "";
}

function extractAzureText(payload: unknown): string {
  if (!payload || typeof payload !== "object") return "";
  const value = payload as {
    combinedPhrases?: Array<{ text?: unknown }>;
    phrases?: Array<{ text?: unknown }>;
    text?: unknown;
  };
  const combined = value.combinedPhrases?.map((item) => item.text).filter((item) => typeof item === "string");
  if (combined?.length) return combined.join(" ");
  const phrases = value.phrases?.map((item) => item.text).filter((item) => typeof item === "string");
  if (phrases?.length) return phrases.join(" ");
  return typeof value.text === "string" ? value.text : "";
}

function extractAzureConfidence(payload: unknown): number | null {
  if (!payload || typeof payload !== "object") return null;
  const value = payload as { phrases?: Array<{ confidence?: unknown }> };
  const confidence = value.phrases?.find((phrase) => typeof phrase.confidence === "number")?.confidence;
  return typeof confidence === "number" ? confidence : null;
}

async function readJson(response: Response): Promise<unknown> {
  return response.json().catch(() => null);
}

function providerLocale(language: string): string {
  const locales: Record<string, string> = {
    ar: "ar", en: "en", fr: "fr", es: "es", it: "it", de: "de",
    ru: "ru", ja: "ja", zh: "zh",
  };
  return locales[language] ?? "";
}

async function transcribeDeepgram(audio: Blob, apiKey: string, language: string, fetcher: typeof fetch): Promise<ProviderResult> {
  const url = new URL("https://api.deepgram.com/v1/listen");
  url.searchParams.set("model", "nova-3");
  url.searchParams.set("language", providerLocale(language) || "multi");
  url.searchParams.set("smart_format", "true");
  const response = await fetcher(url, {
    method: "POST",
    headers: {
      Authorization: "Token " + apiKey,
      "Content-Type": audio.type || "application/octet-stream",
    },
    body: audio,
    signal: AbortSignal.timeout(PROVIDER_TIMEOUT_MS),
  });
  if (!response.ok) throw new Error("Deepgram HTTP " + response.status);
  const payload = await readJson(response) as {
    results?: { channels?: Array<{ alternatives?: Array<{ transcript?: unknown; confidence?: unknown }> }> };
  } | null;
  const alternative = payload?.results?.channels?.[0]?.alternatives?.[0];
  const text = normalizeText(alternative?.transcript);
  if (!text) throw new Error("Deepgram returned an empty transcript");
  return {
    provider: "deepgram",
    text: typeof alternative?.transcript === "string" ? alternative.transcript.trim() : text,
    confidence: typeof alternative?.confidence === "number" ? alternative.confidence : null,
  };
}

async function transcribeAssemblyAI(audio: Blob, apiKey: string, fetcher: typeof fetch): Promise<ProviderResult> {
  const upload = await fetcher("https://api.assemblyai.com/v2/upload", {
    method: "POST",
    headers: { authorization: apiKey, "content-type": "application/octet-stream" },
    body: audio,
    signal: AbortSignal.timeout(PROVIDER_TIMEOUT_MS),
  });
  if (!upload.ok) throw new Error("AssemblyAI upload HTTP " + upload.status);
  const uploadPayload = await readJson(upload) as { upload_url?: unknown } | null;
  if (typeof uploadPayload?.upload_url !== "string") throw new Error("AssemblyAI did not return an upload URL");

  const create = await fetcher("https://api.assemblyai.com/v2/transcript", {
    method: "POST",
    headers: { authorization: apiKey, "content-type": "application/json" },
    body: JSON.stringify({
      audio_url: uploadPayload.upload_url,
      speech_model: "universal-2",
      language_detection: true,
    }),
    signal: AbortSignal.timeout(PROVIDER_TIMEOUT_MS),
  });
  if (!create.ok) throw new Error("AssemblyAI transcript HTTP " + create.status);
  const created = await readJson(create) as { id?: unknown } | null;
  if (typeof created?.id !== "string") throw new Error("AssemblyAI did not return a transcript ID");

  const deadline = Date.now() + PROVIDER_TIMEOUT_MS;
  while (Date.now() < deadline) {
    const poll = await fetcher("https://api.assemblyai.com/v2/transcript/" + encodeURIComponent(created.id), {
      headers: { authorization: apiKey },
      signal: AbortSignal.timeout(Math.min(15_000, Math.max(1_000, deadline - Date.now()))),
    });
    if (!poll.ok) throw new Error("AssemblyAI polling HTTP " + poll.status);
    const payload = await readJson(poll) as {
      status?: unknown;
      text?: unknown;
      confidence?: unknown;
      error?: unknown;
    } | null;
    if (payload?.status === "completed") {
      const text = normalizeText(payload.text);
      if (!text) throw new Error("AssemblyAI returned an empty transcript");
      return {
        provider: "assemblyai",
        text: typeof payload.text === "string" ? payload.text.trim() : text,
        confidence: typeof payload.confidence === "number" ? payload.confidence : null,
      };
    }
    if (payload?.status === "error") {
      throw new Error(typeof payload.error === "string" ? payload.error : "AssemblyAI transcription failed");
    }
    await new Promise((resolve) => setTimeout(resolve, 1_000));
  }
  throw new Error("AssemblyAI transcription timed out");
}

async function transcribeAzure(
  audio: Blob,
  apiKey: string,
  endpoint: string,
  language: string,
  fetcher: typeof fetch,
): Promise<ProviderResult> {
  let base: URL;
  try {
    base = new URL(endpoint);
  } catch {
    throw new Error("Azure Speech endpoint is invalid");
  }
  if (base.protocol !== "https:" || base.username || base.password) {
    throw new Error("Azure Speech endpoint must be a valid HTTPS endpoint");
  }
  const url = new URL("/speechtotext/transcriptions:transcribe", base);
  url.searchParams.set("api-version", "2024-11-15");
  const form = new FormData();
  form.append("audio", audio, "recording");
  // Omitting locales enables Azure's language identification instead of forcing one language.
  form.append("definition", JSON.stringify({ locales: providerLocale(language) ? [language === "ar" ? "ar-EG" : language === "en" ? "en-US" : language === "fr" ? "fr-FR" : language === "es" ? "es-ES" : language === "it" ? "it-IT" : language === "de" ? "de-DE" : language === "ru" ? "ru-RU" : language === "ja" ? "ja-JP" : "zh-CN"] : [] }));
  const response = await fetcher(url, {
    method: "POST",
    headers: { "Ocp-Apim-Subscription-Key": apiKey },
    body: form,
    signal: AbortSignal.timeout(PROVIDER_TIMEOUT_MS),
  });
  if (!response.ok) throw new Error("Azure Speech HTTP " + response.status);
  const payload = await readJson(response);
  const text = normalizeText(extractAzureText(payload));
  if (!text) throw new Error("Azure Speech returned an empty transcript");
  return {
    provider: "azure",
    text: extractAzureText(payload).trim(),
    confidence: extractAzureConfidence(payload),
  };
}


async function transcribeWithCloudflareAI(
  audio: Blob,
  ai: NonNullable<SpeechTranscriptionEnv["AI"]>,
  language: string,
): Promise<ProviderResult> {
  const bytes = new Uint8Array(await audio.arrayBuffer());
  let binary = "";
  const chunkSize = 0x8000;
  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + chunkSize));
  }
  const encodedAudio = btoa(binary);
  const models = ["@cf/openai/whisper-large-v3-turbo", "@cf/openai/whisper"];
  let lastError: unknown;
  for (const model of models) {
    try {
      const payload = await ai.run(model, {
        audio: encodedAudio,
        task: "transcribe",
        ...(providerLocale(language) ? { language: providerLocale(language) } : {}),
      }) as { text?: unknown; result?: { text?: unknown }; transcription_info?: { text?: unknown } };
      const transcript = [payload?.text, payload?.result?.text, payload?.transcription_info?.text]
        .find((value): value is string => typeof value === "string" && Boolean(normalizeText(value)));
      if (!transcript) throw new Error("Cloudflare Whisper returned an empty transcript");
      return { provider: model.endsWith("whisper") ? "cloudflare-whisper" : "cloudflare-whisper-turbo", text: transcript.trim(), confidence: null };
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError instanceof Error ? lastError : new Error("Cloudflare Whisper transcription failed");
}

function similarity(left: string, right: string): number {
  const a = new Set(normalizeText(left).split(" ").filter(Boolean));
  const b = new Set(normalizeText(right).split(" ").filter(Boolean));
  if (!a.size || !b.size) return 0;
  let intersection = 0;
  for (const word of a) if (b.has(word)) intersection += 1;
  return (2 * intersection) / (a.size + b.size);
}

function chooseTranscript(results: ProviderResult[]): { text: string; agreement: number } {
  if (results.length === 1) return { text: results[0].text, agreement: 1 };
  const groups = results.map((candidate) => {
    const peers = results.filter((other) => other !== candidate &&
      similarity(candidate.text, other.text) >= 0.62);
    return { candidate, peers, score: peers.length + (candidate.confidence ?? 0) * 0.01 };
  }).sort((a, b) => b.score - a.score);
  const best = groups[0];
  const agreed = [best.candidate, ...best.peers];
  const selected = [...agreed].sort((a, b) =>
    (b.confidence ?? -1) - (a.confidence ?? -1)
  )[0];
  return {
    text: selected.text,
    agreement: agreed.length / results.length,
  };
}

export async function handleSpeechTranscription(
  request: Request,
  env: SpeechTranscriptionEnv,
  fetcher: typeof fetch = fetch,
): Promise<Response> {
  if (request.method !== "POST") {
    return Response.json({ code: "method_not_allowed" }, { status: 405 });
  }
  const contentLength = Number(request.headers.get("content-length") || 0);
  if (contentLength > MAX_AUDIO_BYTES + 64 * 1024) {
    return Response.json({ code: "audio_too_large" }, { status: 413 });
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return Response.json({ code: "invalid_audio" }, { status: 400 });
  }
  const audio = form.get("audio");
  if (!audio || typeof audio !== "object" || typeof (audio as Blob).arrayBuffer !== "function" || typeof (audio as Blob).size !== "number" || (audio as Blob).size === 0 || (audio as Blob).size > MAX_AUDIO_BYTES) {
    return Response.json({ code: "invalid_audio" }, { status: 400 });
  }
  if (audio.type && !audio.type.startsWith("audio/") && audio.type !== "application/octet-stream") {
    return Response.json({ code: "unsupported_audio_type" }, { status: 415 });
  }

  const deepgramKey = configuredString(env.DEEPGRAM_STT_API_KEY);
  const assemblyKey = configuredString(env.ASSEMBLYAI_STT_API_KEY);
  const azureKey = configuredString(env.AZURE_SPEECH_KEY);
  const azureEndpoint = configuredString(env.AZURE_SPEECH_ENDPOINT);
  const language = typeof form.get("language") === "string" ? String(form.get("language")) : "";
  const tasks: Array<Promise<ProviderResult>> = [];
  if (deepgramKey) tasks.push(transcribeDeepgram(audio, deepgramKey, language, fetcher));
  if (assemblyKey) tasks.push(transcribeAssemblyAI(audio, assemblyKey, fetcher));
  if (azureKey && azureEndpoint) tasks.push(transcribeAzure(audio, azureKey, azureEndpoint, language, fetcher));
  if (!tasks.length && !env.AI) {
    return Response.json({ code: "speech_providers_not_configured" }, { status: 503 });
  }

  const settled = await Promise.allSettled(tasks);
  const results: ProviderResult[] = [];
  const failures: ProviderFailure[] = [];
  for (const result of settled) {
    if (result.status === "fulfilled") results.push(result.value);
    else failures.push({ provider: "speech_provider", reason: "transcription_failed" });
  }
  if (!results.length && env.AI) {
    try {
      const fallback = await transcribeWithCloudflareAI(audio, env.AI, language);
      return Response.json({
        text: fallback.text,
        providersUsed: [fallback.provider],
        providersFailed: failures.length,
        agreement: 1,
      });
    } catch {
      // Keep the response generic; provider details and credentials stay server-side.
    }
  }
  if (!results.length) {
    return Response.json({
      code: "speech_transcription_failed",
      providersAttempted: tasks.length + (env.AI ? 1 : 0),
      providersFailed: failures.length + (env.AI ? 1 : 0),
    }, { status: 502 });
  }

  const selected = chooseTranscript(results);
  return Response.json({
    text: selected.text,
    providersUsed: results.map((result) => result.provider),
    providersFailed: failures.length,
    agreement: selected.agreement,
  });
}
