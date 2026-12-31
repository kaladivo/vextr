import {
  ApiError,
  DAY,
  HOUR,
  keyedHash,
  rateLimited,
  type IpHasher,
  type Metrics,
  type RateLimits,
} from "@vextr/server-kit";
import { countries, readMobile } from "@vextr/phone-numbers";
import type { SmsConfig } from "./config";
import { SmsError, type SmsProvider } from "./sms/provider";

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
    this.count(phoneNumber, this.checkCountry(phoneNumber), ip);
    return this.translateErrors(() => this.provider.send(phoneNumber));
  }

  async check(reference: string, code: string): Promise<boolean> {
    return this.translateErrors(() => this.provider.check(reference, code));
  }

  /** Returns the calling code. */
  private checkCountry(phoneNumber: string): string {
    const allowed = this.config.countries;
    const callingCode = countries.find((country) => phoneNumber.startsWith(country.callingCode))?.callingCode;
    if (!callingCode || (allowed.length > 0 && !allowed.includes(callingCode)))
      throw new ApiError(400, "country_not_supported", "Numbers of this country are not supported");
    // Another spelling could reach the same phone and get its own limits and its own attestation.
    if (readMobile(phoneNumber) !== phoneNumber)
      throw new ApiError(400, "invalid_identifier", "Not a mobile number in its only spelling");
    return callingCode;
  }

  /** Runs before the provider is called, so failed and parallel sends count as well. */
  private count(phoneNumber: string, callingCode: string, ip: string): void {
    const number = keyedHash(this.counterKey, phoneNumber);
    const network = this.ipHasher.hash(ip);
    const { perNumberHour, perNumberDay, perIpHour, perIpDay, perCountryDay, perDay } =
      this.config;
    const numberKeys = [`sms:number:hour:${number}`, `sms:number:day:${number}`] as const;
    const countryKey = `sms:country:${callingCode}`;
    const globalKey = "sms:all";
    const exceeded = this.rateLimits.take([
      { key: numberKeys[0], max: perNumberHour, window: HOUR },
      { key: numberKeys[1], max: perNumberDay, window: DAY },
      { key: `sms:ip:hour:${network}`, max: perIpHour, window: HOUR },
      { key: `sms:ip:day:${network}`, max: perIpDay, window: DAY },
      { key: globalKey, max: perDay, window: DAY },
      { key: countryKey, max: perCountryDay, window: DAY },
    ]);
    if (!exceeded) return;
    const { limit, retryAfter } = exceeded;
    // Its own code, because somebody else may have asked for the codes of this number.
    if (numberKeys.some((key) => key === limit.key))
      throw new ApiError(429, "too_many_codes", "Too many codes went to this number", { retryAfter });
    const isCountry = limit.key === countryKey;
    if (!isCountry && limit.key !== globalKey) throw rateLimited("Too many codes requested", retryAfter);
    this.metrics.alert(isCountry ? `sms_country_limit ${callingCode}` : "sms_daily_limit");
    throw new ApiError(429, "sms_daily_limit", "This verifier sent all its messages for today", {
      retryAfter,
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
