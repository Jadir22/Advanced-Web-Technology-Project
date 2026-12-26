import {
  BadRequestException,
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
  Res,
  UnauthorizedException,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from "@nestjs/common";

import {
  FileInterceptor,
} from "@nestjs/platform-express";

import {
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiResponse,
  ApiTags,
} from "@nestjs/swagger";

import { memoryStorage } from "multer";
import { isUUID } from "class-validator";

import type {
  Request,
  Response,
} from "express";

import { JwtGuard } from
  "../../common/guard/jwt.guard";

import type { AuthUser } from
  "../../common/interfaces/auth-user.interface";

import {
  MAX_IMAGE_SIZE,
} from "../media/private-image-storage.service";

import {
  ReportImagesService,
} from "./report-images.service";

import {
  CreateReportImageDto,
  UpdateReportImageDto,
  ReportImagesQueryDto,
} from "./dto/report-images.dto";

type AuthenticatedRequest = Request & {
  user?: AuthUser;
};

@ApiTags("Report Images")
@ApiBearerAuth()
@Controller("reports/:reportId/images")
@UseGuards(JwtGuard)
@ApiParam({
  name: "reportId",
  description: "Report UUID",
})
export class ReportImagesController {
  constructor(
    private readonly imageService: ReportImagesService,
  ) {}

  // Get authenticated user ID
  private getActorId(
    request: AuthenticatedRequest,
  ): string {
    const userId = request.user?.id;

    if (
      typeof userId !== "string" ||
      !isUUID(userId)
    ) {
      throw new UnauthorizedException(
        "Authenticated user identity required",
      );
    }

    return userId;
  }

  // Validate primary image flag
  private parsePrimaryFlag(
    value: unknown,
  ): boolean {
    if (
      value === undefined ||
      value === "false" ||
      value === false
    ) {
      return false;
    }

    if (
      value === "true" ||
      value === true
    ) {
      return true;
    }

    throw new BadRequestException(
      "isPrimary must be true or false",
    );
  }

  // CREATE - Upload image
  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: "Upload a private report image",
  })
  @ApiConsumes("multipart/form-data")
  @ApiBody({
    schema: {
      type: "object",
      required: ["file"],
      properties: {
        file: {
          type: "string",
          format: "binary",
        },
        isPrimary: {
          type: "boolean",
          default: false,
        },
      },
    },
  })
  @ApiCreatedResponse({
    description: "Image metadata created",
  })
  @ApiResponse({
    status: 400,
    description: "Invalid input or missing file",
  })
  @ApiResponse({
    status: 401,
    description: "Unauthorized",
  })
  @ApiResponse({
    status: 403,
    description: "Access denied",
  })
  @ApiResponse({
    status: 404,
    description: "Report not found",
  })
  @ApiResponse({
    status: 409,
    description: "Report or primary image conflict",
  })
  @ApiResponse({
    status: 413,
    description: "Image exceeds size limit",
  })
  @ApiResponse({
    status: 415,
    description: "Unsupported image format",
  })
  @UseInterceptors(
    FileInterceptor("file", {
      storage: memoryStorage(),
      limits: {
        fileSize: MAX_IMAGE_SIZE,
        files: 1,
        fields: 1,
      },
    }),
  )
  async upload(
    @Req() request: AuthenticatedRequest,
    @Param("reportId", new ParseUUIDPipe())
    reportId: string,
    @UploadedFile()
    file: Express.Multer.File | undefined,
    @Body() body: CreateReportImageDto,
  ) {
    const actorId = this.getActorId(request);

    if (!file) {
      throw new BadRequestException(
        "Image file is required",
      );
    }

    const allowedFields = ["isPrimary"];

    for (const fieldName of Object.keys(body ?? {})) {
      if (!allowedFields.includes(fieldName)) {
        throw new BadRequestException(
          `Unexpected form field: ${fieldName}`,
        );
      }
    }

    const makePrimary = this.parsePrimaryFlag(
      body?.isPrimary,
    );

    return this.imageService.addImage(
      reportId,
      actorId,
      file,
      makePrimary,
    );
  }

  // READ - List images with pagination
  @Get()
  @ApiOperation({
    summary: "List own report images with pagination",
    description:
      "Use page or limit for paginated results. Without query parameters, returns the original image array.",
  })
  @ApiOkResponse({
    description: "Private image metadata list",
  })
  @ApiResponse({
    status: 400,
    description: "Invalid pagination parameters",
  })
  @ApiResponse({
    status: 401,
    description: "Unauthorized",
  })
  @ApiResponse({
    status: 403,
    description: "Access denied",
  })
  @ApiResponse({
    status: 404,
    description: "Report not found",
  })
  async list(
    @Req() request: AuthenticatedRequest,
    @Param("reportId", new ParseUUIDPipe())
    reportId: string,
    @Query() query: ReportImagesQueryDto,
  ) {
    const actorId = this.getActorId(request);

    // Preserve existing API response
    if (
      request.query.page === undefined &&
      request.query.limit === undefined
    ) {
      return this.imageService.listOwnedImages(
        reportId,
        actorId,
      );
    }

    return this.imageService.listPaginatedImages(
      reportId,
      actorId,
      query,
    );
  }

  // READ - Get individual image
  @Get(":imageId")
  @ApiParam({
    name: "imageId",
    description: "Image UUID",
  })
  @ApiOperation({
    summary: "View or download an owned private image",
  })
  @ApiOkResponse({
    description: "PNG or JPEG binary image",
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
    description: "Access denied",
  })
  @ApiResponse({
    status: 404,
    description: "Report or image not found",
  })
  async download(
    @Req() request: AuthenticatedRequest,
    @Param("reportId", new ParseUUIDPipe())
    reportId: string,
    @Param("imageId", new ParseUUIDPipe())
    imageId: string,
    @Res() response: Response,
  ): Promise<void> {
    const actorId = this.getActorId(request);

    const image =
      await this.imageService.getOwnedImageFile(
        reportId,
        imageId,
        actorId,
      );

    const extension =
      image.mimeType === "image/png"
        ? "png"
        : "jpg";

    response.setHeader(
      "Content-Type",
      image.mimeType,
    );

    response.setHeader(
      "Content-Length",
      image.buffer.length.toString(),
    );

    response.setHeader(
      "Cache-Control",
      "private, no-store",
    );

    response.setHeader(
      "X-Content-Type-Options",
      "nosniff",
    );

    response.setHeader(
      "Content-Disposition",
      `inline; filename="image-${imageId}.${extension}"`,
    );

    response.status(HttpStatus.OK);
    response.end(image.buffer);
  }

  // UPDATE - Change primary image
  @Patch(":imageId")
  @HttpCode(HttpStatus.OK)
  @ApiParam({
    name: "imageId",
    description: "Image UUID",
  })
  @ApiOperation({
    summary: "Set a report image as primary",
  })
  @ApiBody({
    type: UpdateReportImageDto,
  })
  @ApiResponse({
    status: 200,
    description: "Primary image updated successfully",
  })
  @ApiResponse({
    status: 400,
    description: "Invalid UUID or input",
  })
  @ApiResponse({
    status: 401,
    description: "Unauthorized",
  })
  @ApiResponse({
    status: 403,
    description: "Access denied",
  })
  @ApiResponse({
    status: 404,
    description: "Report or image not found",
  })
  @ApiResponse({
    status: 409,
    description: "Report is not OPEN",
  })
  async updateImage(
    @Req() request: AuthenticatedRequest,
    @Param("reportId", new ParseUUIDPipe())
    reportId: string,
    @Param("imageId", new ParseUUIDPipe())
    imageId: string,
    @Body() input: UpdateReportImageDto,
  ) {
    return this.imageService.updateImage(
      reportId,
      imageId,
      this.getActorId(request),
      input,
    );
  }

  // DELETE - Delete individual image
  @Delete(":imageId")
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiParam({
    name: "imageId",
    description: "Image UUID",
  })
  @ApiOperation({
    summary: "Delete an individual report image",
  })
  @ApiResponse({
    status: 204,
    description: "Image deleted successfully",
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
    description: "Access denied",
  })
  @ApiResponse({
    status: 404,
    description: "Report or image not found",
  })
  @ApiResponse({
    status: 409,
    description: "Report is not OPEN",
  })
  async deleteImage(
    @Req() request: AuthenticatedRequest,
    @Param("reportId", new ParseUUIDPipe())
    reportId: string,
    @Param("imageId", new ParseUUIDPipe())
    imageId: string,
  ): Promise<void> {
    await this.imageService.deleteImage(
      reportId,
      imageId,
      this.getActorId(request),
    );
  }
}