import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { AuthUser } from '../common/types/auth-user.type';
import { CreatePinDto, QueryPinsDto, UpdatePinDto } from './dto/pins.dto';
import { PinsService } from './pins.service';

@ApiTags('pins')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('pins')
export class PinsController {
  constructor(private readonly pinsService: PinsService) {}

  @Post()
  @ApiOperation({ summary: '세계지도 핀 생성 (위치 + 간단한 설명 + 사진 최대 5장)' })
  createPin(@CurrentUser() user: AuthUser, @Body() dto: CreatePinDto) {
    return this.pinsService.createPin(user.id, dto);
  }

  @Get()
  @ApiOperation({ summary: '세계지도 핀 목록 조회 (전체 / 내 핀 / 특정 그룹 공유 핀)' })
  listPins(@CurrentUser() user: AuthUser, @Query() query: QueryPinsDto) {
    return this.pinsService.listPins(user.id, query);
  }

  @Get(':pinId')
  @ApiOperation({ summary: '핀 상세 조회 (설명 + 최대 5장 사진)' })
  getPinDetail(
    @CurrentUser() user: AuthUser,
    @Param('pinId', ParseUUIDPipe) pinId: string,
  ) {
    return this.pinsService.getPinDetail(user.id, pinId);
  }

  @Patch(':pinId')
  @ApiOperation({ summary: '핀 수정' })
  updatePin(
    @CurrentUser() user: AuthUser,
    @Param('pinId', ParseUUIDPipe) pinId: string,
    @Body() dto: UpdatePinDto,
  ) {
    return this.pinsService.updatePin(user.id, pinId, dto);
  }

  @Delete(':pinId')
  @ApiOperation({ summary: '핀 삭제' })
  deletePin(
    @CurrentUser() user: AuthUser,
    @Param('pinId', ParseUUIDPipe) pinId: string,
  ) {
    return this.pinsService.deletePin(user.id, pinId);
  }
}
