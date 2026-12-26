import { Transform, Type } from "class-transformer";

import {
  IsBoolean,
  IsInt,
  IsOptional,
  Equals,
  Min,
  Max,
} from "class-validator";

import {
  ApiProperty,
  ApiPropertyOptional,
} from "@nestjs/swagger";

// Create Report Image
export class CreateReportImageDto {
  @ApiPropertyOptional({
    example: false,
    default: false,
  })
  @IsOptional()
  @Transform(({ value }) => {
    if (value === "true") return true;
    if (value === "false") return false;
    return value;
  })
  @IsBoolean()
  isPrimary?: boolean = false;
}

// Update Report Image
export class UpdateReportImageDto {
  @ApiProperty({
    example: true,
    description: "Set this image as primary",
  })
  @IsBoolean()
  @Equals(true)
  isPrimary!: boolean;
}

// Report Image Pagination
export class ReportImagesQueryDto {
  @ApiPropertyOptional({
    example: 1,
    default: 1,
    minimum: 1,
  })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page: number = 1;

  @ApiPropertyOptional({
    example: 10,
    default: 10,
    minimum: 1,
    maximum: 50,
  })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  limit: number = 10;
}