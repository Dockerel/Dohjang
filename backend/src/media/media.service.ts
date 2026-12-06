import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { GroupRole, MediaItem, MediaType } from '@prisma/client';
import { randomUUID } from 'crypto';
import * as path from 'path';
import sharp from 'sharp';
import { GroupsService } from '../groups/groups.service';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';
import {
  BatchDownloadUrlsDto,
  CompleteMediaDto,
  ListGroupMediaQueryDto,
  PresignMediaDto,
} from './dto/media.dto';

@Injectable()
export class MediaService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly groupsService: GroupsService,
  ) {}

  async presignUploads(userId: string, dto: PresignMediaDto) {
    if (dto.groupId) {
      await this.groupsService.assertMembership(userId, dto.groupId);
    }

    const prefix = dto.groupId
      ? `groups/${dto.groupId}/members/${userId}`
      : `users/${userId}/personal`;

    const uploads = await Promise.all(
      dto.files.map(async (file) => {
        const ext = this.sanitizeExtension(file.filename, file.mimeType);
        const mediaUuid = randomUUID();
        const originalKey = `${prefix}/${mediaUuid}${ext}`;
        const uploadUrl = await this.storage.createPresignedUploadUrl(
          originalKey,
          file.mimeType,
        );

        let thumbnailKey: string | null = null;
        let thumbnailUploadUrl: string | null = null;
        if (file.includeThumbnail) {
          thumbnailKey = `${prefix}/thumbs/${mediaUuid}.webp`;
          thumbnailUploadUrl = await this.storage.createPresignedUploadUrl(
            thumbnailKey,
            'image/webp',
          );
        }

        return {
          filename: file.filename,
          originalKey,
          uploadUrl,
          thumbnailKey,
          thumbnailUploadUrl,
        };
      }),
    );

    return { uploads };
  }

  async completeUploads(userId: string, dto: CompleteMediaDto) {
    if (dto.groupId) {
      await this.groupsService.assertMembership(userId, dto.groupId);
    }

    const expectedPrefix = dto.groupId
      ? `groups/${dto.groupId}/members/${userId}/`
      : `users/${userId}/personal/`;

    const createdItems: MediaItem[] = [];
    for (const item of dto.items) {
      if (!item.originalKey.startsWith(expectedPrefix)) {
        throw new BadRequestException(
          `Invalid storage key ownership for ${item.originalKey}`,
        );
      }

      const objectExists = await this.storage.exists(item.originalKey);
      if (!objectExists) {
        throw new BadRequestException(
          `Uploaded object not found in storage: ${item.originalKey}`,
        );
      }

      let thumbnailKey = item.thumbnailKey ?? null;
      if (!thumbnailKey && item.mediaType === MediaType.PHOTO) {
        thumbnailKey = await this.tryGeneratePhotoThumbnail(
          item.originalKey,
          expectedPrefix,
        );
      }

      const created = await this.prisma.mediaItem.create({
        data: {
          uploaderId: userId,
          groupId: dto.groupId ?? null,
          mediaType: item.mediaType,
          originalKey: item.originalKey,
          thumbnailKey,
          mimeType: item.mimeType,
          sizeBytes: BigInt(item.sizeBytes),
          width: item.width ?? null,
          height: item.height ?? null,
          durationSec: item.durationSec ?? null,
          latitude: item.latitude ?? null,
          longitude: item.longitude ?? null,
          takenAt: item.takenAt ? new Date(item.takenAt) : null,
        },
      });
      createdItems.push(created);
    }

    const serialized = await Promise.all(
      createdItems.map((m) => this.serializeMediaItem(m)),
    );
    return { items: serialized };
  }

  async listGroupMedia(
    userId: string,
    groupId: string,
    query: ListGroupMediaQueryDto,
  ) {
    await this.groupsService.assertMembership(userId, groupId);

    const limit = query.limit ?? 30;
    const rows = await this.prisma.mediaItem.findMany({
      where: {
        groupId,
        ...(query.uploaderId ? { uploaderId: query.uploaderId } : {}),
        ...(query.mediaType ? { mediaType: query.mediaType } : {}),
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limit + 1,
      ...(query.cursor ? { cursor: { id: query.cursor }, skip: 1 } : {}),
      include: {
        uploader: {
          select: { id: true, nickname: true, avatarUrl: true },
        },
      },
    });

    const hasMore = rows.length > limit;
    const page = hasMore ? rows.slice(0, limit) : rows;
    const nextCursor = hasMore ? page[page.length - 1].id : null;

    const items = await Promise.all(
      page.map(async (row) => ({
        ...(await this.serializeMediaItem(row)),
        uploader: row.uploader,
      })),
    );

    return { items, nextCursor };
  }

  async getBatchDownloadUrls(
    userId: string,
    groupId: string,
    dto: BatchDownloadUrlsDto,
  ) {
    await this.groupsService.assertMembership(userId, groupId);

    const items = await this.prisma.mediaItem.findMany({
      where: {
        id: { in: dto.mediaIds },
        groupId,
      },
    });

    const downloads = await Promise.all(
      items.map(async (item) => {
        const ext = path.extname(item.originalKey) || '.bin';
        const downloadUrl = await this.storage.createPresignedDownloadUrl(
          item.originalKey,
          3600,
          `dohjang_${item.id}${ext}`,
        );
        return {
          mediaId: item.id,
          mediaType: item.mediaType,
          mimeType: item.mimeType,
          sizeBytes: Number(item.sizeBytes),
          downloadUrl,
        };
      }),
    );

    return { downloads };
  }

  async deleteMedia(userId: string, mediaId: string) {
    const media = await this.prisma.mediaItem.findUnique({
      where: { id: mediaId },
    });
    if (!media) throw new NotFoundException('Media item not found');

    let canDelete = media.uploaderId === userId;
    if (!canDelete && media.groupId) {
      const membership = await this.prisma.groupMember.findUnique({
        where: { groupId_userId: { groupId: media.groupId, userId } },
      });
      if (membership?.role === GroupRole.OWNER) {
        canDelete = true;
      }
    }

    if (!canDelete) {
      throw new ForbiddenException('Not authorized to delete this media item');
    }

    await this.prisma.mediaItem.delete({ where: { id: mediaId } });
    await this.storage.deleteObject(media.originalKey);
    if (media.thumbnailKey) {
      await this.storage.deleteObject(media.thumbnailKey);
    }

    return { deleted: true, mediaId };
  }

  async serializeMediaItem(item: {
    id: string;
    uploaderId: string;
    groupId: string | null;
    mediaType: MediaType;
    originalKey: string;
    thumbnailKey: string | null;
    mimeType: string;
    sizeBytes: bigint;
    width: number | null;
    height: number | null;
    durationSec: number | null;
    latitude: number | null;
    longitude: number | null;
    takenAt: Date | null;
    createdAt: Date;
  }) {
    const [originalUrl, thumbnailUrl] = await Promise.all([
      this.storage.createPresignedDownloadUrl(item.originalKey),
      this.storage.createPresignedDownloadUrl(
        item.thumbnailKey ?? item.originalKey,
      ),
    ]);

    return {
      id: item.id,
      uploaderId: item.uploaderId,
      groupId: item.groupId,
      mediaType: item.mediaType,
      mimeType: item.mimeType,
      sizeBytes: Number(item.sizeBytes),
      width: item.width,
      height: item.height,
      durationSec: item.durationSec,
      latitude: item.latitude,
      longitude: item.longitude,
      takenAt: item.takenAt,
      createdAt: item.createdAt,
      thumbnailUrl,
      originalUrl,
    };
  }

  private async tryGeneratePhotoThumbnail(
    originalKey: string,
    prefix: string,
  ): Promise<string | null> {
    try {
      const raw = await this.storage.getObjectBuffer(originalKey);
      const resized = await sharp(raw)
        .rotate()
        .resize({ width: 480, withoutEnlargement: true })
        .webp({ quality: 78 })
        .toBuffer();

      const thumbKey = `${prefix}thumbs/${randomUUID()}.webp`;
      await this.storage.putObjectBuffer(thumbKey, resized, 'image/webp');
      return thumbKey;
    } catch {
      return null;
    }
  }

  private sanitizeExtension(filename: string, mimeType: string): string {
    const ext = path.extname(filename).toLowerCase();
    if (/^\.[a-z0-9]{2,5}$/.test(ext)) return ext;
    const fallbackMap: Record<string, string> = {
      'image/jpeg': '.jpg',
      'image/png': '.png',
      'image/webp': '.webp',
      'image/heic': '.heic',
      'image/heif': '.heif',
      'video/mp4': '.mp4',
      'video/quicktime': '.mov',
    };
    return fallbackMap[mimeType] ?? '.bin';
  }
}
