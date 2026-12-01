import { Inject, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  OnGatewayDisconnect,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import type { Server, Socket } from 'socket.io';
import { UserStatus } from '../../users/domain/enums/user-status.enum.js';
import {
  USER_REPOSITORY,
  type IUserRepository,
} from '../../users/domain/repositories/user.repository.interface.js';
import { ChatService, type GroupChatMessageView } from '../application/chat.service.js';
import {
  getAccessibleChatBranches,
  getBranchChatRoom,
  hasGroupChatAccess,
} from '../domain/chat-message.validator.js';

interface JwtPayload {
  sub: string;
  email: string;
  role: string;
}

@WebSocketGateway({
  namespace: '/chat',
  cors: {
    origin: true,
    credentials: true,
  },
})
export class ChatGateway implements OnGatewayConnection, OnGatewayDisconnect {
  private readonly logger = new Logger(ChatGateway.name);

  @WebSocketServer()
  server!: Server;

  constructor(
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    @Inject(USER_REPOSITORY)
    private readonly userRepository: IUserRepository,
    private readonly chatService: ChatService,
  ) {}

  private extractToken(client: Socket): string | null {
    const authToken = client.handshake.auth?.token;
    if (typeof authToken === 'string' && authToken.trim()) {
      return authToken.replace(/^Bearer\s+/i, '').trim();
    }
    const header = client.handshake.headers?.authorization;
    if (typeof header === 'string' && header.startsWith('Bearer ')) {
      return header.slice(7).trim();
    }
    return null;
  }

  private async authenticateSocket(client: Socket) {
    const token = this.extractToken(client);
    if (!token) {
      throw new Error('Authentication required');
    }

    const secret = this.configService.getOrThrow<string>('app.jwtSecret');
    const payload = await this.jwtService.verifyAsync<JwtPayload>(token, {
      secret,
    });

    const user = await this.userRepository.findById(payload.sub);
    if (!user || user.status !== UserStatus.ACTIVE) {
      throw new Error('Account is inactive or unavailable');
    }

    const safeUser = user.toSafe();
    if (!hasGroupChatAccess(safeUser)) {
      throw new Error('Group chat permission is required');
    }

    return safeUser;
  }

  async handleConnection(client: Socket) {
    try {
      const safeUser = await this.authenticateSocket(client);
      const accessibleBranches = getAccessibleChatBranches(safeUser);
      if (accessibleBranches.length === 0) {
        throw new Error('No authorized branch is assigned to your account');
      }

      client.data.userId = safeUser.id;
      for (const branch of accessibleBranches) {
        await client.join(getBranchChatRoom(branch));
      }

      client.emit('chat:ready', {
        userId: safeUser.id,
        name: safeUser.name,
        role: safeUser.role,
        branches: accessibleBranches,
      });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Unauthorized group chat connection';
      this.logger.warn(`Rejected chat socket ${client.id}: ${message}`);
      client.emit('chat:error', { message });
      client.disconnect(true);
    }
  }

  handleDisconnect(_client: Socket) {
    // Cleanup handled automatically by Socket.IO room lifecycle
  }

  broadcastMessage(message: GroupChatMessageView) {
    if (this.server && message.branch) {
      this.server.to(getBranchChatRoom(message.branch)).emit('chat:message', message);
    }
  }

  @SubscribeMessage('chat:send')
  async handleSendMessage(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: { content?: unknown; branch?: unknown },
  ) {
    try {
      const userId = client.data?.userId as string | undefined;
      if (!userId) {
        client.disconnect(true);
        return { ok: false, error: 'Unauthorized connection' };
      }

      const freshUser = await this.userRepository.findById(userId);
      if (!freshUser || freshUser.status !== UserStatus.ACTIVE) {
        client.emit('chat:error', { message: 'Account is inactive' });
        client.disconnect(true);
        return { ok: false, error: 'Account is inactive' };
      }

      const safeUser = freshUser.toSafe();
      if (!hasGroupChatAccess(safeUser)) {
        client.emit('chat:error', {
          message: 'Group chat access revoked by Super Admin',
        });
        client.disconnect(true);
        return { ok: false, error: 'Group chat access revoked' };
      }

      const requestedBranch =
        typeof payload?.branch === 'string' ? payload.branch : undefined;
      const saved = await this.chatService.createMessage(
        safeUser,
        payload?.content as string,
        requestedBranch,
      );
      this.broadcastMessage(saved);
      return { ok: true, message: saved };
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Failed to send message';
      return { ok: false, error: message };
    }
  }
}
