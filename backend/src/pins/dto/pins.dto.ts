import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsDateString,
  IsEnum,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export const MAX_PIN_PHOTOS = 5;

export enum PinScope {
  ALL = 'ALL',
  MINE = 'MINE',
  GROUP = 'GROUP',
}

export class CreatePinDto {
  @ApiProperty({ example: 35.6595 })
  @IsNumber()
  @Min(-90)
  @Max(90)
  latitude: number;

  @ApiProperty({ example: 139.7004 })
  @IsNumber()
  @Min(-180)
  @Max(180)
  longitude: number;

  @ApiProperty({ example: '시부야 스카이 야경 최고!', maxLength: 300 })
  @IsString()
  @IsNotEmpty()
  @MaxLength(300)
  description: string;

  @ApiPropertyOptional({ description: '공유할 여행 그룹 ID (선택)' })
  @IsOptional()
  @IsUUID()
  groupId?: string;

  @ApiPropertyOptional({ description: '방문 일시 (EXIF 촬영일시 등)' })
  @IsOptional()
  @IsDateString()
  visitedAt?: string;

  @ApiProperty({
    type: [String],
    description: '핀에 연결할 사진 mediaId 목록 (최소 1장 ~ 최대 5장)',
    minItems: 1,
    maxItems: MAX_PIN_PHOTOS,
  })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(MAX_PIN_PHOTOS)
  @ArrayUnique()
  @IsUUID('4', { each: true })
  mediaIds: string[];
}

export class UpdatePinDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(-90)
  @Max(90)
  latitude?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(-180)
  @Max(180)
  longitude?: number;

  @ApiPropertyOptional({ maxLength: 300 })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(300)
  description?: string;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsUUID()
  groupId?: string | null;

  @ApiPropertyOptional({ type: [String], minItems: 1, maxItems: MAX_PIN_PHOTOS })
  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(MAX_PIN_PHOTOS)
  @ArrayUnique()
  @IsUUID('4', { each: true })
  mediaIds?: string[];
}

export class QueryPinsDto {
  @ApiPropertyOptional({ enum: PinScope, default: PinScope.ALL })
  @IsOptional()
  @IsEnum(PinScope)
  scope?: PinScope;

  @ApiPropertyOptional({ description: 'scope=GROUP일 때 필수' })
  @IsOptional()
  @IsUUID()
  groupId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(-90)
  @Max(90)
  minLat?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(-90)
  @Max(90)
  maxLat?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(-180)
  @Max(180)
  minLng?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(-180)
  @Max(180)
  maxLng?: number;
}
