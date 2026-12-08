import { IWeddingOtpAdapter, OtpDispatchInput } from '../interfaces';

/**
 * Pluggable DevConsoleOtpAdapter: logs OTP deterministically in non-production environments
 * so email/WhatsApp/SMS providers can be swapped in later without touching auth logic.
 */
export class DevConsoleOtpAdapter implements IWeddingOtpAdapter {
  readonly adapterName = 'dev_console_otp';

  async sendOtp(input: OtpDispatchInput) {
    const isProd = process.env.NODE_ENV === 'production';
    if (!isProd) {
      console.log(
        `[Wedding OTP :: ${input.purpose}] To ${input.identifierType} (${input.identifier}): ${input.code}`
      );
    }
    return {
      delivered: true,
      channel: input.identifierType === 'email' ? 'email_dev_console' : 'phone_dev_console',
      ...(isProd ? {} : { devPreviewCode: input.code }),
    };
  }
}
