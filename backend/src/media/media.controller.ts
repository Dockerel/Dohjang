import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { AuthUser } from '../common/types/auth-user.type';
import {
  BatchDownloadUrlsDto,
  CompleteMediaDto,
  ListGroupMediaQueryDto,
  PresignMediaDto,
} from './dto/media.dto';
import { MediaService } from './media.service';

@ApiTags('media')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller()
export class MediaController {
  constructor(private readonly mediaService: MediaService) {}

  @Post('media/presign')
  @ApiOperation({ summary: '사진/영상 직접 업로드용 S3 Presigned PUT URL 발급' })
  presignUploads(@CurrentUser() user: AuthUser, @Body() dto: PresignMediaDto) {
    return this.mediaService.presignUploads(user.id, dto);
  }

  @Post('media/complete')
  @ApiOperation({ summary: '업로드 완료 확정 및 EXIF 위치·메타데이터 저장' })
  completeUploads(
    @CurrentUser() user: AuthUser,
    @Body() dto: CompleteMediaDto,
  ) {
    return this.mediaService.completeUploads(user.id, dto);
  }

  @Get('groups/:groupId/media')
  @ApiOperation({ summary: '그룹 멤버별 디렉터리 사진·영상 목록 조회 (지도 화면 없음)' })
  listGroupMedia(
    @CurrentUser() user: AuthUser,
    @Param('groupId', ParseUUIDPipe) groupId: string,
    @Query() query: ListGroupMediaQueryDto,
  ) {
    return this.mediaService.listGroupMedia(user.id, groupId, query);
  }

  @Post('groups/:groupId/media/download-urls')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: '선택한 사진·영상 원본 일괄 다운로드 URL 발급' })
  getBatchDownloadUrls(
    @CurrentUser() user: AuthUser,
    @Param('groupId', ParseUUIDPipe) groupId: string,
    @Body() dto: BatchDownloadUrlsDto,
  ) {
    return this.mediaService.getBatchDownloadUrls(user.id, groupId, dto);
  }

  @Delete('media/:mediaId')
  @ApiOperation({ summary: '미디어 삭제' })
  deleteMedia(
    @CurrentUser() user: AuthUser,
    @Param('mediaId', ParseUUIDPipe) mediaId: string,
  ) {
    return this.mediaService.deleteMedia(user.id, mediaId);
  }
}
