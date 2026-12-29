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
  Query,
  Req,
  UnauthorizedException,
  UseGuards,
} from "@nestjs/common";

import { AuthGuard } from
  "@nestjs/passport";

import {
  ApiBearerAuth,
  ApiOperation,
  ApiParam,
  ApiResponse,
  ApiTags,
} from "@nestjs/swagger";

import { isUUID } from "class-validator";
import type { Request } from "express";

import {
  ChangeReportStatusDto,
  MyReportsQueryDto,
} from "./dto/manage-reports.dto";

import {
  ReportManagementService,
} from "./report-management.service";

type VerifiedManagementRequest = Request & {
  user?: {
    id?: string;
  };
};

@ApiTags("My Reports")
@ApiBearerAuth()
@Controller("my-reports")
@UseGuards(AuthGuard("jwt"))
export class ReportManagementController {
  constructor(
    private readonly service:
      ReportManagementService,
  ) {}

  private actor(
    request: VerifiedManagementRequest,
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

  @Get()
  @ApiOperation({
    summary:
      "List my reports with area names and match counts",
    description: "Counts include active participants only. Rejected matches are excluded. " +
      "RECOVERED maps to RESOLVED and CLOSED maps to CANCELLED.",
  })
  @ApiResponse({
    status: 200,
    description: "Owned reports with pagination after filtering",
    schema: {
      example: {
        reports: [{
          id: "66ac902d-4c12-4b6d-99f0-d8129af0a73d",
          categoryId: "f929fd88-244b-430d-a9f9-63aab5eca740",
          reportType: "LOST", title: "Lost keys", eventDate: "2026-12-25",
          status: "OPEN", areaNames: ["Banani", "Mirpur"],
          matchSummary: { pending: 1, confirmed: 0 },
          createdAt: "2026-12-26T12:00:00.000Z", updatedAt: "2026-12-26T12:00:00.000Z",
        }],
        total: 1, page: 1, limit: 20,
      },
    },
  })
  listMine(
    @Req() request: VerifiedManagementRequest,
    @Query() query: MyReportsQueryDto,
  ) {
    return this.service.listMine(
      this.actor(request),
      query,
    );
  }

  @Get("summary")
  @ApiOperation({
    summary: "Count my reports by status",
  })
  summary(
    @Req() request: VerifiedManagementRequest,
  ) {
    return this.service.summary(
      this.actor(request),
    );
  }

  @Patch(":reportId/status")
  @ApiParam({
    name: "reportId",
    description: "Report UUID",
  })
  @ApiOperation({
    summary:
      "Cancel or manually resolve my OPEN report",
  })
  changeStatus(
    @Req() request: VerifiedManagementRequest,
    @Param(
      "reportId",
      new ParseUUIDPipe(),
    )
    reportId: string,
    @Body() body: ChangeReportStatusDto,
  ) {
    return this.service.changeStatus(
      reportId,
      this.actor(request),
      body.status,
    );
  }

  // Delete own report
  @Delete(":reportId")
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiParam({
    name: "reportId",
    description: "Report UUID",
  })
  @ApiOperation({
    summary: "Delete my own report",
  })
  @ApiResponse({
    status: 204,
    description: "Report deleted successfully",
  })
  @ApiResponse({
    status: 400,
    description: "Invalid report ID",
  })
  @ApiResponse({
    status: 401,
    description: "Unauthorized",
  })
  @ApiResponse({
    status: 403,
    description: "You cannot delete this report",
  })
  @ApiResponse({
    status: 404,
    description: "Report not found",
  })
  @ApiResponse({
    status: 409,
    description: "Report has related matches",
  })
  async deleteReport(
    @Req() request: VerifiedManagementRequest,
    @Param(
      "reportId",
      new ParseUUIDPipe(),
    )
    reportId: string,
  ): Promise<void> {
    await this.service.deleteReport(
      reportId,
      this.actor(request),
    );
  }
}