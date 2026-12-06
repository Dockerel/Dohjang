import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import * as fs from 'fs/promises';
import * as os from 'os';
import * as path from 'path';
import sharp from 'sharp';
import request from 'supertest';
import { AppModule } from '../src/app.module';

const E2E_LOCAL_PORT = 39091;

describe('Dohjang E2E Flow (Auth -> Groups -> Member Directory -> Pins)', () => {
  let app: INestApplication;
  let tempMediaDir: string | undefined;

  beforeAll(async () => {
    const isLocalStorage =
      (process.env.STORAGE_DRIVER ?? 'local').toLowerCase() !== 's3';
    if (isLocalStorage) {
      tempMediaDir = await fs.mkdtemp(
        path.join(os.tmpdir(), 'dohjang-e2e-media-'),
      );
      process.env.STORAGE_DRIVER = 'local';
      process.env.LOCAL_STORAGE_PATH = tempMediaDir;
      process.env.APP_BASE_URL = `http://127.0.0.1:${E2E_LOCAL_PORT}`;
    }

    const moduleFixture = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
        transformOptions: { enableImplicitConversion: true },
      }),
    );

    if (isLocalStorage) {
      await app.listen(E2E_LOCAL_PORT, '127.0.0.1');
    } else {
      await app.init();
    }
  });

  afterAll(async () => {
    await app.close();
    if (tempMediaDir) {
      await fs.rm(tempMediaDir, { recursive: true, force: true });
    }
  });

  async function devLogin(identifier: string, nickname: string) {
    const res = await request(app.getHttpServer())
      .post('/auth/dev-login')
      .send({ identifier, nickname })
      .expect(200);
    return res.body as {
      accessToken: string;
      refreshToken: string;
      user: { id: string; nickname: string };
    };
  }

  async function uploadSamplePhoto(
    accessToken: string,
    groupId: string | undefined,
    filename: string,
    coords?: { lat: number; lng: number },
  ) {
    const jpegBuffer = await sharp({
      create: {
        width: 120,
        height: 80,
        channels: 3,
        background: { r: 72, g: 133, b: 237 },
      },
    })
      .jpeg()
      .toBuffer();

    const presignRes = await request(app.getHttpServer())
      .post('/media/presign')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        ...(groupId ? { groupId } : {}),
        files: [
          {
            filename,
            mimeType: 'image/jpeg',
            sizeBytes: jpegBuffer.length,
          },
        ],
      })
      .expect(201);

    const upload = presignRes.body.uploads[0];
    const putResp = await fetch(upload.uploadUrl, {
      method: 'PUT',
      headers: { 'Content-Type': 'image/jpeg' },
      body: new Uint8Array(jpegBuffer),
    });
    if (!putResp.ok) {
      throw new Error(
        `Presigned PUT failed (${putResp.status}): ${await putResp.text()}`,
      );
    }
    expect(putResp.ok).toBe(true);

    const completeRes = await request(app.getHttpServer())
      .post('/media/complete')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        ...(groupId ? { groupId } : {}),
        items: [
          {
            originalKey: upload.originalKey,
            mediaType: 'PHOTO',
            mimeType: 'image/jpeg',
            sizeBytes: jpegBuffer.length,
            width: 120,
            height: 80,
            ...(coords ? { latitude: coords.lat, longitude: coords.lng } : {}),
            takenAt: '2026-10-02T09:30:00.000Z',
          },
        ],
      })
      .expect(201);

    return completeRes.body.items[0];
  }

  it('completes full Dohjang workflow and enforces constraints', async () => {
    // 1. Health probes
    await request(app.getHttpServer()).get('/health/live').expect(200);
    await request(app.getHttpServer()).get('/health/ready').expect(200);

    // 2. Three users sign in
    const suffix = Date.now().toString(36);
    const userA = await devLogin(`alice_${suffix}`, '민수');
    const userB = await devLogin(`bob_${suffix}`, '지영');
    const userC = await devLogin(`charlie_${suffix}`, '외부인');

    // 3. User A creates a trip group before the trip
    const groupRes = await request(app.getHttpServer())
      .post('/groups')
      .set('Authorization', `Bearer ${userA.accessToken}`)
      .send({
        name: '도쿄 가을 여행',
        description: '3박 4일 도장 찍기',
        startDate: '2026-10-01',
        endDate: '2026-10-04',
      })
      .expect(201);

    const groupId = groupRes.body.id as string;
    const inviteToken = groupRes.body.invite.token as string;
    expect(groupRes.body.invite.deepLink).toBe(`dohjang://invite/${inviteToken}`);

    // 4. Preview invite publicly & User B joins
    const previewRes = await request(app.getHttpServer())
      .get(`/invites/${inviteToken}`)
      .expect(200);
    expect(previewRes.body.group.name).toBe('도쿄 가을 여행');

    await request(app.getHttpServer())
      .post(`/invites/${inviteToken}/join`)
      .set('Authorization', `Bearer ${userB.accessToken}`)
      .expect(200);

    // 5. User A uploads 6 photos with EXIF GPS coordinates to group member directory
    const uploadedPhotos: Array<{ id: string }> = [];
    for (let i = 1; i <= 6; i++) {
      const item = await uploadSamplePhoto(
        userA.accessToken,
        groupId,
        `tokyo_${i}.jpg`,
        { lat: 35.6595, lng: 139.7004 },
      );
      uploadedPhotos.push(item);
    }

    // 6. Enforces max 5 photos per pin (6 -> 400 Bad Request)
    await request(app.getHttpServer())
      .post('/pins')
      .set('Authorization', `Bearer ${userA.accessToken}`)
      .send({
        latitude: 35.6595,
        longitude: 139.7004,
        description: '6장은 거부되어야 함',
        groupId,
        mediaIds: uploadedPhotos.map((p) => p.id),
      })
      .expect(400);

    // 7. Create a valid shared group pin with 3 photos
    const pinRes = await request(app.getHttpServer())
      .post('/pins')
      .set('Authorization', `Bearer ${userA.accessToken}`)
      .send({
        latitude: 35.6595,
        longitude: 139.7004,
        description: '시부야 스카이에서 본 도쿄 야경',
        groupId,
        mediaIds: uploadedPhotos.slice(0, 3).map((p) => p.id),
      })
      .expect(201);

    const pinId = pinRes.body.id as string;
    expect(pinRes.body.photos).toHaveLength(3);

    // 8. User B views Group Detail (member directories) + filters by User A's directory
    const detailRes = await request(app.getHttpServer())
      .get(`/groups/${groupId}`)
      .set('Authorization', `Bearer ${userB.accessToken}`)
      .expect(200);
    const dirA = detailRes.body.memberDirectories.find(
      (d: any) => d.userId === userA.user.id,
    );
    expect(dirA.mediaCount).toBe(6);

    const dirMediaRes = await request(app.getHttpServer())
      .get(`/groups/${groupId}/media`)
      .query({ uploaderId: userA.user.id })
      .set('Authorization', `Bearer ${userB.accessToken}`)
      .expect(200);
    expect(dirMediaRes.body.items).toHaveLength(6);

    // Verify signed original & thumbnail URLs actually download
    const dlResp = await fetch(dirMediaRes.body.items[0].originalUrl);
    expect(dlResp.ok).toBe(true);
    if (dirMediaRes.body.items[0].thumbnailUrl) {
      const thumbResp = await fetch(dirMediaRes.body.items[0].thumbnailUrl);
      expect(thumbResp.ok).toBe(true);
    }

    // 9. User B views Group Shared Pins tab (scope=GROUP) & Global World Map (scope=ALL)
    const groupPinsRes = await request(app.getHttpServer())
      .get('/pins')
      .query({ scope: 'GROUP', groupId })
      .set('Authorization', `Bearer ${userB.accessToken}`)
      .expect(200);
    expect(groupPinsRes.body.items).toHaveLength(1);
    expect(groupPinsRes.body.items[0].id).toBe(pinId);
    expect(groupPinsRes.body.items[0].photoCount).toBe(3);

    const worldPinsRes = await request(app.getHttpServer())
      .get('/pins')
      .query({ scope: 'ALL', minLat: 30, maxLat: 40, minLng: 130, maxLng: 145 })
      .set('Authorization', `Bearer ${userB.accessToken}`)
      .expect(200);
    expect(worldPinsRes.body.items.some((p: any) => p.id === pinId)).toBe(true);

    // 10. Non-member User C is blocked from group directory and shared pins (403)
    await request(app.getHttpServer())
      .get(`/groups/${groupId}/media`)
      .set('Authorization', `Bearer ${userC.accessToken}`)
      .expect(403);

    await request(app.getHttpServer())
      .get(`/pins/${pinId}`)
      .set('Authorization', `Bearer ${userC.accessToken}`)
      .expect(403);
  });
});
