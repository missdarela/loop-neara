import {
  BadGatewayException,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Resend } from 'resend';

export interface VerificationEmailInput {
  to: string;
  storeName: string;
  /** Absolute URL the vendor clicks to confirm — embeds the raw token. */
  verifyUrl: string;
  expiresInMinutes: number;
}

export interface AccountVerificationEmailInput {
  to: string;
  firstName?: string | null;
  /** Absolute URL the user clicks to verify — embeds the raw token. */
  verifyUrl: string;
  expiresInMinutes: number;
}

/**
 * Transactional email via Resend. This is the single outbound-mail
 * boundary — password reset, account verification and notifications
 * should all go through MailService so provider/config changes stay
 * in one place.
 *
 * Behaviour:
 *  - RESEND_API_KEY set   → real delivery; send errors throw
 *    BadGatewayException so callers can roll back and let the user retry.
 *  - No key + development → logs the message (incl. link) and resolves,
 *    so dev flows keep working without a provider.
 *  - No key + production  → ServiceUnavailableException; callers must
 *    surface a meaningful error and never pretend delivery happened.
 */
@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private readonly resend: Resend | null;
  private readonly from: string;
  private readonly isDev: boolean;

  constructor(private readonly config: ConfigService) {
    const apiKey = this.config.get<string>('resendApiKey', '');
    this.isDev = this.config.get<string>('nodeEnv', 'development') !== 'production';
    this.resend = apiKey ? new Resend(apiKey) : null;
    const fromName = this.config.get<string>('mailFromName', 'FYND');
    const fromAddress = this.config.get<string>('mailFrom', 'onboarding@resend.dev');
    this.from = `${fromName} <${fromAddress}>`;
  }

  /** True when a Resend API key is configured — callers use this to
   *  decide between real delivery and the dev fallback. */
  get emailConfigured(): boolean {
    return this.resend !== null;
  }

  /**
   * Send the store contact-verification email. Throws on delivery
   * failure — the caller is responsible for cleaning up the pending
   * verification record so no unusable token is left behind.
   */
  async sendVerificationEmail(input: VerificationEmailInput): Promise<void> {
    const subject = `Verify your ${input.storeName} contact email · FYND`;
    const html = verificationEmailHtml(input);

    if (!this.resend) {
      if (this.isDev) {
        // Dev fallback: the raw token is already returned by the API in
        // development, so logging the link here is safe and useful.
        this.logger.log(
          `[DEV] Verification email to ${input.to} (not sent — RESEND_API_KEY missing): ${input.verifyUrl}`,
        );
        return;
      }
      throw new ServiceUnavailableException(
        'Email delivery is not configured',
      );
    }

    const { error } = await this.resend.emails.send({
      from: this.from,
      to: input.to,
      subject,
      html,
    });

    if (error) {
      // Resend returns errors in-band rather than throwing.
      this.logger.error(
        `Resend verification email failed for ${input.to}: ${error.message}`,
      );
      throw new BadGatewayException(
        'Could not send the verification email. Please try again.',
      );
    }
  }

  /**
   * Send the account email-verification link issued at registration.
   * Same delivery contract as sendVerificationEmail: throws on failure
   * so the caller can drop the pending token and let the user retry.
   */
  async sendAccountVerificationEmail(
    input: AccountVerificationEmailInput,
  ): Promise<void> {
    const subject = 'Verify your FYND email address';
    const html = accountVerificationEmailHtml(input);

    if (!this.resend) {
      if (this.isDev) {
        this.logger.log(
          `[DEV] Account verification email to ${input.to} (not sent — RESEND_API_KEY missing): ${input.verifyUrl}`,
        );
        return;
      }
      throw new ServiceUnavailableException(
        'Email delivery is not configured',
      );
    }

    const { error } = await this.resend.emails.send({
      from: this.from,
      to: input.to,
      subject,
      html,
    });

    if (error) {
      this.logger.error(
        `Resend account verification email failed for ${input.to}: ${error.message}`,
      );
      throw new BadGatewayException(
        'Could not send the verification email. Please try again.',
      );
    }
  }
}

