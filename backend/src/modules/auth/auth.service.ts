import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { OAuth2Client, TokenPayload } from 'google-auth-library';
import { Prisma, PrimaryIntent, User } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import {
  normalizeUsername,
  USERNAME_PATTERN,
} from '../../common/username';
import { PrismaService } from '../../prisma/prisma.service';
import { EmailVerificationService } from './email-verification.service';
import { JwtPayload } from './jwt.strategy';
import { GoogleAuthDto } from './dto/google-auth.dto';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';

const BCRYPT_SALT_ROUNDS = 12;

import { AGE_DECLARATION_VERSION } from '../../common/age-declaration';

/** Re-exported for existing importers/tests. */
export { AGE_DECLARATION_VERSION };

/** Scalar fields safe to expose via the API — passwordHash is never selected. */
const PUBLIC_USER_SELECT = {
  id: true,
  email: true,
  username: true,
  firstName: true,
  lastName: true,
  displayName: true,
  avatarUrl: true,
  primaryIntent: true,
  ageConfirmedAt: true,
  emailVerifiedAt: true,
  createdAt: true,
} satisfies Prisma.UserSelect;

export type PublicUser = Prisma.UserGetPayload<{
  select: typeof PUBLIC_USER_SELECT;
}>;

export interface AuthResponse {
  user: PublicUser;
  accessToken: string;
  /**
   * Raw verification token — populated ONLY in development when no
   * RESEND_API_KEY is configured, so local/e2e flows can complete
   * verification. Never present in production or with real delivery.
   */
  devVerificationToken?: string;
}

export type GoogleAuthResult =
  | (AuthResponse & { isNewUser: boolean })
  | { requiresIntent: true; email: string; displayName: string | null };

