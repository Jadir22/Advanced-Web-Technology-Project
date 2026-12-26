import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  UnauthorizedException,
  UseGuards,
} from "@nestjs/common";

import {
  ApiBearerAuth,
  ApiBody,
  ApiOperation,
  ApiParam,
  ApiResponse,
  ApiTags,
} from "@nestjs/swagger";

import { isUUID } from "class-validator";
import type { Request } from "express";

import { JwtGuard } from
  "../../common/guard/jwt.guard";

import type { AuthUser } from
  "../../common/interfaces/auth-user.interface";

import { ChatService } from
  "./chat.service";

import { ChatGateway } from
  "./chat.gateway";

import {
  ChatHistoryQueryDto,
  CreateConversationDto,
  SendChatMessageDto,
  UpdateChatMessageDto,
} from "./dto/chat-input.dto";

type ChatRequest = Request & {
  user?: AuthUser;
};

@ApiTags("Chat")
@ApiBearerAuth()
@Controller("chat")
@UseGuards(JwtGuard)
export class ChatController {
  constructor(
    private readonly chatService:
      ChatService,

    private readonly chatGateway:
      ChatGateway,
  ) {}

  // Get authenticated user ID
  private actorId(
    request: ChatRequest,
  ): string {
    const id = request.user?.id;

    if (
      typeof id !== "string" ||
      !isUUID(id)
    ) {
      throw new UnauthorizedException(
        "Authentication required",
      );
    }

    return id;
  }

  // Create or retrieve conversation
  @Post("conversations")
  @ApiOperation({
    summary:
      "Create or retrieve a confirmed-match conversation",
  })
  createConversation(
    @Req() request: ChatRequest,
    @Body() body: CreateConversationDto,
  ) {
    return this.chatService.createConversation(
      body.matchId,
      this.actorId(request),
    );
  }

  // List conversations
  @Get("conversations")
  @ApiOperation({
    summary: "List my conversations",
  })
  listConversations(
    @Req() request: ChatRequest,
  ) {
    return this.chatService.listMine(
      this.actorId(request),
    );
  }

  // READ - Get message history
  @Get("conversations/:id/messages")
  @ApiOperation({
    summary: "Read my conversation history",
  })
  getMessages(
    @Req() request: ChatRequest,
    @Param("id", new ParseUUIDPipe())
    conversationId: string,
    @Query() query: ChatHistoryQueryDto,
  ) {
    return this.chatService.listMessages(
      conversationId,
      this.actorId(request),
      query,
    );
  }

  // CREATE - Send message
  @Post("conversations/:id/messages")
  @ApiOperation({
    summary: "Send a private chat message",
  })
  async sendMessage(
    @Req() request: ChatRequest,
    @Param("id", new ParseUUIDPipe())
    conversationId: string,
    @Body() body: SendChatMessageDto,
  ) {
    const message =
      await this.chatService.sendMessage(
        conversationId,
        this.actorId(request),
        body.content,
      );

    try {
      await this.chatGateway.broadcastMessage(
        message,
      );
    } catch {
      // The message was already saved.
      // Delivery can be retried by the client
      // through history refresh.
    }

    return message;
  }

  // UPDATE - Edit own message
  @Patch("conversations/:id/messages/:messageId")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: "Edit my own message",
  })
  @ApiParam({
    name: "id",
    description: "Conversation UUID",
  })
  @ApiParam({
    name: "messageId",
    description: "Message UUID",
  })
  @ApiBody({
    type: UpdateChatMessageDto,
  })
  @ApiResponse({
    status: 200,
    description: "Message updated successfully",
  })
  @ApiResponse({
    status: 400,
    description: "Invalid UUID or message content",
  })
  @ApiResponse({
    status: 401,
    description: "Unauthorized",
  })
  @ApiResponse({
    status: 403,
    description: "Access denied or not the sender",
  })
  @ApiResponse({
    status: 404,
    description: "Conversation or message not found",
  })
  @ApiResponse({
    status: 409,
    description: "Chat access requirements not met",
  })
  async updateMessage(
    @Req() request: ChatRequest,
    @Param("id", new ParseUUIDPipe())
    conversationId: string,
    @Param("messageId", new ParseUUIDPipe())
    messageId: string,
    @Body() input: UpdateChatMessageDto,
  ) {
    return this.chatService.updateMessage(
      conversationId,
      messageId,
      this.actorId(request),
      input,
    );
  }

  // DELETE - Delete own message
  @Delete("conversations/:id/messages/:messageId")
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: "Delete my own message",
  })
  @ApiParam({
    name: "id",
    description: "Conversation UUID",
  })
  @ApiParam({
    name: "messageId",
    description: "Message UUID",
  })
  @ApiResponse({
    status: 204,
    description: "Message deleted successfully",
  })
  @ApiResponse({
    status: 400,
    description: "Invalid UUID",
  })
  @ApiResponse({
    status: 401,
    description: "Unauthorized",
  })
  @ApiResponse({
    status: 403,
    description: "Access denied or not the sender",
  })
  @ApiResponse({
    status: 404,
    description: "Conversation or message not found",
  })
  @ApiResponse({
    status: 409,
    description: "Chat access requirements not met",
  })
  async deleteMessage(
    @Req() request: ChatRequest,
    @Param("id", new ParseUUIDPipe())
    conversationId: string,
    @Param("messageId", new ParseUUIDPipe())
    messageId: string,
  ): Promise<void> {
    await this.chatService.deleteMessage(
      conversationId,
      messageId,
      this.actorId(request),
    );
  }
}