import { DAY, HOUR } from "../clock";
import type { SmsConfig } from "../config";
import { ApiError, rateLimited } from "../http/errors";
import { keyedHash } from "../keys";
import type { Metrics } from "../metrics";
import { SmsError, type SmsProvider } from "../sms/provider";
import type { IpHasher } from "../store/ipHasher";
import type { RateLimits } from "../store/rateLimits";

/**
 * Digits after the calling code where the length is fixed. Without this, +420 0601... could reach
 * the same phone as +420 601... and get its own limits and its own attestation.
 */
const FIXED_LENGTH: Record<string, RegExp> = { "+420": /^[1-9]\d{8}$/, "+421": /^[1-9]\d{8}$/ };

export class PhoneCodes {
  constructor(
    private readonly config: SmsConfig,
    private readonly provider: SmsProvider,
    private readonly rateLimits: RateLimits,
    private readonly ipHasher: IpHasher,
    private readonly counterKey: Uint8Array,
    private readonly metrics: Metrics,
  ) {}

  /** Returns the provider's reference for the code. */
  async send(phoneNumber: string, ip: string): Promise<string> {
    this.checkCountry(phoneNumber);
    this.count(phoneNumber, ip);
    return this.translateErrors(() => this.provider.send(phoneNumber));
  }

  async check(reference: string, code: string): Promise<boolean> {
    return this.translateErrors(() => this.provider.check(reference, code));
  }

  private checkCountry(phoneNumber: string): void {
    const country = this.config.countries.find((code) => phoneNumber.startsWith(code));
    if (!country)
      throw new ApiError(
        400,
        "country_not_supported",
        `Only ${this.config.countries.join(", ")} numbers are supported`,
      );
    const national = phoneNumber.slice(country.length);
    if (FIXED_LENGTH[country]?.test(national) === false)
      throw new ApiError(400, "invalid_identifier", "Not a valid number in its country");
  }

  /** Runs before the provider is called, so failed and parallel sends count as well. */
  private count(phoneNumber: string, ip: string): void {
    const number = keyedHash(this.counterKey, phoneNumber);
    const network = this.ipHasher.hash(ip);
    const { perNumberHour, perNumberDay, perIpHour, perIpDay, perDay } = this.config;
    const globalKey = "sms:all";
    const exceeded = this.rateLimits.take([
      { key: `sms:number:hour:${number}`, max: perNumberHour, window: HOUR },
      { key: `sms:number:day:${number}`, max: perNumberDay, window: DAY },
      { key: `sms:ip:hour:${network}`, max: perIpHour, window: HOUR },
      { key: `sms:ip:day:${network}`, max: perIpDay, window: DAY },
      { key: globalKey, max: perDay, window: DAY },
    ]);
    if (!exceeded) return;
    if (exceeded.limit.key !== globalKey)
      throw rateLimited("Too many codes requested", exceeded.retryAfter);
    this.metrics.alert("sms_daily_limit");
    throw new ApiError(429, "sms_daily_limit", "This directory sent all its messages for today", {
      retryAfter: exceeded.retryAfter,
    });
  }

  private async translateErrors<T>(call: () => Promise<T>): Promise<T> {
    try {
      return await call();
    } catch (error) {
      if (!(error instanceof SmsError)) throw error;
      const { alert, invalidNumber, retryAfter } = error.options;
      this.metrics.count(`sms ${error.reason}`);
      if (alert) this.metrics.alert(error.reason);
      if (invalidNumber)
        throw new ApiError(400, "invalid_identifier", "The SMS provider rejected this number");
      throw new ApiError(503, "sms_unavailable", "The code could not be sent or checked", {
        retryAfter,
      });
    }
  }
}
