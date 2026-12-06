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
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { AuthUser } from '../common/types/auth-user.type';
import { CreateGroupDto, CreateInviteDto } from './dto/groups.dto';
import { GroupsService } from './groups.service';

@ApiTags('groups')
@Controller()
export class GroupsController {
  constructor(private readonly groupsService: GroupsService) {}

  @Post('groups')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: '여행 그룹 생성 (여행 전 미리 생성 가능)' })
  createGroup(@CurrentUser() user: AuthUser, @Body() dto: CreateGroupDto) {
    return this.groupsService.createGroup(user.id, dto);
  }

  @Get('groups')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: '내가 가입한 여행 그룹 목록 조회' })
  listMyGroups(@CurrentUser() user: AuthUser) {
    return this.groupsService.listMyGroups(user.id);
  }

  @Get('groups/:groupId')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: '그룹 상세 및 멤버별 사진 디렉터리 요약 조회' })
  getGroupDetail(
    @CurrentUser() user: AuthUser,
    @Param('groupId', ParseUUIDPipe) groupId: string,
  ) {
    return this.groupsService.getGroupDetail(user.id, groupId);
  }

  @Post('groups/:groupId/invites')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: '그룹 초대 링크 발급' })
  createInvite(
    @CurrentUser() user: AuthUser,
    @Param('groupId', ParseUUIDPipe) groupId: string,
    @Body() dto: CreateInviteDto,
  ) {
    return this.groupsService.createInvite(user.id, groupId, dto);
  }

  @Get('invites/:token')
  @ApiOperation({ summary: '초대 링크 미리보기 (비로그인 접근 가능)' })
  previewInvite(@Param('token') token: string) {
    return this.groupsService.previewInvite(token);
  }

  @Post('invites/:token/join')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: '초대 링크로 여행 그룹 가입' })
  joinByInvite(@CurrentUser() user: AuthUser, @Param('token') token: string) {
    return this.groupsService.joinByInvite(user.id, token);
  }

  @Delete('groups/:groupId/members/me')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: '여행 그룹 나가기' })
  leaveGroup(
    @CurrentUser() user: AuthUser,
    @Param('groupId', ParseUUIDPipe) groupId: string,
  ) {
    return this.groupsService.leaveGroup(user.id, groupId);
  }
}
