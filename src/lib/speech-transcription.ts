const TRANSFORMERS_CDN_URL =
  "https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2";
const SPEECH_MODEL_ID = "onnx-community/whisper-base";
const TARGET_SAMPLE_RATE = 16_000;

type ModelProgress = {
  progress?: number;
  status?: string;
};

type TranscriptionOutput = {
  text?: string;
};

type Transcriber = (
  audio: Float32Array,
  options: {
    sampling_rate: number;
    chunk_length_s: number;
    stride_length_s: number;
    task: "transcribe";
  },
) => Promise<TranscriptionOutput>;

type TransformersModule = {
  pipeline: (
    task: "automatic-speech-recognition",
    model: string,
    options: Record<string, unknown>,
  ) => Promise<Transcriber>;
};

let transcriberPromise: Promise<Transcriber> | null = null;
let transcriberUsesWebGPU = false;

async function loadTranscriber(
  onProgress: (progress: number) => void,
  allowWebGPU = true,
): Promise<Transcriber> {
  const transformers = (await import(
    /* @vite-ignore */ TRANSFORMERS_CDN_URL
  )) as TransformersModule;

  const progress_callback = (info: ModelProgress) => {
    if (typeof info.progress === "number") {
      onProgress(Math.max(0, Math.min(100, Math.round(info.progress))));
    }
  };

  const options = { dtype: "q8", progress_callback };
  if (allowWebGPU && typeof navigator !== "undefined" && "gpu" in navigator) {
    try {
      const transcriber = await transformers.pipeline(
        "automatic-speech-recognition",
        SPEECH_MODEL_ID,
        { ...options, device: "webgpu" },
      );
      transcriberUsesWebGPU = true;
      return transcriber;
    } catch {
      // WebGPU is not available on every device. Retry with the broadly
      // supported WebAssembly/CPU backend instead.
    }
  }

  transcriberUsesWebGPU = false;
  return transformers.pipeline("automatic-speech-recognition", SPEECH_MODEL_ID, options);
}

function getTranscriber(onProgress: (progress: number) => void): Promise<Transcriber> {
  if (!transcriberPromise) {
    transcriberPromise = loadTranscriber(onProgress).catch((error: unknown) => {
      transcriberPromise = null;
      throw error;
    });
  }
  return transcriberPromise;
}

/**
 * Convert an AudioBuffer to mono 16 kHz PCM for Whisper.
 * The work is limited to one recording segment at a time to keep memory use
 * predictable during long recordings.
 */
export function resampleAudioBuffer(
  buffer: Pick<AudioBuffer, "length" | "numberOfChannels" | "sampleRate" | "getChannelData">,
  targetSampleRate = TARGET_SAMPLE_RATE,
): Float32Array {
  if (
    !Number.isFinite(buffer.sampleRate) ||
    buffer.sampleRate <= 0 ||
    !Number.isFinite(targetSampleRate) ||
    targetSampleRate <= 0 ||
    buffer.length <= 0 ||
    buffer.numberOfChannels <= 0
  ) {
    throw new Error("Invalid audio buffer");
  }

  const channelData = Array.from({ length: buffer.numberOfChannels }, (_, index) =>
    buffer.getChannelData(index),
  );
  const outputLength = Math.max(1, Math.floor((buffer.length * targetSampleRate) / buffer.sampleRate));
  const output = new Float32Array(outputLength);
  const ratio = buffer.sampleRate / targetSampleRate;

  for (let index = 0; index < outputLength; index += 1) {
    const sourcePosition = index * ratio;
    const leftIndex = Math.min(Math.floor(sourcePosition), buffer.length - 1);
    const rightIndex = Math.min(leftIndex + 1, buffer.length - 1);
    const blend = sourcePosition - leftIndex;
    let mixedSample = 0;

    for (const channel of channelData) {
      const left = channel[leftIndex] ?? 0;
      const right = channel[rightIndex] ?? left;
      mixedSample += left + (right - left) * blend;
    }

    output[index] = mixedSample / channelData.length;
  }

  return output;
}

export function normalizeTranscriptionText(value: unknown): string {
  return typeof value === "string" ? value.trim().replace(/\s+/gu, " ") : "";
}

export async function transcribeAudioBlob(
  blob: Blob,
  onModelProgress: (progress: number) => void = () => {},
): Promise<string> {
  if (!blob.size) return "";

  const AudioContextConstructor =
    window.AudioContext ||
    (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioContextConstructor) {
    throw new Error("This browser cannot decode recorded audio.");
  }

  const audioContext = new AudioContextConstructor();
  try {
    const decoded = await audioContext.decodeAudioData(await blob.arrayBuffer());
    const audio = resampleAudioBuffer(decoded);
    const transcriber = await getTranscriber(onModelProgress);
    const options = {
      sampling_rate: TARGET_SAMPLE_RATE,
      chunk_length_s: 30,
      stride_length_s: 5,
      task: "transcribe" as const,
    };
    let result: TranscriptionOutput;
    try {
      result = await transcriber(audio, options);
    } catch (webGpuError) {
      // Some browsers can create a WebGPU pipeline but fail during inference.
      // Retry once on the more compatible WASM/CPU backend before giving up.
      if (!transcriberUsesWebGPU) throw webGpuError;
      transcriberPromise = null;
      transcriberUsesWebGPU = false;
      const cpuTranscriber = await loadTranscriber(onModelProgress, false);
      transcriberPromise = Promise.resolve(cpuTranscriber);
      result = await cpuTranscriber(audio, options);
    }

    return normalizeTranscriptionText(result.text);
  } finally {
    if (audioContext.state !== "closed") {
      await audioContext.close().catch(() => undefined);
    }
  }
}
