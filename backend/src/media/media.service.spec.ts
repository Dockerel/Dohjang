import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { MediaType } from '@prisma/client';
import { MediaService } from './media.service';

describe('MediaService (unit)', () => {
  const prismaMock = {
    mediaItem: {
      create: jest.fn(),
      findUnique: jest.fn(),
      findMany: jest.fn(),
      delete: jest.fn(),
    },
    groupMember: { findUnique: jest.fn() },
  } as any;

  const storageMock = {
    createPresignedUploadUrl: jest
      .fn()
      .mockResolvedValue('https://minio.local/put'),
    createPresignedDownloadUrl: jest
      .fn()
      .mockResolvedValue('https://minio.local/get'),
    exists: jest.fn().mockResolvedValue(true),
    deleteObject: jest.fn().mockResolvedValue(undefined),
  } as any;

  const groupsServiceMock = {
    assertMembership: jest.fn().mockResolvedValue({ role: 'MEMBER' }),
  } as any;

  let service: MediaService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new MediaService(prismaMock, storageMock, groupsServiceMock);
  });

  it('issues member-scoped directory keys when groupId is set', async () => {
    const res = await service.presignUploads('user-1', {
      groupId: 'group-9',
      files: [
        {
          filename: 'sunset.jpg',
          mimeType: 'image/jpeg',
          sizeBytes: 2048,
        },
      ],
    });

    expect(groupsServiceMock.assertMembership).toHaveBeenCalledWith(
      'user-1',
      'group-9',
    );
    expect(res.uploads[0].originalKey).toMatch(
      /^groups\/group-9\/members\/user-1\/.+\.jpg$/,
    );
  });

  it('rejects completing upload with another user storage key prefix', async () => {
    await expect(
      service.completeUploads('user-1', {
        groupId: 'group-9',
        items: [
          {
            originalKey: 'groups/group-9/members/other-user/fake.jpg',
            mediaType: MediaType.PHOTO,
            mimeType: 'image/jpeg',
            sizeBytes: 1000,
          },
        ],
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('blocks non-owner member from deleting another member media', async () => {
    prismaMock.mediaItem.findUnique.mockResolvedValue({
      id: 'm1',
      uploaderId: 'uploader-a',
      groupId: 'group-9',
      originalKey: 'groups/group-9/members/uploader-a/a.jpg',
      thumbnailKey: null,
    });
    prismaMock.groupMember.findUnique.mockResolvedValue({ role: 'MEMBER' });

    await expect(service.deleteMedia('member-b', 'm1')).rejects.toThrow(
      ForbiddenException,
    );
  });
});
