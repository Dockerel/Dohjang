import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { GroupRole, MediaType, Prisma } from '@prisma/client';
import { GroupsService } from '../groups/groups.service';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';
import {
  CreatePinDto,
  MAX_PIN_PHOTOS,
  PinScope,
  QueryPinsDto,
  UpdatePinDto,
} from './dto/pins.dto';

@Injectable()
export class PinsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly groupsService: GroupsService,
  ) {}

  async createPin(userId: string, dto: CreatePinDto) {
    if (dto.mediaIds.length === 0 || dto.mediaIds.length > MAX_PIN_PHOTOS) {
      throw new BadRequestException(
        `A pin must have between 1 and ${MAX_PIN_PHOTOS} photos`,
      );
    }

    if (dto.groupId) {
      await this.groupsService.assertMembership(userId, dto.groupId);
    }

    const mediaItems = await this.validatePinPhotos(
      userId,
      dto.mediaIds,
      dto.groupId ?? null,
    );

    const pin = await this.prisma.$transaction(async (tx) => {
      if (dto.groupId) {
        const unlinkedOwnedIds = mediaItems
          .filter((m) => m.uploaderId === userId && m.groupId === null)
          .map((m) => m.id);
        if (unlinkedOwnedIds.length > 0) {
          await tx.mediaItem.updateMany({
            where: { id: { in: unlinkedOwnedIds } },
            data: { groupId: dto.groupId },
          });
        }
      }

      return tx.pin.create({
        data: {
          authorId: userId,
          groupId: dto.groupId ?? null,
          latitude: dto.latitude,
          longitude: dto.longitude,
          description: dto.description.trim(),
          visitedAt: dto.visitedAt ? new Date(dto.visitedAt) : null,
          photos: {
            create: dto.mediaIds.map((mediaItemId, index) => ({
              mediaItemId,
              sortOrder: index,
            })),
          },
        },
        include: this.pinDetailInclude(),
      });
    });

    return this.serializePinDetail(pin);
  }

  async listPins(userId: string, query: QueryPinsDto) {
    const scope = query.scope ?? PinScope.ALL;
    const where: Prisma.PinWhereInput = {};

    if (scope === PinScope.GROUP) {
      if (!query.groupId) {
        throw new BadRequestException('groupId is required when scope is GROUP');
      }
      await this.groupsService.assertMembership(userId, query.groupId);
      where.groupId = query.groupId;
    } else if (scope === PinScope.MINE) {
      where.authorId = userId;
      if (query.groupId) {
        await this.groupsService.assertMembership(userId, query.groupId);
        where.groupId = query.groupId;
      }
    } else {
      const memberships = await this.prisma.groupMember.findMany({
        where: { userId },
        select: { groupId: true },
      });
      const myGroupIds = memberships.map((m) => m.groupId);
      where.OR = [
        { authorId: userId },
        ...(myGroupIds.length > 0 ? [{ groupId: { in: myGroupIds } }] : []),
      ];
    }

    if (
      query.minLat !== undefined &&
      query.maxLat !== undefined &&
      query.minLng !== undefined &&
      query.maxLng !== undefined
    ) {
      where.latitude = { gte: query.minLat, lte: query.maxLat };
      where.longitude = { gte: query.minLng, lte: query.maxLng };
    }

    const pins = await this.prisma.pin.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: 500,
      include: {
        author: { select: { id: true, nickname: true, avatarUrl: true } },
        group: { select: { id: true, name: true } },
        photos: {
          orderBy: { sortOrder: 'asc' },
          include: {
            mediaItem: {
              select: {
                id: true,
                originalKey: true,
                thumbnailKey: true,
              },
            },
          },
        },
      },
    });

    const items = await Promise.all(
      pins.map(async (pin) => {
        const firstPhoto = pin.photos[0]?.mediaItem;
        const coverThumbnailUrl = firstPhoto
          ? await this.storage.createPresignedDownloadUrl(
              firstPhoto.thumbnailKey ?? firstPhoto.originalKey,
            )
          : null;

        return {
          id: pin.id,
          latitude: pin.latitude,
          longitude: pin.longitude,
          description: pin.description,
          visitedAt: pin.visitedAt,
          createdAt: pin.createdAt,
          photoCount: pin.photos.length,
          coverThumbnailUrl,
          author: pin.author,
          group: pin.group,
        };
      }),
    );

    return { items };
  }

  async getPinDetail(userId: string, pinId: string) {
    const pin = await this.prisma.pin.findUnique({
      where: { id: pinId },
      include: this.pinDetailInclude(),
    });
    if (!pin) throw new NotFoundException('Pin not found');

    await this.assertPinReadable(userId, pin.authorId, pin.groupId);
    return this.serializePinDetail(pin);
  }

  async updatePin(userId: string, pinId: string, dto: UpdatePinDto) {
    const existing = await this.prisma.pin.findUnique({
      where: { id: pinId },
    });
    if (!existing) throw new NotFoundException('Pin not found');
    if (existing.authorId !== userId) {
      throw new ForbiddenException('Only the pin author can edit this pin');
    }

    const targetGroupId =
      dto.groupId !== undefined ? dto.groupId : existing.groupId;
    if (targetGroupId) {
      await this.groupsService.assertMembership(userId, targetGroupId);
    }

    if (dto.mediaIds) {
      if (dto.mediaIds.length === 0 || dto.mediaIds.length > MAX_PIN_PHOTOS) {
        throw new BadRequestException(
          `A pin must have between 1 and ${MAX_PIN_PHOTOS} photos`,
        );
      }
      await this.validatePinPhotos(userId, dto.mediaIds, targetGroupId);
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      if (dto.mediaIds) {
        await tx.pinPhoto.deleteMany({ where: { pinId } });
      }
      return tx.pin.update({
        where: { id: pinId },
        data: {
          ...(dto.latitude !== undefined ? { latitude: dto.latitude } : {}),
          ...(dto.longitude !== undefined ? { longitude: dto.longitude } : {}),
          ...(dto.description !== undefined
            ? { description: dto.description.trim() }
            : {}),
          ...(dto.groupId !== undefined ? { groupId: dto.groupId } : {}),
          ...(dto.mediaIds
            ? {
                photos: {
                  create: dto.mediaIds.map((mediaItemId, index) => ({
                    mediaItemId,
                    sortOrder: index,
                  })),
                },
              }
            : {}),
        },
        include: this.pinDetailInclude(),
      });
    });

    return this.serializePinDetail(updated);
  }

  async deletePin(userId: string, pinId: string) {
    const existing = await this.prisma.pin.findUnique({
      where: { id: pinId },
    });
    if (!existing) throw new NotFoundException('Pin not found');

    let canDelete = existing.authorId === userId;
    if (!canDelete && existing.groupId) {
      const membership = await this.prisma.groupMember.findUnique({
        where: { groupId_userId: { groupId: existing.groupId, userId } },
      });
      if (membership?.role === GroupRole.OWNER) {
        canDelete = true;
      }
    }

    if (!canDelete) {
      throw new ForbiddenException('Not authorized to delete this pin');
    }

    await this.prisma.pin.delete({ where: { id: pinId } });
    return { deleted: true, pinId };
  }

  private async validatePinPhotos(
    userId: string,
    mediaIds: string[],
    targetGroupId: string | null,
  ) {
    const items = await this.prisma.mediaItem.findMany({
      where: { id: { in: mediaIds } },
    });
    if (items.length !== mediaIds.length) {
      throw new BadRequestException('One or more mediaIds do not exist');
    }

    for (const item of items) {
      if (item.mediaType !== MediaType.PHOTO) {
        throw new BadRequestException('Pins can only attach PHOTO media items');
      }
      const isOwner = item.uploaderId === userId;
      const inSameTargetGroup =
        targetGroupId !== null && item.groupId === targetGroupId;
      if (!isOwner && !inSameTargetGroup) {
        throw new ForbiddenException(
          `Not authorized to attach media ${item.id} to this pin`,
        );
      }
    }

    return items;
  }

  private async assertPinReadable(
    userId: string,
    authorId: string,
    groupId: string | null,
  ) {
    if (authorId === userId) return;
    if (groupId) {
      await this.groupsService.assertMembership(userId, groupId);
      return;
    }
    throw new ForbiddenException('You do not have access to this pin');
  }

  private pinDetailInclude() {
    return {
      author: { select: { id: true, nickname: true, avatarUrl: true } },
      group: { select: { id: true, name: true } },
      photos: {
        orderBy: { sortOrder: 'asc' as const },
        include: {
          mediaItem: true,
        },
      },
    };
  }

  private async serializePinDetail(
    pin: Prisma.PinGetPayload<{
      include: {
        author: { select: { id: true; nickname: true; avatarUrl: true } };
        group: { select: { id: true; name: true } };
        photos: { include: { mediaItem: true } };
      };
    }>,
  ) {
    const photos = await Promise.all(
      pin.photos.map(async (p) => {
        const [thumbnailUrl, originalUrl] = await Promise.all([
          this.storage.createPresignedDownloadUrl(
            p.mediaItem.thumbnailKey ?? p.mediaItem.originalKey,
          ),
          this.storage.createPresignedDownloadUrl(p.mediaItem.originalKey),
        ]);
        return {
          mediaId: p.mediaItem.id,
          sortOrder: p.sortOrder,
          thumbnailUrl,
          originalUrl,
          latitude: p.mediaItem.latitude,
          longitude: p.mediaItem.longitude,
          takenAt: p.mediaItem.takenAt,
        };
      }),
    );

    return {
      id: pin.id,
      latitude: pin.latitude,
      longitude: pin.longitude,
      description: pin.description,
      visitedAt: pin.visitedAt,
      createdAt: pin.createdAt,
      updatedAt: pin.updatedAt,
      author: pin.author,
      group: pin.group,
      photos,
    };
  }
}
