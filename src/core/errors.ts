export type ImproveErrorKind = 'empty-input' | 'cli-missing' | 'cli-failed' | 'timeout' | 'bad-response';

const NOT_RETRYABLE: ReadonlySet<ImproveErrorKind> = new Set(['empty-input', 'cli-missing']);

export class ImproveError extends Error {
  readonly kind: ImproveErrorKind;

  constructor(kind: ImproveErrorKind, message: string) {
    super(message);
    this.name = 'ImproveError';
    this.kind = kind;
  }

  get retryable(): boolean {
    return !NOT_RETRYABLE.has(this.kind);
  }
}
