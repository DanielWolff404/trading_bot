// Only the local market socket transports the provider detail. Keep the public
// Error.message generic so unrelated UI routes cannot echo a broker payload.
export class HistoryError extends Error {
  constructor(readonly code: number, readonly requestId: number, readonly detail: string) {
    super(`IBKR could not complete the request (code ${code}).`);
  }
}
