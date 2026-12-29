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
import { ReportImage } from "./entities/report-image.entity";
import { PrivateImageStorageService } from "../media/private-image-storage.service";

import {
  Repository,
} from "typeorm";

import {
  Match,
  MatchStatus,
} from "../matches/entities/match.entity";

import { User } from
  "../users/entities/user.entity";

import {
  Report,
  ReportStatus,
  ReportType,
} from "./entities/report.entity";

import {
  MyReportsQueryDto,
} from "./dto/manage-reports.dto";

export interface MyReportItem {
  id: string;
  categoryId: string;
  reportType: ReportType;
  title: string;
  eventDate: string;
  status: ReportStatus;
  createdAt: Date;
  updatedAt: Date;
}

export interface MyReportListItem extends MyReportItem {
  areaNames: string[];
  matchSummary: { pending: number; confirmed: number };
}

export interface MyReportsResult {
  reports: MyReportListItem[];
  total: number;
  page: number;
  limit: number;
}

export interface ReportSummaryResult {
  total: number;
  open: number;
  resolved: number;
  cancelled: number;
}

@Injectable()
export class ReportManagementService {
   private readonly logger = new Logger(
    ReportManagementService.name,
  );

  constructor(
    @InjectRepository(Report)
    private readonly reportRepository:
      Repository<Report>,

    @InjectRepository(User)
    private readonly userRepository:
      Repository<User>,

    private readonly storage: PrivateImageStorageService =
      new PrivateImageStorageService(),
  ) {}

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

  private async requireActiveUser(
    userId: string,
  ): Promise<void> {
    this.validateId(userId);

    const user =
      await this.userRepository.findOne({
        where: {
          id: userId,
          isActive: true,
        },
      });

    if (!user) {
      throw new ForbiddenException(
        "Active user required",
      );
    }
  }

  private toItem(
    report: Report,
  ): MyReportItem {
    return {
      id: report.id,
      categoryId: report.category.id,
      reportType: report.reportType,
      title: report.title,
      eventDate: report.eventDate,
      status: report.status,
      createdAt: report.createdAt,
      updatedAt: report.updatedAt,
    };
  }

  // Return only reports owned by the current user.
  async listMine(
    actorUserId: string,
    query: MyReportsQueryDto,
  ): Promise<MyReportsResult> {
    await this.requireActiveUser(actorUserId);

    // Scalar subqueries keep one row per report even with several areas
    // and matches. Use the same active-participant rule as /matches/mine.
    const visibleMatches = `
      FROM matches m
      JOIN reports other_report ON other_report.id = CASE
        WHEN m.lost_report_id = r.id THEN m.found_report_id
        ELSE m.lost_report_id END
      JOIN users other_owner ON other_owner.id = other_report.user_id
      WHERE (m.lost_report_id = r.id OR m.found_report_id = r.id)
        AND other_owner.is_active = TRUE`;
    const pending = visibleMatches + " AND m.status = :pending";
    const list = this.reportRepository.createQueryBuilder("r")
      .innerJoin("r.user", "owner")
      .where("owner.id = :actorUserId AND owner.isActive = TRUE", { actorUserId })
      .setParameters({ pending: MatchStatus.PENDING, confirmed: MatchStatus.CONFIRMED });

    if (query.type) list.andWhere("r.reportType = :type", { type: query.type });
    if (query.status) list.andWhere("r.status = :status", { status: query.status });

    if (query.view === "OPEN" || query.view === "POTENTIAL_MATCH") {
      list.andWhere("r.status = :open", { open: ReportStatus.OPEN });
      const exists = `EXISTS (SELECT 1 ${pending})`;
      list.andWhere(query.view === "OPEN" ? "NOT " + exists : exists);
    } else if (query.view) {
      list.andWhere("r.status = :terminal", {
        terminal: query.view === "RECOVERED" ? ReportStatus.RESOLVED : ReportStatus.CANCELLED,
      });
    }

    const total = await list.getCount();
    const rows = await list
      .select("r.id", "id")
      .addSelect("r.category_id", "categoryId")
      .addSelect("r.reportType", "reportType")
      .addSelect("r.title", "title")
      .addSelect("to_char(r.eventDate, 'YYYY-MM-DD')", "eventDate")
      .addSelect("r.status", "status")
      .addSelect("r.createdAt", "createdAt")
      .addSelect("r.updatedAt", "updatedAt")
      .addSelect(`ARRAY(SELECT a.area_name FROM report_areas a
        WHERE a.report_id = r.id ORDER BY a.created_at, a.id)`, "areaNames")
      .addSelect(`(SELECT count(*)::int ${pending})`, "pendingCount")
      .addSelect(`(SELECT count(*)::int ${visibleMatches}
        AND m.status = :confirmed)`, "confirmedCount")
      .orderBy("r.createdAt", "DESC")
      .addOrderBy("r.id", "DESC")
      .offset((query.page - 1) * query.limit)
      .limit(query.limit)
      .getRawMany<MyReportItem & {
        areaNames: string[];
        pendingCount: number;
        confirmedCount: number;
      }>();

    return {
      reports: rows.map(({ pendingCount, confirmedCount, ...report }) => ({
        ...report,
        matchSummary: { pending: pendingCount, confirmed: confirmedCount },
      })),
      total,
      page: query.page,
      limit: query.limit,
    };
  }