/** Claims trusted only after Google's signature/audience checks pass. */
interface VerifiedGoogleProfile {
  email: string;
  givenName: string | null;
  familyName: string | null;
  displayName: string | null;
  picture: string | null;
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);
  /** Lazily built once GOOGLE_CLIENT_ID is confirmed configured. */
  private googleClient: OAuth2Client | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly emailVerification: EmailVerificationService,
  ) {}

  async register(dto: RegisterDto): Promise<AuthResponse> {
    const email = dto.email.toLowerCase();
    const username = normalizeUsername(dto.username);

    const [existingEmail, existingUsername] = await Promise.all([
      this.prisma.user.findUnique({
        where: { email },
        select: { id: true },
      }),
      this.prisma.user.findUnique({
        where: { username },
        select: { id: true },
      }),
    ]);
    if (existingEmail) {
      throw new ConflictException('An account with this email already exists');
    }
    if (existingUsername) {
      throw new ConflictException('That username is already taken');
    }

    const passwordHash = await bcrypt.hash(dto.password, BCRYPT_SALT_ROUNDS);

    try {
      const user = await this.prisma.user.create({
        data: {
          email,
          username,
          passwordHash,
          firstName: dto.firstName,
          lastName: dto.lastName,
          primaryIntent: dto.primaryIntent,
          // Server-stamped — the DTO only proves the client asserted the
          // declaration; the timestamp/version are never client-supplied.
          ageConfirmedAt: new Date(),
          ageDeclarationVersion: AGE_DECLARATION_VERSION,
        },
        select: PUBLIC_USER_SELECT,
      });
      const response: AuthResponse = {
        user,
        accessToken: this.signToken(user.id, user.email),
      };
      // Email/password accounts start unverified — send the
      // verification link. Delivery failure must not block signup:
      // the account exists and the user can resend from settings.
      try {
        const issued = await this.emailVerification.issueForUser(user.id);
        if (issued.devToken) response.devVerificationToken = issued.devToken;
      } catch (error) {
        this.logger.warn(
          `Verification email could not be sent for new user ${user.id}: ${
            error instanceof Error ? error.message : String(error)
          }`,
        );
      }
      return response;
    } catch (error) {
      // Race-safe fallback for the unique constraints — the P2002 target
      // names which unique column collided (email vs username).
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        const target = Array.isArray(error.meta?.target)
          ? error.meta.target.join(',')
          : String(error.meta?.target ?? '');
        throw new ConflictException(
          target.includes('username')
            ? 'That username is already taken'
            : 'An account with this email already exists',
        );
      }
      throw error;
    }
  }

  /**
   * Public availability check for the registration form's live feedback.
   * Always 200 — `{ valid: false }` for inputs that fail the rule rather
   * than a 400, so the client can distinguish invalid vs taken vs error.
   */
  async checkUsernameAvailability(raw: string): Promise<{
    username: string;
    valid: boolean;
    available: boolean;
  }> {
    const username = normalizeUsername(raw ?? '');
    if (!USERNAME_PATTERN.test(username)) {
      return { username, valid: false, available: false };
    }
    const existing = await this.prisma.user.findUnique({
      where: { username },
      select: { id: true },
    });
    return { username, valid: true, available: !existing };
  }

  async login(dto: LoginDto): Promise<AuthResponse> {
    const email = dto.email.toLowerCase();

    const user = await this.prisma.user.findUnique({ where: { email } });

    // Uniform message — do not reveal whether the email exists
    if (!user?.passwordHash || user.deletedAt) {
      throw new UnauthorizedException('Invalid email or password');
    }

    const passwordMatches = await bcrypt.compare(
      dto.password,
      user.passwordHash,
    );
    if (!passwordMatches) {
      throw new UnauthorizedException('Invalid email or password');
    }

    return {
      user: this.toPublicUser(user),
      accessToken: this.signToken(user.id, user.email),
    };
  }

  /**
   * POST /auth/google — the "Continue with Google" endpoint.
   *
   * The Google idToken is verified server-side (signature, issuer and
   * audience checked against GOOGLE_CLIENT_ID). Claims are never trusted
   * from the client. Verified-email accounts link onto the existing User
   * row by email — profile fields, Vendor records and passwordHash are
   * left untouched, so an email/password user keeps both login methods.
   */
  async googleAuth(dto: GoogleAuthDto): Promise<GoogleAuthResult> {
    // New users are created with SHOPPER intent by default. They can
    // upgrade to a vendor any time via the "Sell on LOOP NEARA" button.
    const profile = await this.verifyGoogleIdToken(dto.idToken);
    const email = profile.email.toLowerCase();

    const existing = await this.prisma.user.findUnique({ where: { email } });
    if (existing) {
      // Account linking by verified email: authenticate the existing
      // account without overwriting user-edited profile data. Google
      // has just attested this email (payload.email_verified === true
      // is enforced in verifyGoogleIdToken), so a pending verification
      // is satisfied without sending a second email.
      const linked = await this.markEmailVerifiedIfNeeded(existing);
      return {
        user: this.toPublicUser(linked),
        accessToken: this.signToken(linked.id, linked.email),
        isNewUser: false,
      };
    }

    // A brand-new Google user must choose an intent AND confirm the
    // 18+ declaration before an account is created — the caller
    // re-posts the same idToken with both answers.
    if (!dto.primaryIntent) {
      return {
        requiresIntent: true,
        email,
        displayName: profile.displayName,
      };
    }
    if (dto.ageConfirmed !== true) {
      throw new BadRequestException(
        'You must confirm that you are 18 years or older',
      );
    }

    const { firstName, lastName } = this.deriveNames(profile);

    try {
      const user = await this.prisma.user.create({
        data: {
          email,
          // passwordHash stays null — this account authenticates via
          // Google; password can be set later through profile settings.
          passwordHash: null,
          firstName,
          lastName,
          displayName: profile.displayName,
          avatarUrl: profile.picture,
          primaryIntent: dto.primaryIntent,
          ageConfirmedAt: new Date(),
          ageDeclarationVersion: AGE_DECLARATION_VERSION,
          // Google's verified-email claim was enforced during token
          // verification — the account email is verified at creation.
          emailVerifiedAt: new Date(),
        },
        select: PUBLIC_USER_SELECT,
      });
      return {
        user,
        accessToken: this.signToken(user.id, user.email),
        isNewUser: true,
      };
    } catch (error) {
      // Concurrent first-time sign-ins can race the unique email — the
      // loser of the race simply authenticates the winner's account.
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        const user = await this.prisma.user.findUnique({ where: { email } });
        if (user) {
          const linked = await this.markEmailVerifiedIfNeeded(user);
          return {
            user: this.toPublicUser(linked),
            accessToken: this.signToken(linked.id, linked.email),
            isNewUser: false,
          };
        }
      }
      throw error;
    }
  }

  /**
   * Verify a Google ID token using Google's official library — checks
   * the signature against Google's public keys, the issuer, expiry and
   * that the audience equals our configured client ID. Requires a
   * verified email; everything else is best-effort profile data.
   */
  private async verifyGoogleIdToken(
    idToken: string,
  ): Promise<VerifiedGoogleProfile> {
    const clientId = this.configService.get<string>('GOOGLE_CLIENT_ID');
    if (!clientId) {
      // Misconfiguration is an ops problem — users get the generic message.
      this.logger.error('GOOGLE_CLIENT_ID is not configured');
      throw new UnauthorizedException(
        'Google sign-in failed. Please try again.',
      );
    }
    this.googleClient ??= new OAuth2Client(clientId);

    let payload: TokenPayload | undefined;
    try {
      const ticket = await this.googleClient.verifyIdToken({
        idToken,
        audience: clientId,
      });
      payload = ticket.getPayload();
    } catch {
      // Covers invalid signature, expiry, wrong audience/issuer — the
      // library throws for all of them; details are not user-facing.
      throw new UnauthorizedException(
        'Google sign-in failed. Please try again.',
      );
    }

    if (!payload?.email || payload.email_verified !== true) {
      throw new UnauthorizedException(
        'Google sign-in requires a verified email address.',
      );
    }

    return {
      email: payload.email,
      givenName: payload.given_name ?? null,
      familyName: payload.family_name ?? null,
      displayName: payload.name ?? null,
      picture: payload.picture ?? null,
    };
  }

  /**
   * firstName/lastName are NOT NULL in the schema, so fall back through
   * the Google display name and finally the email local part. Profile
   * fields stay editable — Google only seeds initial values.
   */
  private deriveNames(profile: VerifiedGoogleProfile): {
    firstName: string;
    lastName: string;
  } {
    let first = profile.givenName ?? '';
    let last = profile.familyName ?? '';
    if (!first && profile.displayName) {
      const parts = profile.displayName.trim().split(/\s+/);
      first = parts.shift() ?? '';
      if (!last) last = parts.join(' ');
    }
    if (!first) {
      first = profile.email.split('@')[0];
    }
    return { firstName: first, lastName: last };
  }

  /**
   * Google sign-in attests the account email (verified claim enforced
   * upstream). If the linked account's email was still unverified,
   * stamp it now — idempotent and never overwrites an existing stamp.
   */
  private async markEmailVerifiedIfNeeded(user: User): Promise<User> {
    if (user.emailVerifiedAt || user.deletedAt) return user;
    return this.prisma.user.update({
      where: { id: user.id },
      data: { emailVerifiedAt: new Date() },
    });
  }

  private signToken(userId: string, email: string): string {
    const payload: JwtPayload = { sub: userId, email };
    return this.jwtService.sign(payload);
  }

  private toPublicUser(user: User): PublicUser {
    const {
      passwordHash: _passwordHash,
      updatedAt: _updatedAt,
      deletedAt: _deletedAt,
      ...publicUser
    } = user;
    return publicUser;
  }
}
