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
import { CurrentUser } from '../../../common/decorators/current-user.decorator.js';
import { RequireFeature } from '../../../common/decorators/require-feature.decorator.js';
import { Roles } from '../../../common/decorators/roles.decorator.js';
import { JwtAuthGuard } from '../../../common/guards/jwt-auth.guard.js';
import { RolesGuard } from '../../../common/guards/roles.guard.js';
import type { SafeUser } from '../../users/domain/entities/user.entity.js';
import { Role } from '../../users/domain/enums/role.enum.js';
import { ChatService } from '../application/chat.service.js';
import { ChatGateway } from './chat.gateway.js';
import {
  QueryChatDatesDto,
  QueryChatMessagesDto,
  SendChatMessageDto,
} from './dtos/chat.dtos.js';

@Controller('chat')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER, Role.STAFF, Role.AGENT)
@RequireFeature('group_chat')
export class ChatController {
  constructor(
    private readonly chatService: ChatService,
    private readonly chatGateway: ChatGateway,
  ) {}

  @Get('branches')
  getAccessibleBranches(@CurrentUser() user: SafeUser) {
    return this.chatService.getAccessibleBranches(user);
  }

  @Get('messages')
  getMessages(
    @Query() query: QueryChatMessagesDto,
    @CurrentUser() user: SafeUser,
  ) {
    return this.chatService.getMessages(user, query);
  }

  @Get('dates')
  getDates(
    @Query() query: QueryChatDatesDto,
    @CurrentUser() user: SafeUser,
  ) {
    return this.chatService.getActiveDates(user, query);
  }

  @Post('messages')
  @HttpCode(HttpStatus.CREATED)
  async sendMessage(
    @Body() dto: SendChatMessageDto,
    @CurrentUser() user: SafeUser,
  ) {
    const saved = await this.chatService.createMessage(user, dto.content, dto.branch);
    this.chatGateway.broadcastMessage(saved);
    return saved;
  }
}
