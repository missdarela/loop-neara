import { Injectable } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';

/**
 * Protects routes with JWT Bearer authentication.
 * Usage: @UseGuards(JwtAuthGuard) — request.user is the AuthenticatedUser.
 */
@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {}
