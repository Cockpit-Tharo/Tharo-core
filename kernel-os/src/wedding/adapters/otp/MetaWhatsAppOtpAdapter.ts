import axios from 'axios';
import { IWeddingOtpAdapter, OtpDispatchInput } from '../interfaces';
import { MetaWhatsAppWeddingAdapter } from '../messaging/MetaWhatsAppWeddingAdapter';

/**
 * Production-ready OTP Adapter for Wedding OS.
 * - Phone OTPs: sends via Meta WhatsApp Cloud API (template with free-form fallback)
 *   using lazy env lookup (`WEDDING_PLATFORM_WA_PHONE_NUMBER_ID` / `WHATSAPP_PHONE_NUMBER_ID`
 *   and `WEDDING_PLATFORM_WA_ACCESS_TOKEN` / `WHATSAPP_ACCESS_TOKEN`).
 * - Email OTPs: sends via Resend API when `RESEND_API_KEY` is configured.
 * - Non-production (`NODE_ENV !== 'production'` or `WEDDING_FORCE_MOCK_MESSAGING === 'true'`):
 *   falls back cleanly to dev console logging with `devPreviewCode` for local dev & tests.
 * - Production (`NODE_ENV === 'production'`): fails closed with an explicit error instead
 *   of silently dropping OTP codes when delivery credentials are missing or rejected.
 */
export class MetaWhatsAppOtpAdapter implements IWeddingOtpAdapter {
  readonly adapterName = 'meta_whatsapp_otp';
  private readonly waAdapter = new MetaWhatsAppWeddingAdapter();

  async sendOtp(input: OtpDispatchInput) {
    const isProd = process.env.NODE_ENV === 'production';
    const forceMock = process.env.WEDDING_FORCE_MOCK_MESSAGING === 'true';

    if (input.identifierType === 'phone') {
      const phoneNumberId = (
        process.env.WEDDING_PLATFORM_WA_PHONE_NUMBER_ID ||
        process.env.WHATSAPP_PHONE_NUMBER_ID ||
        ''
      ).trim();
      const accessToken = (
        process.env.WEDDING_PLATFORM_WA_ACCESS_TOKEN ||
        process.env.WHATSAPP_ACCESS_TOKEN ||
        ''
      ).trim();
      const otpTemplateName = (
        process.env.WEDDING_OTP_TEMPLATE_NAME || 'tharo_wedding_otp_v1'
      ).trim();

      if (!forceMock && phoneNumberId && accessToken) {
        const tplRes = await this.waAdapter.sendTemplate({
          phoneNumberId,
          accessToken,
          toPhoneE164: input.identifier,
          templateName: otpTemplateName,
          languageCode: 'en',
          bodyParams: [input.code],
          buttonUrlSuffix: input.code,
        });

        if (tplRes.success) {
          return {
            delivered: true,
            channel: 'whatsapp_meta_template',
            ...(isProd ? {} : { devPreviewCode: input.code }),
          };
        }

        const freeRes = await this.waAdapter.sendFreeForm({
          phoneNumberId,
          accessToken,
          toPhoneE164: input.identifier,
          text: `${input.weddingTitle ? `${input.weddingTitle}: ` : ''}Your verification code is ${input.code}. Valid for 10 minutes. Do not share this code.`,
        });

        if (freeRes.success) {
          return {
            delivered: true,
            channel: 'whatsapp_meta_text',
            ...(isProd ? {} : { devPreviewCode: input.code }),
          };
        }

        if (isProd) {
          const err: any = new Error(
            `WhatsApp OTP delivery failed: ${freeRes.error || tplRes.error || 'Unknown Meta error'}`
          );
          err.status = 502;
          err.code = 'OTP_DELIVERY_FAILED';
          throw err;
        }
      } else if (isProd) {
        const err: any = new Error(
          'Wedding WhatsApp OTP credentials are not configured in production.'
        );
        err.status = 503;
        err.code = 'OTP_PROVIDER_UNCONFIGURED';
        throw err;
      }

      console.log(
        `[Wedding OTP :: ${input.purpose}] To phone (${input.identifier}): ${input.code}`
      );
      return {
        delivered: true,
        channel: 'phone_dev_console',
        devPreviewCode: input.code,
      };
    }

    // Email OTP delivery via Resend when configured
    const resendKey = (process.env.RESEND_API_KEY || '').trim();
    const fromEmail = (
      process.env.WEDDING_OTP_FROM_EMAIL ||
      process.env.RESEND_FROM_EMAIL ||
      'Tharo Weddings <no-reply@tharo.tech>'
    ).trim();

    if (!forceMock && resendKey) {
      try {
        await axios.post(
          'https://api.resend.com/emails',
          {
            from: fromEmail,
            to: [input.identifier],
            subject: input.weddingTitle
              ? `${input.weddingTitle} — Your Verification Code (${input.code})`
              : `Your Tharo Wedding Verification Code (${input.code})`,
            text: `Your one-time verification code is ${input.code}. It expires in 10 minutes.`,
          },
          {
            headers: {
              Authorization: `Bearer ${resendKey}`,
              'Content-Type': 'application/json',
            },
            timeout: 10000,
          }
        );
        return {
          delivered: true,
          channel: 'email_resend',
          ...(isProd ? {} : { devPreviewCode: input.code }),
        };
      } catch (mailErr: any) {
        if (isProd) {
          const err: any = new Error(
            `Email OTP delivery failed: ${mailErr?.response?.data?.message || mailErr.message}`
          );
          err.status = 502;
          err.code = 'OTP_DELIVERY_FAILED';
          throw err;
        }
      }
    } else if (isProd) {
      const err: any = new Error('Email OTP provider (RESEND_API_KEY) is not configured in production.');
      err.status = 503;
      err.code = 'OTP_PROVIDER_UNCONFIGURED';
      throw err;
    }

    console.log(
      `[Wedding OTP :: ${input.purpose}] To email (${input.identifier}): ${input.code}`
    );
    return {
      delivered: true,
      channel: 'email_dev_console',
      devPreviewCode: input.code,
    };
  }
}
