export interface SmsProvider {
  /** Sends a 6-digit code and returns the reference that `check` needs. May contain the number. */
  send(phoneNumber: string): Promise<string>;
  check(reference: string, code: string): Promise<boolean>;
}

/** `reason` is a short code that is safe to log. */
export class SmsError extends Error {
  constructor(
    readonly reason: string,
    readonly options: { retryAfter?: number; invalidNumber?: boolean; alert?: boolean } = {},
  ) {
    super(reason);
  }
}
