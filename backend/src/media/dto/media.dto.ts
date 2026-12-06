import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { MediaType } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsEnum,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

export const ALLOWED_MEDIA_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
  'video/mp4',
  'video/quicktime',
] as const;

export class PresignFileRequestDto {
  @ApiProperty({ example: 'IMG_1024.jpg' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  filename: string;

  @ApiProperty({ enum: ALLOWED_MEDIA_MIME_TYPES, example: 'image/jpeg' })
  @IsString()
  @IsIn(ALLOWED_MEDIA_MIME_TYPES)
  mimeType: string;

  @ApiProperty({ example: 2450000 })
  @IsInt()
  @Min(1)
  @Max(500 * 1024 * 1024)
  sizeBytes: number;

  @ApiPropertyOptional({ description: '클라이언트 썸네일 업로드 URL도 함께 발급할지 여부' })
  @IsOptional()
  @IsBoolean()
  includeThumbnail?: boolean;
}

export class PresignMediaDto {
  @ApiPropertyOptional({ description: '소속 여행 그룹 ID (선택)' })
  @IsOptional()
  @IsUUID()
  groupId?: string;

  @ApiProperty({ type: [PresignFileRequestDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => PresignFileRequestDto)
  files: PresignFileRequestDto[];
}

export class CompleteMediaItemDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(512)
  originalKey: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(512)
  thumbnailKey?: string;

  @ApiProperty({ enum: MediaType })
  @IsEnum(MediaType)
  mediaType: MediaType;

  @ApiProperty({ enum: ALLOWED_MEDIA_MIME_TYPES })
  @IsString()
  @IsIn(ALLOWED_MEDIA_MIME_TYPES)
  mimeType: string;

  @ApiProperty()
  @IsInt()
  @Min(1)
  sizeBytes: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1)
  width?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1)
  height?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  durationSec?: number;

  @ApiPropertyOptional({ description: 'EXIF에서 자동 추출된 위도' })
  @IsOptional()
  @IsNumber()
  @Min(-90)
  @Max(90)
  latitude?: number;

  @ApiPropertyOptional({ description: 'EXIF에서 자동 추출된 경도' })
  @IsOptional()
  @IsNumber()
  @Min(-180)
  @Max(180)
  longitude?: number;

  @ApiPropertyOptional({ description: 'EXIF에서 자동 추출된 촬영일시' })
  @IsOptional()
  @IsDateString()
  takenAt?: string;
}

export class CompleteMediaDto {
  @ApiPropertyOptional({ description: '공유할 여행 그룹 ID (선택)' })
  @IsOptional()
  @IsUUID()
  groupId?: string;

  @ApiProperty({ type: [CompleteMediaItemDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => CompleteMediaItemDto)
  items: CompleteMediaItemDto[];
}

export class ListGroupMediaQueryDto {
  @ApiPropertyOptional({ description: '특정 멤버 디렉터리 필터 (uploaderId)' })
  @IsOptional()
  @IsUUID()
  uploaderId?: string;

  @ApiPropertyOptional({ enum: MediaType })
  @IsOptional()
  @IsEnum(MediaType)
  mediaType?: MediaType;

  @ApiPropertyOptional({ description: '커서 기반 페이징용 마지막 mediaId' })
  @IsOptional()
  @IsUUID()
  cursor?: string;

  @ApiPropertyOptional({ default: 30, minimum: 1, maximum: 100 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;
}

export class BatchDownloadUrlsDto {
  @ApiProperty({ type: [String] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(50)
  @IsUUID('4', { each: true })
  mediaIds: string[];
}