  // Counts only the actor's own reports.
  async summary(
    actorUserId: string,
  ): Promise<ReportSummaryResult> {
    await this.requireActiveUser(actorUserId);

    const rows =
      await this.reportRepository
        .createQueryBuilder("report")
        .select(
          "report.status",
          "status",
        )
        .addSelect(
          "COUNT(report.id)",
          "count",
        )
        .where(
          "report.user_id = :actorUserId",
          { actorUserId },
        )
        .groupBy("report.status")
        .getRawMany<{
          status: ReportStatus;
          count: string;
        }>();

    const counts: Record<
      ReportStatus,
      number
    > = {
      [ReportStatus.OPEN]: 0,
      [ReportStatus.RESOLVED]: 0,
      [ReportStatus.CANCELLED]: 0,
    };

    for (const row of rows) {
      if (row.status in counts) {
        counts[row.status] =
          Number(row.count);
      }
    }

    return {
      total:
        counts.OPEN +
        counts.RESOLVED +
        counts.CANCELLED,
      open: counts.OPEN,
      resolved: counts.RESOLVED,
      cancelled: counts.CANCELLED,
    };
  }

  // Owner-initiated cancellation or resolution.
  // Automatic resolution after match confirmation
  // belongs to the later JM-07 integration task.
  async changeStatus(
    reportId: string,
    actorUserId: string,
    targetStatus:
      | ReportStatus.CANCELLED
      | ReportStatus.RESOLVED,
  ): Promise<MyReportItem> {
    this.validateId(reportId);

    await this.requireActiveUser(
      actorUserId,
    );

    if (
      targetStatus !==
        ReportStatus.CANCELLED &&
      targetStatus !==
        ReportStatus.RESOLVED
    ) {
      throw new BadRequestException(
        "Status must be CANCELLED or RESOLVED",
      );
    }

    return this.reportRepository.manager.transaction(
      async (manager) => {
        // Lock report against concurrent
        // owner-initiated status changes.
        const report =
          await manager
            .getRepository(Report)
            .createQueryBuilder("report")
            .innerJoinAndSelect(
              "report.user",
              "owner",
            )
            .innerJoinAndSelect(
              "report.category",
              "category",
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

        if (
          report.user.id !== actorUserId
        ) {
          throw new ForbiddenException(
            "You do not own this report",
          );
        }

        if (!report.user.isActive) {
          throw new ForbiddenException(
            "Inactive user cannot manage reports",
          );
        }

        // Same status can be requested again.
        if (
          report.status === targetStatus
        ) {
          return this.toItem(report);
        }

        // No reopening or terminal-to-terminal
        // status changes.
        if (
          report.status !==
          ReportStatus.OPEN
        ) {
          throw new ConflictException(
            "Only OPEN reports can change status",
          );
        }

        // PENDING and CONFIRMED matches block
        // manual status changes.
        const blockingMatches =
          await manager
            .getRepository(Match)
            .createQueryBuilder("match")
            .where(
              `(match.lost_report_id = :reportId
                OR match.found_report_id = :reportId)`,
              { reportId },
            )
            .andWhere(
              "match.status IN (:...statuses)",
              {
                statuses: [
                  MatchStatus.PENDING,
                  MatchStatus.CONFIRMED,
                ],
              },
            )
            .getCount();

        if (blockingMatches > 0) {
          throw new ConflictException(
            "Report has an active match; resolve the match workflow first",
          );
        }

        report.status = targetStatus;

        const saved =
          await manager
            .getRepository(Report)
            .save(report);

        return this.toItem(saved);
      },
    );
  }

   // Delete own report with related images
  async deleteReport(
    reportId: string,
    actorUserId: string,
  ): Promise<void> {
    this.validateId(reportId);
    this.validateId(actorUserId);

    const images =
      await this.reportRepository.manager.transaction(
        async (manager) => {
          const reportRepository =
            manager.getRepository(Report);

          const report = await reportRepository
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
              "Inactive user cannot delete reports",
            );
          }

          // Check existing matches
          const hasMatch = await manager
            .getRepository(Match)
            .existsBy([
              { lostReport: { id: reportId } },
              { foundReport: { id: reportId } },
            ]);

          if (hasMatch) {
            throw new ConflictException(
              "Report has related matches",
            );
          }

          // Collect related image storage keys
          const reportImages = await manager
            .getRepository(ReportImage)
            .find({
              where: {
                report: { id: reportId },
              },
              select: {
                storageKey: true,
              },
            });

          // Delete report and related database records
          await reportRepository.delete(reportId);

          return reportImages;
        },
      );

    // Delete physical images after successful transaction
    for (const image of images) {
      try {
        await this.storage.deleteImage(
          image.storageKey,
        );
      } catch (error: unknown) {
        this.logger.error(
          `Failed to delete image: ${image.storageKey}`,
          error instanceof Error
            ? error.stack
            : String(error),
        );
      }
    }
  }
}