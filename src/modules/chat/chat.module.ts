import { Module } from '@nestjs/common';
import { PrismaModule } from '../../infrastructure/prisma/prisma.module.js';
import { AuthModule } from '../auth/auth.module.js';
import { UsersModule } from '../users/users.module.js';
import { ChatService } from './application/chat.service.js';
import { ChatController } from './presentation/chat.controller.js';
import { ChatGateway } from './presentation/chat.gateway.js';

@Module({
  imports: [PrismaModule, AuthModule, UsersModule],
  controllers: [ChatController],
  providers: [ChatService, ChatGateway],
  exports: [ChatService],
})
export class ChatModule {}
