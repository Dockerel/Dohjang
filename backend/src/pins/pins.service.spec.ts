import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { MediaType } from '@prisma/client';
import { PinsService } from './pins.service';

describe('PinsService (unit)', () => {
  const prismaMock = {
    mediaItem: { findMany: jest.fn() },
    pin: { findUnique: jest.fn() },
    $transaction: jest.fn(),
  } as any;

  const storageMock = {
    createPresignedDownloadUrl: jest.fn().mockResolvedValue('https://example.com/signed'),
  } as any;

  const groupsServiceMock = {
    assertMembership: jest.fn().mockResolvedValue({ role: 'MEMBER' }),
  } as any;

  let service: PinsService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new PinsService(prismaMock, storageMock, groupsServiceMock);
  });

  it('rejects pins with more than 5 photos', async () => {
    await expect(
      service.createPin('user-1', {
        latitude: 37.5665,
        longitude: 126.978,
        description: '서울',
        mediaIds: ['1', '2', '3', '4', '5', '6'],
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('rejects attaching VIDEO media items to a pin', async () => {
    prismaMock.mediaItem.findMany.mockResolvedValue([
      {
        id: 'm1',
        uploaderId: 'user-1',
        groupId: null,
        mediaType: MediaType.VIDEO,
      },
    ]);

    await expect(
      service.createPin('user-1', {
        latitude: 37.5665,
        longitude: 126.978,
        description: '동영상 불가 테스트',
        mediaIds: ['m1'],
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('blocks non-author from viewing a private personal pin', async () => {
    prismaMock.pin.findUnique.mockResolvedValue({
      id: 'pin-1',
      authorId: 'owner-user',
      groupId: null,
      latitude: 35.6,
      longitude: 139.7,
      description: '개인 핀',
      photos: [],
      author: { id: 'owner-user', nickname: '주인', avatarUrl: null },
      group: null,
    });

    await expect(
      service.getPinDetail('other-user', 'pin-1'),
    ).rejects.toThrow(ForbiddenException);
  });
});
