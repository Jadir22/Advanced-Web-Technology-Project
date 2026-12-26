import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";

import { InjectRepository } from "@nestjs/typeorm";
import { isUUID } from "class-validator";
import { Repository } from "typeorm";

import { User } from
  "../users/entities/user.entity";

import {
  Match,
  MatchStatus,
} from "../matches/entities/match.entity";

import { PaymentsService } from
  "../payments/payments.service";

import { Conversation } from
  "./entities/conversation.entity";

import { Message } from
  "./entities/message.entity";

import {
  ChatHistoryQueryDto,
  UpdateChatMessageDto,
} from "./dto/chat-input.dto";

export interface ConversationResult {
  id: string;
  matchId: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface ChatMessageResult {
  id: string;
  conversationId: string;
  senderId: string;
  content: string;
  createdAt: Date;
}

export interface ChatHistoryResult {
  messages: ChatMessageResult[];
  total: number;
  page: number;
  limit: number;
}

@Injectable()
export class ChatService {
  constructor(
    @InjectRepository(Conversation)
    private readonly conversationRepository:
      Repository<Conversation>,

    @InjectRepository(Message)
    private readonly messageRepository:
      Repository<Message>,

    @InjectRepository(Match)
    private readonly matchRepository:
      Repository<Match>,

    @InjectRepository(User)
    private readonly userRepository:
      Repository<User>,

    private readonly paymentsService: PaymentsService,
  ) {}

  // Validate UUID
  private validateId(id: string): void {
    if (
      typeof id !== "string" ||
      !isUUID(id)
    ) {
      throw new BadRequestException(
        "Invalid UUID",
      );
    }
  }

  // Check active user
  private async requireActiveUser(
    actorId: string,
  ): Promise<void> {
    this.validateId(actorId);

    const user = await this.userRepository.findOne({
      where: {
        id: actorId,
        isActive: true,
      },
    });

    if (!user) {
      throw new ForbiddenException(
        "Active user required",
      );
    }
  }

  // Verify match ownership and confirmation
  private verifyMatchAccess(
    match: Match,
    actorId: string,
  ): void {
    const lostOwner = match.lostReport.user;
    const foundOwner = match.foundReport.user;

    const isParticipant =
      lostOwner.id === actorId ||
      foundOwner.id === actorId;

    if (!isParticipant) {
      throw new ForbiddenException(
        "You are not a participant of this match",
      );
    }

    if (
      !lostOwner.isActive ||
      !foundOwner.isActive
    ) {
      throw new ForbiddenException(
        "A match participant is inactive",
      );
    }

    if (
      lostOwner.id === foundOwner.id
    ) {
      throw new ConflictException(
        "Both reports cannot have the same owner",
      );
    }

    if (
      match.status !== MatchStatus.CONFIRMED ||
      !match.lostConfirmed ||
      !match.foundConfirmed
    ) {
      throw new ConflictException(
        "Chat requires confirmation from both owners",
      );
    }
  }

  // Return conversation information
  private toConversation(
    conversation: Conversation,
  ): ConversationResult {
    return {
      id: conversation.id,
      matchId: conversation.match.id,
      createdAt: conversation.createdAt,
      updatedAt: conversation.updatedAt,
    };
  }

  // Return message information
  private toMessage(
    message: Message,
  ): ChatMessageResult {
    return {
      id: message.id,
      conversationId: message.conversation.id,
      senderId: message.sender.id,
      content: message.content,
      createdAt: message.createdAt,
    };
  }

  // Validate message content
  private validateMessageContent(
    content: string,
  ): string {
    if (typeof content !== "string") {
      throw new BadRequestException(
        "Message content must be text",
      );
    }

    const cleaned = content.trim();

    if (
      cleaned.length === 0 ||
      cleaned.length > 2000
    ) {
      throw new BadRequestException(
        "Message must contain 1 to 2000 characters",
      );
    }

    return cleaned;
  }

  // Validate account, match ownership,
  // confirmation and account activity
  private async requireConfirmedMatch(
    matchId: string,
    actorId: string,
  ): Promise<Match> {
    this.validateId(matchId);

    await this.requireActiveUser(actorId);

    const match = await this.matchRepository.findOne({
      where: {
        id: matchId,
      },
      relations: {
        lostReport: {
          user: true,
        },
        foundReport: {
          user: true,
        },
      },
    });

    if (!match) {
      throw new NotFoundException(
        "Match not found",
      );
    }

    this.verifyMatchAccess(
      match,
      actorId,
    );

    return match;
  }

  // Create one conversation per match
  async createConversation(
    matchId: string,
    actorId: string,
  ): Promise<ConversationResult> {
    await this.requireConfirmedMatch(
      matchId,
      actorId,
    );

    // Verify payment unlock
    await this.paymentsService.assertUnlocked(
      matchId,
      actorId,
    );

    await this.conversationRepository
      .createQueryBuilder()
      .insert()
      .into(Conversation)
      .values({
        match: {
          id: matchId,
        },
      })
      .orIgnore()
      .execute();

    const conversation =
      await this.conversationRepository.findOne({
        where: {
          match: {
            id: matchId,
          },
        },
        relations: {
          match: true,
        },
      });

    if (!conversation) {
      throw new ConflictException(
        "Conversation creation failed",
      );
    }

    return this.toConversation(conversation);
  }

