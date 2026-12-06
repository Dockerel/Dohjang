import { ForbiddenException, GoneException, NotFoundException } from '@nestjs/common';
import { GroupsService } from './groups.service';

describe('GroupsService (unit)', () => {
  const prismaMock = {
    tripGroup: { create: jest.fn(), findUnique: jest.fn() },
    groupMember: { findUnique: jest.fn(), create: jest.fn() },
    groupInvite: { findUnique: jest.fn() },
    mediaItem: { groupBy: jest.fn() },
  } as any;

  const configMock = {
    get: jest.fn((key: string, fallback?: string) => {
      if (key === 'DEEP_LINK_SCHEME') return 'dohjang';
      if (key === 'APP_BASE_URL') return 'https://api.dohjang.app';
      return fallback;
    }),
  } as any;

  let service: GroupsService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new GroupsService(prismaMock, configMock);
  });

  it('throws NotFoundException for invalid or revoked invite token', async () => {
    prismaMock.groupInvite.findUnique.mockResolvedValue({
      token: 'abc',
      isRevoked: true,
      expiresAt: null,
      group: { id: 'g1', name: '제주' },
    });

    await expect(service.joinByInvite('u1', 'abc')).rejects.toThrow(
      NotFoundException,
    );
  });

  it('throws GoneException for expired invite token', async () => {
    prismaMock.groupInvite.findUnique.mockResolvedValue({
      token: 'expired',
      isRevoked: false,
      expiresAt: new Date(Date.now() - 10_000),
      group: { id: 'g1', name: '제주' },
    });

    await expect(service.joinByInvite('u1', 'expired')).rejects.toThrow(
      GoneException,
    );
  });

  it('returns alreadyMember=true idempotently when joining twice', async () => {
    prismaMock.groupInvite.findUnique.mockResolvedValue({
      token: 'ok-token',
      isRevoked: false,
      expiresAt: null,
      groupId: 'g1',
      group: { id: 'g1', name: '도쿄 여행' },
    });
    prismaMock.groupMember.findUnique.mockResolvedValue({
      groupId: 'g1',
      userId: 'u2',
      role: 'MEMBER',
    });

    const result = await service.joinByInvite('u2', 'ok-token');
    expect(result).toEqual({
      joined: true,
      alreadyMember: true,
      groupId: 'g1',
      groupName: '도쿄 여행',
    });
    expect(prismaMock.groupMember.create).not.toHaveBeenCalled();
  });

  it('throws ForbiddenException when non-member requests assertMembership', async () => {
    prismaMock.groupMember.findUnique.mockResolvedValue(null);
    await expect(service.assertMembership('outsider', 'g1')).rejects.toThrow(
      ForbiddenException,
    );
  });
});
