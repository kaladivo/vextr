import type { ErrorBody, ErrorCode } from "@vextr/service-client/wire";

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: ErrorCode,
    message: string,
    readonly options: { retryAfter?: number; allow?: string; remaining?: number; time?: number } = {},
  ) {
    super(message);
  }
}

export const invalidRequest = (message: string): ApiError =>
  new ApiError(400, "invalid_request", message);

export const rateLimited = (message: string, retryAfter: number): ApiError =>
  new ApiError(429, "rate_limited", message, { retryAfter });

export function errorResponse(error: ApiError): Response {
  const { retryAfter, allow, remaining, time } = error.options;
  const headers = new Headers({ "X-Reason": error.message });
  if (retryAfter !== undefined) headers.set("Retry-After", String(Math.max(1, retryAfter)));
  if (allow !== undefined) headers.set("Allow", allow);
  // Otherwise the rest of the body could go on arriving.
  if (error.status === 408) headers.set("Connection", "close");
  const body: ErrorBody = { error: error.code, message: error.message, remaining, time };
  return Response.json(body, { status: error.status, headers });
}