  // List confirmed and unlocked conversations
  async listMine(
    actorId: string,
  ): Promise<ConversationResult[]> {
    await this.requireActiveUser(actorId);

    const conversations =
      await this.conversationRepository.find({
        where: [
          {
            match: {
              lostReport: {
                user: {
                  id: actorId,
                },
              },
            },
          },
          {
            match: {
              foundReport: {
                user: {
                  id: actorId,
                },
              },
            },
          },
        ],

        relations: {
          match: {
            lostReport: {
              user: true,
            },
            foundReport: {
              user: true,
            },
          },
        },

        order: {
          createdAt: "DESC",
          id: "ASC",
        },
      });

    const unlocked: ConversationResult[] = [];

    for (const conversation of conversations) {
      try {
        // Check ownership and confirmation
        this.verifyMatchAccess(
          conversation.match,
          actorId,
        );

        // Check match payment unlock
        await this.paymentsService.assertUnlocked(
          conversation.match.id,
          actorId,
        );

        unlocked.push(
          this.toConversation(conversation),
        );
      } catch (error) {
        if (
          error instanceof ForbiddenException ||
          error instanceof ConflictException ||
          error instanceof NotFoundException
        ) {
          continue;
        }

        throw error;
      }
    }

    return unlocked;
  }

  // Shared REST and WebSocket authorization
  async assertConversationAccess(
    conversationId: string,
    actorId: string,
  ): Promise<Conversation> {
    this.validateId(conversationId);

    await this.requireActiveUser(actorId);

    const conversation =
      await this.conversationRepository.findOne({
        where: {
          id: conversationId,
        },
        relations: {
          match: {
            lostReport: {
              user: true,
            },
            foundReport: {
              user: true,
            },
          },
        },
      });

    if (!conversation) {
      throw new NotFoundException(
        "Conversation not found",
      );
    }

    // Check match ownership and confirmation
    this.verifyMatchAccess(
      conversation.match,
      actorId,
    );

    // Check payment unlock
    await this.paymentsService.assertUnlocked(
      conversation.match.id,
      actorId,
    );

    return conversation;
  }

  // Check message ownership
  private async requireOwnMessage(
    conversationId: string,
    messageId: string,
    actorId: string,
  ): Promise<Message> {
    this.validateId(messageId);

    await this.assertConversationAccess(
      conversationId,
      actorId,
    );

    const message =
      await this.messageRepository.findOne({
        where: {
          id: messageId,
          conversation: {
            id: conversationId,
          },
        },
        relations: {
          conversation: true,
          sender: true,
        },
      });

    if (!message) {
      throw new NotFoundException(
        "Message not found",
      );
    }

    if (message.sender.id !== actorId) {
      throw new ForbiddenException(
        "You can only modify your own messages",
      );
    }

    return message;
  }

  // READ - Paginated message history
  async listMessages(
    conversationId: string,
    actorId: string,
    query: ChatHistoryQueryDto,
  ): Promise<ChatHistoryResult> {
    await this.assertConversationAccess(
      conversationId,
      actorId,
    );

    const [messages, total] =
      await this.messageRepository.findAndCount({
        where: {
          conversation: {
            id: conversationId,
          },
        },

        relations: {
          conversation: true,
          sender: true,
        },

        order: {
          createdAt: "ASC",
          id: "ASC",
        },

        skip:
          (query.page - 1) * query.limit,

        take: query.limit,
      });

    return {
      messages: messages.map(
        (message) => this.toMessage(message),
      ),
      total,
      page: query.page,
      limit: query.limit,
    };
  }

  // CREATE - Send message
  async sendMessage(
    conversationId: string,
    actorId: string,
    content: string,
  ): Promise<ChatMessageResult> {
    const conversation =
      await this.assertConversationAccess(
        conversationId,
        actorId,
      );

    const cleaned =
      this.validateMessageContent(content);

    const message =
      this.messageRepository.create({
        conversation,

        sender: {
          id: actorId,
        } as User,

        content: cleaned,
      });

    const saved =
      await this.messageRepository.save(
        message,
      );

    return this.toMessage(saved);
  }

  // UPDATE - Edit own message
  async updateMessage(
    conversationId: string,
    messageId: string,
    actorId: string,
    input: UpdateChatMessageDto,
  ): Promise<ChatMessageResult> {
    const message = await this.requireOwnMessage(
      conversationId,
      messageId,
      actorId,
    );

    const cleaned =
      this.validateMessageContent(input.content);

    const result =
      await this.messageRepository.update(
        {
          id: messageId,
          conversation: {
            id: conversationId,
          },
          sender: {
            id: actorId,
          },
        },
        {
          content: cleaned,
        },
      );

    if (result.affected !== 1) {
      throw new NotFoundException(
        "Message not found",
      );
    }

    message.content = cleaned;

    return this.toMessage(message);
  }

  // DELETE - Delete own message
  async deleteMessage(
    conversationId: string,
    messageId: string,
    actorId: string,
  ): Promise<void> {
    await this.requireOwnMessage(
      conversationId,
      messageId,
      actorId,
    );

    const result =
      await this.messageRepository.delete({
        id: messageId,
        conversation: {
          id: conversationId,
        },
        sender: {
          id: actorId,
        },
      });

    if (result.affected !== 1) {
      throw new NotFoundException(
        "Message not found",
      );
    }
  }
}