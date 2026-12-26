import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from "@nestjs/common";

import { InjectRepository } from "@nestjs/typeorm";
import { isUUID } from "class-validator";

import {
  EntityManager,
  Repository,
} from "typeorm";

import {
  ImageFileInput,
  PrivateImageStorageService,
} from "../media/private-image-storage.service";

import {
  Report,
  ReportStatus,
} from "./entities/report.entity";

import { ReportImage } from "./entities/report-image.entity";

import {
  ReportImagesQueryDto,
  UpdateReportImageDto,
} from "./dto/report-images.dto";

export interface ReportImageMetadata {
  id: string;
  reportId: string;
  mimeType: string;
  sizeBytes: number;
  isPrimary: boolean;
  createdAt: Date;
}

export interface OwnedImageFile {
  buffer: Buffer;
  mimeType: "image/png" | "image/jpeg";
}

export interface PaginatedReportImages {
  images: ReportImageMetadata[];
  total: number;
  page: number;
  limit: number;
}

@Injectable()
export class ReportImagesService {
  private readonly logger = new Logger(
    ReportImagesService.name,
  );

  constructor(
    @InjectRepository(Report)
    private readonly reportRepository: Repository<Report>,

    @InjectRepository(ReportImage)
    private readonly imageRepository: Repository<ReportImage>,

    private readonly storage: PrivateImageStorageService,
  ) {}

  // Validate report and user IDs
  private validateIds(
    reportId: string,
    actorUserId: string,
  ): void {
    if (
      !isUUID(reportId) ||
      !isUUID(actorUserId)
    ) {
      throw new BadRequestException(
        "Invalid UUID",
      );
    }
  }

  // Return safe image information
  private toMetadata(
    image: ReportImage,
    reportId: string,
  ): ReportImageMetadata {
    return {
      id: image.id,
      reportId,
      mimeType: image.mimeType,
      sizeBytes: image.sizeBytes,
      isPrimary: image.isPrimary,
      createdAt: image.createdAt,
    };
  }

  // Check report ownership
  private async requireOwner(
    reportId: string,
    actorUserId: string,
  ): Promise<Report> {
    this.validateIds(reportId, actorUserId);

    const report = await this.reportRepository.findOne({
      where: {
        id: reportId,
      },
      relations: {
        user: true,
      },
    });

    if (!report) {
      throw new NotFoundException(
        "Report not found",
      );
    }

    if (report.user.id !== actorUserId) {
      throw new ForbiddenException(
        "You do not own this report",
      );
    }

    if (!report.user.isActive) {
      throw new ForbiddenException(
        "Inactive user cannot access images",
      );
    }

    return report;
  }

  // Lock and validate an OPEN report
  private async requireOpenReport(
    manager: EntityManager,
    reportId: string,
    actorUserId: string,
  ): Promise<Report> {
    const report = await manager
      .getRepository(Report)
      .createQueryBuilder("report")
      .innerJoinAndSelect(
        "report.user",
        "owner",
      )
      .where(
        "report.id = :reportId",
        { reportId },
      )
      .setLock(
        "pessimistic_write",
        undefined,
        ["report"],
      )
      .getOne();

    if (!report) {
      throw new NotFoundException(
        "Report not found",
      );
    }

    if (report.user.id !== actorUserId) {
      throw new ForbiddenException(
        "You do not own this report",
      );
    }

    if (!report.user.isActive) {
      throw new ForbiddenException(
        "Inactive user cannot manage images",
      );
    }

    if (report.status !== ReportStatus.OPEN) {
      throw new ConflictException(
        "Images can only be managed on OPEN reports",
      );
    }

    return report;
  }

  // CREATE - Upload image
  async addImage(
    reportId: string,
    actorUserId: string,
    file: ImageFileInput,
    makePrimary = false,
  ): Promise<ReportImageMetadata> {
    this.validateIds(reportId, actorUserId);

    if (typeof makePrimary !== "boolean") {
      throw new BadRequestException(
        "Invalid primary flag",
      );
    }

    let savedStorageKey: string | null = null;

    try {
      return await this.reportRepository.manager.transaction(
        async (manager) => {
          const report = await this.requireOpenReport(
            manager,
            reportId,
            actorUserId,
          );

          const imageRepository =
            manager.getRepository(ReportImage);

          const existingImages =
            await imageRepository.find({
              where: {
                report: {
                  id: reportId,
                },
              },
            });

          const isPrimary =
            existingImages.length === 0 ||
            makePrimary;

          if (
            isPrimary &&
            existingImages.some(
              (image) => image.isPrimary,
            )
          ) {
            throw new ConflictException(
              "This report already has a primary image",
            );
          }

          const stored =
            await this.storage.saveImage(file);

          savedStorageKey = stored.storageKey;

          const image = imageRepository.create({
            report,
            storageKey: stored.storageKey,
            mimeType: stored.mimeType,
            sizeBytes: stored.sizeBytes,
            isPrimary,
          });

          const savedImage =
            await imageRepository.save(image);

          return this.toMetadata(
            savedImage,
            reportId,
          );
        },
      );
    } catch (error: unknown) {
      if (savedStorageKey) {
        try {
          await this.storage.deleteImage(
            savedStorageKey,
          );
        } catch (cleanupError: unknown) {
          this.logger.error(
            "Image cleanup failed after database error",
            cleanupError instanceof Error
              ? cleanupError.stack
              : String(cleanupError),
          );
        }
      }

      throw error;
    }
  }

