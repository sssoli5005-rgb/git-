export interface AIProvider {
  name: string;
  analyzeImage(base64Image: string, mimeType: string, prompt: string): Promise<string>;
}

export class AIProviderError extends Error {
  readonly provider: string;
  readonly statusCode: number | undefined;

  constructor(provider: string, statusCode?: number, message?: string) {
    super(message || `${provider} request failed.`);
    this.name = "AIProviderError";
    this.provider = provider;
    this.statusCode = statusCode;
  }
}
