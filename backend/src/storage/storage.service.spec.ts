import {
  BadRequestException,
  ForbiddenException,
  PayloadTooLargeException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as fs from 'fs/promises';
import * as os from 'os';
import * as path from 'path';
import { Readable } from 'stream';
import { StorageService } from './storage.service';

describe('StorageService (local driver)', () => {
  let tempDir: string;
  let service: StorageService;

  beforeEach(async () => {
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'dohjang-storage-test-'));
    const env: Record<string, string> = {
      STORAGE_DRIVER: 'local',
      LOCAL_STORAGE_PATH: tempDir,
      APP_BASE_URL: 'https://api.dohjang.app',
      STORAGE_SIGNING_SECRET: 'test-signing-secret-minimum-32-chars',
      LOCAL_STORAGE_MAX_UPLOAD_BYTES: '1024',
    };
    const configMock = {
      get: <T>(key: string, defaultValue?: T): T =>
        (key in env ? env[key] : defaultValue) as T,
    } as unknown as ConfigService;
    service = new StorageService(configMock);
  });

  afterEach(async () => {
    await fs.rm(tempDir, { recursive: true, force: true });
  });

  it('signs and verifies upload/download URLs', async () => {
    const key = 'groups/g1/members/u1/photo.jpg';
    const uploadUrl = await service.createPresignedUploadUrl(
      key,
      'image/jpeg',
      300,
    );
    const parsedPut = new URL(uploadUrl);
    expect(parsedPut.origin).toBe('https://api.dohjang.app');
    expect(parsedPut.pathname).toBe('/storage/objects');

    const verifiedPut = service.verifySignedUpload({
      key: parsedPut.searchParams.get('key') ?? undefined,
      op: parsedPut.searchParams.get('op') ?? undefined,
      exp: parsedPut.searchParams.get('exp') ?? undefined,
      ct: parsedPut.searchParams.get('ct') ?? undefined,
      sig: parsedPut.searchParams.get('sig') ?? undefined,
    });
    expect(verifiedPut).toEqual({ key, contentType: 'image/jpeg' });

    // Tampered signature must fail
    expect(() =>
      service.verifySignedUpload({
        key,
        op: 'put',
        exp: parsedPut.searchParams.get('exp') ?? undefined,
        ct: 'image/png',
        sig: parsedPut.searchParams.get('sig') ?? undefined,
      }),
    ).toThrow(ForbiddenException);

    const downloadUrl = await service.createPresignedDownloadUrl(
      key,
      300,
      '도쿄.jpg',
    );
    const parsedGet = new URL(downloadUrl);
    const verifiedGet = service.verifySignedDownload({
      key: parsedGet.searchParams.get('key') ?? undefined,
      op: parsedGet.searchParams.get('op') ?? undefined,
      exp: parsedGet.searchParams.get('exp') ?? undefined,
      dl: parsedGet.searchParams.get('dl') ?? undefined,
      sig: parsedGet.searchParams.get('sig') ?? undefined,
    });
    expect(verifiedGet.key).toBe(key);
    expect(verifiedGet.contentType).toBe('image/jpeg');
    expect(verifiedGet.downloadFilename).toBe('도쿄.jpg');
  });

  it('writes stream to disk, reads buffer, checks exists, and deletes', async () => {
    const key = 'groups/g1/members/u1/sample.jpg';
    const payload = Buffer.from('hello-local-ssd');

    expect(await service.exists(key)).toBe(false);
    const written = await service.writeStreamToKey(key, Readable.from([payload]));
    expect(written).toBe(payload.length);
    expect(await service.exists(key)).toBe(true);

    const readBack = await service.getObjectBuffer(key);
    expect(readBack.equals(payload)).toBe(true);

    await service.deleteObject(key);
    expect(await service.exists(key)).toBe(false);
  });

  it('rejects oversized uploads and cleans up temp files', async () => {
    const key = 'groups/g1/members/u1/too-big.jpg';
    const oversized = Buffer.alloc(2048, 1);

    await expect(
      service.writeStreamToKey(key, Readable.from([oversized])),
    ).rejects.toThrow(PayloadTooLargeException);
    expect(await service.exists(key)).toBe(false);
  });

  it('blocks path traversal keys', () => {
    expect(() => service.resolveLocalPath('../etc/passwd')).toThrow(
      BadRequestException,
    );
    expect(() => service.resolveLocalPath('/abs/path.jpg')).toThrow(
      BadRequestException,
    );
    expect(() => service.resolveLocalPath('a/../b.jpg')).toThrow(
      BadRequestException,
    );
  });
});
