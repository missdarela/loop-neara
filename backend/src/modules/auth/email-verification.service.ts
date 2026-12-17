import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as crypto from 'crypto';
import {
  BadGatewayException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { MailService } from '../../mail/mail.service';
import { PrismaService } from '../../prisma/prisma.service';

/** Verification links stay valid for 24 hours. */
const VERIFICATION_TOKEN_TTL_MS = 24 * 60 * 60 * 1000;

export interface IssuedVerification {
  expiresAt: Date;
  /**
   * Raw token — populated ONLY in development when no Resend key is
   * configured, so local/e2e flows remain testable. Never set in
   * production and never when real delivery is configured.
   */
  devToken: string | null;
}

/**
 * Account email verification. Tokens are 256-bit random values; only
 * their SHA-256 hash is stored, so a database read never yields a
 * usable link. Tokens are single-use (verifiedAt) and expire; issuing
 * a new token invalidates every pending one for that user.
 *
 * Delivery goes through MailService (Resend). When no RESEND_API_KEY
 * is configured: development logs the link and returns the raw token
 * for tests; production refuses rather than pretending delivery.
 */
@Injectable()
export class EmailVerificationService {
  private readonly logger = new Logger(EmailVerificationService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly mail: MailService,
    private readonly config: ConfigService,
  ) {}

  /**
   * Create a fresh token and email the verification link.
   * Throws BadGateway/ServiceUnavailable on delivery failure — the
   * pending token is rolled back so no unusable record lingers.
   */
  async issueForUser(userId: string): Promise<IssuedVerification> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, email: true, firstName: true, deletedAt: true },
    });
    if (!user || user.deletedAt) {
      throw new NotFoundException('User not found');
    }

    // Invalidate any outstanding tokens — only the newest link works.
    await this.prisma.emailVerificationToken.deleteMany({
      where: { userId, verifiedAt: null },
    });

    const token = crypto.randomBytes(32).toString('hex');
    const tokenHash = this.hashToken(token);
    const expiresAt = new Date(Date.now() + VERIFICATION_TOKEN_TTL_MS);

    await this.prisma.emailVerificationToken.create({
      data: { userId, tokenHash, expiresAt },
    });

    const isDev =
      this.config.get<string>('nodeEnv', 'development') !== 'production';
    const devToken = !this.mail.emailConfigured && isDev ? token : null;

    try {
      const frontendUrl = this.config.get<string>(
        'frontendUrl',
        'http://localhost:3000',
      );
      await this.mail.sendAccountVerificationEmail({
        to: user.email,
        firstName: user.firstName,
        verifyUrl: `${frontendUrl}/verify-email?token=${encodeURIComponent(token)}`,
        expiresInMinutes: VERIFICATION_TOKEN_TTL_MS / 60000,
      });
    } catch (error) {
      // Roll back the undelivered token — the user can safely retry.
      await this.prisma.emailVerificationToken.deleteMany({
        where: { userId, tokenHash, verifiedAt: null },
      });
      if (
        error instanceof BadGatewayException ||
        error instanceof ServiceUnavailableException
      ) {
        throw error;
      }
      this.logger.error(
        `Account verification email failed for user ${userId}: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
      throw new BadGatewayException(
        'Could not send the verification email. Please try again.',
      );
    }

    return { expiresAt, devToken };
  }

  /**
   * Redeem a verification link token. Single-use and expiry-checked;
   * on success the account's emailVerifiedAt is stamped (server-side)
   * and every other pending token for the user is invalidated.
   * Error messages are deliberately generic — the token itself is the
   * credential, so there is no account-enumeration surface here.
   */
  async confirm(token: string): Promise<{ verified: true }> {
    const record = await this.prisma.emailVerificationToken.findFirst({
      where: { tokenHash: this.hashToken(token.trim()), verifiedAt: null },
    });
    if (!record || record.expiresAt < new Date()) {
      throw new BadRequestException(
        'This verification link is invalid or has expired. Request a new one.',
      );
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.emailVerificationToken.update({
        where: { id: record.id },
        data: { verifiedAt: new Date() },
      });
      await tx.user.updateMany({
        where: { id: record.userId, emailVerifiedAt: null },
        data: { emailVerifiedAt: new Date() },
      });
      // Burn any other outstanding tokens — one verified session is enough.
      await tx.emailVerificationToken.deleteMany({
        where: { userId: record.userId, verifiedAt: null },
      });
    });

    return { verified: true };
  }

  /**
   * Resend for the authenticated user. Already-verified accounts get a
   * truthful 'already-verified' response (no enumeration risk — the
   * caller is authenticated as that user). Delivery failures surface
   * as BadGateway/ServiceUnavailable.
   */
  async resend(userId: string): Promise<{
    status: 'sent' | 'already-verified';
    devToken: string | null;
  }> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { emailVerifiedAt: true, deletedAt: true },
    });
    if (!user || user.deletedAt) {
      throw new NotFoundException('User not found');
    }
    if (user.emailVerifiedAt) {
      return { status: 'already-verified', devToken: null };
    }
    const issued = await this.issueForUser(userId);
    return { status: 'sent', devToken: issued.devToken };
  }

  private hashToken(token: string): string {
    return crypto.createHash('sha256').update(token).digest('hex');
  }
}