function accountVerificationEmailHtml(
  input: AccountVerificationEmailInput,
): string {
  const expires = `${input.expiresInMinutes / 60} hours`;
  const greeting = input.firstName
    ? `Hi ${escapeHtml(input.firstName)},`
    : 'Hi,';
  return `<!doctype html>
<html>
  <body style="margin:0;padding:0;background:#f6f6f4;font-family:Arial,Helvetica,sans-serif;">
    <div style="max-width:520px;margin:0 auto;padding:32px 20px;">
      <div style="background:#ffffff;border:1px solid #e5e5e0;border-radius:16px;padding:32px;">
        <p style="margin:0 0 4px;font-size:13px;font-weight:bold;letter-spacing:0.08em;text-transform:uppercase;color:#6b7280;">FYND</p>
        <h1 style="margin:0 0 16px;font-size:22px;color:#111827;">Verify your email</h1>
        <p style="margin:0 0 20px;font-size:15px;line-height:1.6;color:#374151;">
          ${greeting} welcome to FYND. Confirm this email address within ${expires} by clicking the button below.
        </p>
        <p style="margin:0 0 24px;">
          <a href="${input.verifyUrl}" style="display:inline-block;background:#111827;color:#ffffff;text-decoration:none;font-size:15px;font-weight:bold;padding:12px 24px;border-radius:999px;">Verify email</a>
        </p>
        <p style="margin:0 0 8px;font-size:13px;line-height:1.6;color:#6b7280;">
          If the button doesn't work, paste this link into your browser:
        </p>
        <p style="margin:0 0 20px;font-size:12px;line-height:1.6;word-break:break-all;color:#6b7280;">${input.verifyUrl}</p>
        <p style="margin:0;font-size:13px;line-height:1.6;color:#6b7280;">
          If you didn't create a FYND account, you can safely ignore this email. The link expires and can't be used by anyone else.
        </p>
      </div>
      <p style="margin:16px 0 0;font-size:12px;color:#9ca3af;text-align:center;">FYND · video-first local marketplace</p>
    </div>
  </body>
</html>`;
}

function verificationEmailHtml(input: VerificationEmailInput): string {
  const expires = `${input.expiresInMinutes} minutes`;
  return `<!doctype html>
<html>
  <body style="margin:0;padding:0;background:#f6f6f4;font-family:Arial,Helvetica,sans-serif;">
    <div style="max-width:520px;margin:0 auto;padding:32px 20px;">
      <div style="background:#ffffff;border:1px solid #e5e5e0;border-radius:16px;padding:32px;">
        <p style="margin:0 0 4px;font-size:13px;font-weight:bold;letter-spacing:0.08em;text-transform:uppercase;color:#6b7280;">FYND</p>
        <h1 style="margin:0 0 16px;font-size:22px;color:#111827;">Verify your contact email</h1>
        <p style="margin:0 0 20px;font-size:15px;line-height:1.6;color:#374151;">
          You asked to verify the contact email for <strong>${escapeHtml(input.storeName)}</strong> on FYND.
          Confirm it within ${expires} by clicking the button below.
        </p>
        <p style="margin:0 0 24px;">
          <a href="${input.verifyUrl}" style="display:inline-block;background:#111827;color:#ffffff;text-decoration:none;font-size:15px;font-weight:bold;padding:12px 24px;border-radius:999px;">Verify email</a>
        </p>
        <p style="margin:0 0 8px;font-size:13px;line-height:1.6;color:#6b7280;">
          If the button doesn't work, paste this link into your browser:
        </p>
        <p style="margin:0 0 20px;font-size:12px;line-height:1.6;word-break:break-all;color:#6b7280;">${input.verifyUrl}</p>
        <p style="margin:0;font-size:13px;line-height:1.6;color:#6b7280;">
          If you didn't request this, you can safely ignore this email. The link expires and can't be used by anyone else.
        </p>
      </div>
      <p style="margin:16px 0 0;font-size:12px;color:#9ca3af;text-align:center;">FYND · video-first local marketplace</p>
    </div>
  </body>
</html>`;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