  // READ - Existing image list
  async listOwnedImages(
    reportId: string,
    actorUserId: string,
  ): Promise<ReportImageMetadata[]> {
    await this.requireOwner(
      reportId,
      actorUserId,
    );

    const images =
      await this.imageRepository.find({
        where: {
          report: {
            id: reportId,
          },
        },
        order: {
          createdAt: "ASC",
          id: "ASC",
        },
      });

    return images.map((image) =>
      this.toMetadata(image, reportId),
    );
  }

  // READ - Paginated image list
  async listPaginatedImages(
    reportId: string,
    actorUserId: string,
    query: ReportImagesQueryDto,
  ): Promise<PaginatedReportImages> {
    await this.requireOwner(
      reportId,
      actorUserId,
    );

    const [images, total] =
      await this.imageRepository.findAndCount({
        where: {
          report: {
            id: reportId,
          },
        },
        order: {
          createdAt: "ASC",
          id: "ASC",
        },
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      });

    return {
      images: images.map((image) =>
        this.toMetadata(image, reportId),
      ),
      total,
      page: query.page,
      limit: query.limit,
    };
  }

  // READ - Get individual private image
  async getOwnedImageFile(
    reportId: string,
    imageId: string,
    actorUserId: string,
  ): Promise<OwnedImageFile> {
    await this.requireOwner(
      reportId,
      actorUserId,
    );

    if (!isUUID(imageId)) {
      throw new BadRequestException(
        "Invalid image UUID",
      );
    }

    const image = await this.imageRepository.findOne({
      where: {
        id: imageId,
        report: {
          id: reportId,
        },
      },
    });

    if (!image) {
      throw new NotFoundException(
        "Image not found",
      );
    }

    if (
      image.mimeType !== "image/png" &&
      image.mimeType !== "image/jpeg"
    ) {
      throw new ConflictException(
        "Stored image format is unsupported",
      );
    }

    const buffer = await this.storage.readImage(
      image.storageKey,
    );

    return {
      buffer,
      mimeType: image.mimeType,
    };
  }

  // UPDATE - Change primary image
  async updateImage(
    reportId: string,
    imageId: string,
    actorUserId: string,
    input: UpdateReportImageDto,
  ): Promise<ReportImageMetadata> {
    this.validateIds(reportId, actorUserId);

    if (!isUUID(imageId)) {
      throw new BadRequestException(
        "Invalid image UUID",
      );
    }

    if (input.isPrimary !== true) {
      throw new BadRequestException(
        "isPrimary must be true",
      );
    }

    return this.reportRepository.manager.transaction(
      async (manager) => {
        await this.requireOpenReport(
          manager,
          reportId,
          actorUserId,
        );

        const imageRepository =
          manager.getRepository(ReportImage);

        const image = await imageRepository.findOne({
          where: {
            id: imageId,
            report: {
              id: reportId,
            },
          },
        });

        if (!image) {
          throw new NotFoundException(
            "Image not found",
          );
        }

        // Already primary
        if (image.isPrimary) {
          return this.toMetadata(
            image,
            reportId,
          );
        }

        // Remove previous primary
        await imageRepository.update(
          {
            report: {
              id: reportId,
            },
            isPrimary: true,
          },
          {
            isPrimary: false,
          },
        );

        // Set new primary
        image.isPrimary = true;

        const updatedImage =
          await imageRepository.save(image);

        return this.toMetadata(
          updatedImage,
          reportId,
        );
      },
    );
  }

  // DELETE - Delete individual image
  async deleteImage(
    reportId: string,
    imageId: string,
    actorUserId: string,
  ): Promise<void> {
    this.validateIds(reportId, actorUserId);

    if (!isUUID(imageId)) {
      throw new BadRequestException(
        "Invalid image UUID",
      );
    }

    const storageKey =
      await this.reportRepository.manager.transaction(
        async (manager) => {
          await this.requireOpenReport(
            manager,
            reportId,
            actorUserId,
          );

          const imageRepository =
            manager.getRepository(ReportImage);

          const image = await imageRepository.findOne({
            where: {
              id: imageId,
              report: {
                id: reportId,
              },
            },
          });

          if (!image) {
            throw new NotFoundException(
              "Image not found",
            );
          }

          // Delete image from database
          await imageRepository.delete(imageId);

          // Assign another primary image
          if (image.isPrimary) {
            const nextImage =
              await imageRepository.findOne({
                where: {
                  report: {
                    id: reportId,
                  },
                },
                order: {
                  createdAt: "ASC",
                  id: "ASC",
                },
              });

            if (nextImage) {
              nextImage.isPrimary = true;

              await imageRepository.save(nextImage);
            }
          }

          return image.storageKey;
        },
      );

    // Delete physical file after transaction
    try {
      await this.storage.deleteImage(storageKey);
    } catch (error: unknown) {
      this.logger.error(
        `Failed to delete image: ${storageKey}`,
        error instanceof Error
          ? error.stack
          : String(error),
      );
    }
  }
}