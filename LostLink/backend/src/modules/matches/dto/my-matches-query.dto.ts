import { ApiPropertyOptional, PickType } from "@nestjs/swagger";
import { IsEnum, IsOptional, IsUUID } from "class-validator";
import { MatchStatus } from "../entities/match.entity";
import { ListMatchesQueryDto } from "./list-matches-query.dto";

export class MyMatchesQueryDto extends PickType(ListMatchesQueryDto, [
  "page",
  "limit",
] as const) {
  @ApiPropertyOptional({
    enum: MatchStatus,
    description: "Omit for all statuses. Use PENDING for the dashboard.",
  })
  @IsOptional()
  @IsEnum(MatchStatus)
  status?: MatchStatus;

  @ApiPropertyOptional({
    format: "uuid",
    description: "Restrict the current user's list to one match.",
  })
  @IsOptional()
  @IsUUID()
  matchId?: string;
}
