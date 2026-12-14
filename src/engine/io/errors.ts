export type ImportErrorCode = 'limit' | 'structure' | 'parse';

export class ImportError extends Error {
  constructor(
    public readonly code: ImportErrorCode,
    message: string
  ) {
    super(message);
    this.name = 'ImportError';
  }
}
