import {
  ForbiddenException,
  GoneException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { GroupRole } from '@prisma/client';
import { randomBytes } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { CreateGroupDto, CreateInviteDto } from './dto/groups.dto';

@Injectable()
export class GroupsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  async createGroup(userId: string, dto: CreateGroupDto) {
    const inviteToken = randomBytes(16).toString('base64url');
    const group = await this.prisma.tripGroup.create({
      data: {
        name: dto.name,
        description: dto.description,
        startDate: dto.startDate ? new Date(dto.startDate) : null,
        endDate: dto.endDate ? new Date(dto.endDate) : null,
        createdById: userId,
        members: {
          create: {
            userId,
            role: GroupRole.OWNER,
          },
        },
        invites: {
          create: {
            token: inviteToken,
          },
        },
      },
      include: {
        invites: {
          where: { isRevoked: false },
          take: 1,
          orderBy: { createdAt: 'desc' },
        },
      },
    });

    return {
      id: group.id,
      name: group.name,
      description: group.description,
      startDate: group.startDate,
      endDate: group.endDate,
      createdAt: group.createdAt,
      invite: this.formatInvite(group.invites[0].token, group.invites[0].expiresAt),
    };
  }

  async listMyGroups(userId: string) {
    const memberships = await this.prisma.groupMember.findMany({
      where: { userId },
      orderBy: { joinedAt: 'desc' },
      include: {
        group: {
          include: {
            _count: {
              select: {
                members: true,
                mediaItems: true,
                pins: true,
              },
            },
          },
        },
      },
    });

    return memberships.map((m) => ({
      id: m.group.id,
      name: m.group.name,
      description: m.group.description,
      startDate: m.group.startDate,
      endDate: m.group.endDate,
      role: m.role,
      joinedAt: m.joinedAt,
      memberCount: m.group._count.members,
      mediaCount: m.group._count.mediaItems,
      pinCount: m.group._count.pins,
    }));
  }

  async getGroupDetail(userId: string, groupId: string) {
    await this.assertMembership(userId, groupId);

    const group = await this.prisma.tripGroup.findUnique({
      where: { id: groupId },
      include: {
        members: {
          orderBy: { joinedAt: 'asc' },
          include: {
            user: {
              select: { id: true, nickname: true, avatarUrl: true },
            },
          },
        },
        invites: {
          where: { isRevoked: false },
          orderBy: { createdAt: 'desc' },
          take: 1,
        },
        _count: {
          select: {
            mediaItems: true,
            pins: true,
          },
        },
      },
    });

    if (!group) throw new NotFoundException('Group not found');

    const mediaCounts = await this.prisma.mediaItem.groupBy({
      by: ['uploaderId'],
      where: { groupId },
      _count: { _all: true },
    });
    const countMap = new Map(
      mediaCounts.map((row) => [row.uploaderId, row._count._all]),
    );

    const activeInvite = group.invites[0];

    return {
      id: group.id,
      name: group.name,
      description: group.description,
      startDate: group.startDate,
      endDate: group.endDate,
      totalMediaCount: group._count.mediaItems,
      totalPinCount: group._count.pins,
      invite: activeInvite
        ? this.formatInvite(activeInvite.token, activeInvite.expiresAt)
        : null,
      memberDirectories: group.members.map((m) => ({
        userId: m.user.id,
        nickname: m.user.nickname,
        avatarUrl: m.user.avatarUrl,
        role: m.role,
        joinedAt: m.joinedAt,
        mediaCount: countMap.get(m.user.id) ?? 0,
      })),
    };
  }

  async createInvite(userId: string, groupId: string, dto: CreateInviteDto) {
    await this.assertMembership(userId, groupId);

    const token = randomBytes(16).toString('base64url');
    const expiresAt = dto.expiresInHours
      ? new Date(Date.now() + dto.expiresInHours * 3600 * 1000)
      : null;

    await this.prisma.groupInvite.create({
      data: {
        groupId,
        token,
        expiresAt,
      },
    });

    return this.formatInvite(token, expiresAt);
  }

  async previewInvite(token: string) {
    const invite = await this.prisma.groupInvite.findUnique({
      where: { token },
      include: {
        group: {
          include: {
            _count: { select: { members: true, mediaItems: true, pins: true } },
          },
        },
      },
    });

    if (!invite || invite.isRevoked) {
      throw new NotFoundException('Invite link is invalid');
    }
    if (invite.expiresAt && invite.expiresAt < new Date()) {
      throw new GoneException('Invite link has expired');
    }

    return {
      token: invite.token,
      expiresAt: invite.expiresAt,
      group: {
        id: invite.group.id,
        name: invite.group.name,
        description: invite.group.description,
        startDate: invite.group.startDate,
        endDate: invite.group.endDate,
        memberCount: invite.group._count.members,
        mediaCount: invite.group._count.mediaItems,
        pinCount: invite.group._count.pins,
      },
    };
  }

  async joinByInvite(userId: string, token: string) {
    const invite = await this.prisma.groupInvite.findUnique({
      where: { token },
      include: { group: true },
    });

    if (!invite || invite.isRevoked) {
      throw new NotFoundException('Invite link is invalid');
    }
    if (invite.expiresAt && invite.expiresAt < new Date()) {
      throw new GoneException('Invite link has expired');
    }

    const existing = await this.prisma.groupMember.findUnique({
      where: {
        groupId_userId: {
          groupId: invite.groupId,
          userId,
        },
      },
    });

    if (!existing) {
      await this.prisma.groupMember.create({
        data: {
          groupId: invite.groupId,
          userId,
          role: GroupRole.MEMBER,
        },
      });
    }

    return {
      joined: true,
      alreadyMember: Boolean(existing),
      groupId: invite.groupId,
      groupName: invite.group.name,
    };
  }

  async leaveGroup(userId: string, groupId: string) {
    await this.assertMembership(userId, groupId);
    await this.prisma.groupMember.delete({
      where: { groupId_userId: { groupId, userId } },
    });
    return { left: true, groupId };
  }

  async assertMembership(userId: string, groupId: string) {
    const membership = await this.prisma.groupMember.findUnique({
      where: { groupId_userId: { groupId, userId } },
    });
    if (!membership) {
      throw new ForbiddenException('You are not a member of this group');
    }
    return membership;
  }

  private formatInvite(token: string, expiresAt: Date | null) {
    const scheme = this.config.get<string>('DEEP_LINK_SCHEME', 'dohjang');
    const baseUrl = this.config.get<string>('APP_BASE_URL', 'http://localhost:3000');
    return {
      token,
      expiresAt,
      deepLink: `${scheme}://invite/${token}`,
      webLink: `${baseUrl}/invites/${token}`,
    };
  }
}
