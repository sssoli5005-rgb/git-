export const SCANNER_CONFIG = {
  HIGH_CONFIDENCE: 0.8,
  MEDIUM_CONFIDENCE: 0.65,
  LOW_CONFIDENCE: 0.5,
  MAX_IMAGE_SIZE: 1024,
  IMAGE_QUALITY: 0.85,
  AI_TIMEOUT: 20_000,
  RETRY_AFTER: 1_000,
  MAX_RETRIES: 2,
} as const;

export type ScannerConfidence = "high" | "medium" | "low";

export type ScannerResult<T = unknown> = {
  success: boolean;
  provider: string;
  confidence: ScannerConfidence;
  data: T;
  error?: string;
};
