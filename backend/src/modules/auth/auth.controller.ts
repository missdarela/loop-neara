import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { AuthService } from './auth.service';
import { CurrentUser } from './current-user.decorator';
import { ConfirmEmailVerificationDto } from './dto/confirm-email-verification.dto';
import { GoogleAuthDto } from './dto/google-auth.dto';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';
import { EmailVerificationService } from './email-verification.service';
import { JwtAuthGuard } from './jwt-auth.guard';
import { SkipAgeConfirmation } from './skip-age-confirmation.decorator';
import { AuthenticatedUser } from './jwt.strategy';

@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly emailVerification: EmailVerificationService,
  ) {}

  @Post('register')
  register(@Body() dto: RegisterDto) {
    return this.authService.register(dto);
  }

  @Post('login')
  @HttpCode(HttpStatus.OK)
  login(@Body() dto: LoginDto) {
    return this.authService.login(dto);
  }

  /**
   * Live availability check for the registration / username-setup forms.
   * Public — always 200 with { username, valid, available } so clients can
   * show invalid vs taken vs network-error states distinctly.
   */
  @Get('username-availability')
  usernameAvailability(@Query('username') username: string) {
    return this.authService.checkUsernameAvailability(username);
  }

  /**
   * \"Continue with Google\" — verifies a Google Identity Services ID
   * token, links onto the existing account by verified email, or starts
   * signup (requiresIntent → client asks SHOPPER/SELLER and re-posts).
   */
  @Post('google')
  @HttpCode(HttpStatus.OK)
  google(@Body() dto: GoogleAuthDto) {
    return this.authService.googleAuth(dto);
  }

  /**
   * Session bootstrap — must stay reachable before the 18+ declaration
   * so the client can read ageConfirmedAt and render the gate.
   */
  @Get('me')
  @UseGuards(JwtAuthGuard)
  @SkipAgeConfirmation()
  me(@CurrentUser() user: AuthenticatedUser) {
    return { user };
  }

  /**
   * Redeem an emailed verification link. Public — the token is the
   * credential. Tightly throttled; responses are generic so token
   * probing reveals nothing about accounts.
   */
  @Post('email-verification/confirm')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  confirmEmailVerification(@Body() dto: ConfirmEmailVerificationDto) {
    return this.emailVerification.confirm(dto.token);
  }

  /**
   * Resend the verification email to the authenticated user. Rate
   * limited to blunt email-bombing; already-verified accounts get a
   * truthful 'already-verified' response.
   */
  @Post('email-verification/resend')
  @HttpCode(HttpStatus.OK)
  @UseGuards(JwtAuthGuard)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  resendEmailVerification(@CurrentUser() user: AuthenticatedUser) {
    return this.emailVerification.resend(user.id);
  }
}
