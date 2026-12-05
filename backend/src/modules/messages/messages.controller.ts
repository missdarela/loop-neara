import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { CurrentUser } from '../auth/current-user.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { AuthenticatedUser } from '../auth/jwt.strategy';
import {
  BlockUserDto,
  CreateConversationDto,
  ReportConversationDto,
  SendMessageDto,
} from './dto/messages.dto';
import { MessagesService } from './messages.service';

/**
 * FYND messaging — all routes JWT-guarded; sender identity always comes
 * from the token, never the request body.
 *
 *   POST   /messages/conversations              start/retrieve a DM
 *   GET    /messages/conversations              inbox
 *   GET    /messages/conversations/:id          conversation detail
 *   GET    /messages/conversations/:id/messages paginated history
 *   POST   /messages/conversations/:id/messages send (rate-limited)
 *   PATCH  /messages/conversations/:id/read     mark read
 *   POST   /messages/conversations/:id/report   report conversation
 *   POST   /messages/blocks                     block a user
 *   GET    /messages/blocks                     list blocked users
 *   DELETE /messages/blocks/:userId             unblock
 */
@Controller('messages')
@UseGuards(JwtAuthGuard)
export class MessagesController {
  constructor(private readonly messagesService: MessagesService) {}

  @Post('conversations')
  async startConversation(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateConversationDto,
  ) {
    return this.messagesService.startConversation(user.id, dto);
  }

  @Get('conversations')
  async listConversations(@CurrentUser() user: AuthenticatedUser) {
    return this.messagesService.listConversations(user.id);
  }

  @Get('conversations/:id')
  async getConversation(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
  ) {
    return this.messagesService.getConversation(user.id, id);
  }

  @Get('conversations/:id/messages')
  async listMessages(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Query('cursor') cursor?: string,
    @Query('limit') limit?: string,
  ) {
    return this.messagesService.listMessages(
      user.id,
      id,
      cursor,
      limit ? parseInt(limit, 10) : undefined,
    );
  }

  /** Abuse control: 20 messages/minute per user on top of the global limit. */
  @Post('conversations/:id/messages')
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  async sendMessage(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: SendMessageDto,
  ) {
    return this.messagesService.sendMessage(user.id, id, dto);
  }

  @Patch('conversations/:id/read')
  async markRead(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
  ) {
    return this.messagesService.markRead(user.id, id);
  }

  @Post('conversations/:id/report')
  async reportConversation(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: ReportConversationDto,
  ) {
    return this.messagesService.reportConversation(user.id, id, dto);
  }

  @Post('blocks')
  async blockUser(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: BlockUserDto,
  ) {
    return this.messagesService.blockUser(user.id, dto);
  }

  @Get('blocks')
  async listBlocks(@CurrentUser() user: AuthenticatedUser) {
    return this.messagesService.listBlocks(user.id);
  }

  @Delete('blocks/:userId')
  async unblockUser(
    @CurrentUser() user: AuthenticatedUser,
    @Param('userId') userId: string,
  ) {
    return this.messagesService.unblockUser(user.id, userId);
  }
}
