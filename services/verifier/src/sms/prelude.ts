import { MINUTE } from "@vextr/server-kit";
import { SmsError, type SmsProvider } from "./provider";

const TIMEOUT_MS = 10_000;
const SENT = ["success", "retry"];

/** https://docs.prelude.so. A check is keyed by phone number, so the number is the reference. */
export class PreludeProvider implements SmsProvider {
  private pausedUntilMs = 0;

  constructor(
    private readonly token: string,
    private readonly baseUrl: string,
  ) {}

  async send(phoneNumber: string): Promise<string> {
    const status = await this.post("/v2/verification", {
      target: { type: "phone_number", value: phoneNumber },
      options: { preferred_channel: "sms", code_size: 6 },
    });
    // Prelude answers 200 for messages it refused to send, too.
    if (!SENT.includes(status)) throw new SmsError(`prelude_${safeCode(status)}`);
    return phoneNumber;
  }

  async check(reference: string, code: string): Promise<boolean> {
    const status = await this.post("/v2/verification/check", {
      target: { type: "phone_number", value: reference },
      code,
    });
    return status === "success";
  }

  private async post(path: string, body: object): Promise<string> {
    const pauseLeft = Math.ceil((this.pausedUntilMs - Date.now()) / 1000);
    if (pauseLeft > 0) throw new SmsError("prelude_paused", { retryAfter: pauseLeft });

    let response: Response;
    let answer: { status?: unknown; code?: unknown } | null;
    try {
      response = await fetch(this.baseUrl + path, {
        method: "POST",
        headers: { Authorization: `Bearer ${this.token}`, "Content-Type": "application/json" },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      answer = (await response.json().catch(() => null)) as typeof answer;
    } catch {
      throw new SmsError("prelude_unreachable");
    }
    if (response.ok) return String(answer?.status);
    throw this.failure(response, safeCode(answer?.code));
  }

  private failure(response: Response, code: string): SmsError {
    const reason = `prelude_${response.status}_${code}`;
    if (response.status === 429) {
      const retryAfter = Number(response.headers.get("retry-after")) || MINUTE;
      this.pausedUntilMs = Date.now() + retryAfter * 1000;
      return new SmsError(reason, { retryAfter });
    }
    return new SmsError(reason, {
      invalidNumber: code === "invalid_phone_number",
      alert: [401, 402, 403].includes(response.status) || code === "channels_not_allowed",
    });
  }
}

/** Provider text reaches our logs only if it looks like a code, never if it could hold a number. */
const safeCode = (value: unknown): string =>
  typeof value === "string" && /^[a-z_]{1,40}$/.test(value) ? value : "unknown";
