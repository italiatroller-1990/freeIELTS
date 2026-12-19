export class AIProviderError extends Error {
  readonly cause: unknown;

  constructor(message: string, cause?: unknown) {
    super(message);
    this.name = "AIProviderError";
    this.cause = cause;
  }
}
