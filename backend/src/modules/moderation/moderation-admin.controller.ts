import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { AdminGuard } from '../auth/admin.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import { AuthenticatedUser } from '../auth/jwt.strategy';
import {
  AppealDecisionDto,
  ListActionsQueryDto,
  ListAppealsQueryDto,
  ListReportsQueryDto,
  ModerationActionDto,
  REPORT_KINDS,
  ReportDecisionDto,
  ReportKind,
} from './dto/moderation.dto';
import { ModerationService } from './moderation.service';

function parseKind(raw: string): ReportKind {
  if (!(REPORT_KINDS as readonly string[]).includes(raw)) {
    throw new BadRequestException(`Unknown report kind: ${raw}`);
  }
  return raw as ReportKind;
}

/**
 * Admin moderation — every route requires AdminGuard (JWT + ADMIN_EMAILS
 * allowlist). All decisions and enforcement actions are written to the
 * ModerationAction audit trail.
 *
 *   GET  /admin/moderation/reports                unified report queue
 *   GET  /admin/moderation/reports/:kind/:id      report + target detail
 *   POST /admin/moderation/reports/:kind/:id/resolve|dismiss|escalate
 *   POST /admin/moderation/actions                enforcement action
 *   GET  /admin/moderation/actions                audit log
 *   GET  /admin/moderation/appeals                appeal queue
 *   POST /admin/moderation/appeals/:id/decision   grant/deny appeal
 */
@Controller('admin/moderation')
@UseGuards(AdminGuard)
export class ModerationAdminController {
  constructor(private readonly moderation: ModerationService) {}

  @Get('reports')
  listReports(@Query() query: ListReportsQueryDto) {
    return this.moderation.listReports(query);
  }

  @Get('reports/:kind/:id')
  reportDetail(@Param('kind') kind: string, @Param('id') id: string) {
    return this.moderation.getReportDetail(parseKind(kind), id);
  }

  @Post('reports/:kind/:id/resolve')
  resolve(
    @CurrentUser() user: AuthenticatedUser,
    @Param('kind') kind: string,
    @Param('id') id: string,
    @Body() dto: ReportDecisionDto,
  ) {
    return this.moderation.decideReport(user.id, parseKind(kind), id, 'RESOLVED', dto);
  }

  @Post('reports/:kind/:id/dismiss')
  dismiss(
    @CurrentUser() user: AuthenticatedUser,
    @Param('kind') kind: string,
    @Param('id') id: string,
    @Body() dto: ReportDecisionDto,
  ) {
    return this.moderation.decideReport(user.id, parseKind(kind), id, 'DISMISSED', dto);
  }

  @Post('reports/:kind/:id/escalate')
  escalate(
    @CurrentUser() user: AuthenticatedUser,
    @Param('kind') kind: string,
    @Param('id') id: string,
    @Body() dto: ReportDecisionDto,
  ) {
    return this.moderation.escalateReport(user.id, parseKind(kind), id, dto);
  }

  @Post('actions')
  applyAction(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: ModerationActionDto,
  ) {
    return this.moderation.applyAction(user.id, dto);
  }

  @Get('actions')
  listActions(@Query() query: ListActionsQueryDto) {
    return this.moderation.listActions(query);
  }

  @Get('appeals')
  listAppeals(@Query() query: ListAppealsQueryDto) {
    return this.moderation.listAppeals(query);
  }

  @Post('appeals/:id/decision')
  decideAppeal(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: AppealDecisionDto,
  ) {
    return this.moderation.decideAppeal(user.id, id, dto);
  }
}
