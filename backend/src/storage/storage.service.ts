import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  PayloadTooLargeException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHmac, randomUUID, timingSafeEqual } from 'crypto';
import { createWriteStream } from 'fs';
import * as fs from 'fs/promises';
import * as path from 'path';
import { Readable, Transform } from 'stream';
import { pipeline } from 'stream/promises';

export type StorageDriver = 'local' | 's3';

const DEFAULT_MAX_UPLOAD_BYTES = 500 * 1024 * 1024;

const EXT_TO_MIME: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.heic': 'image/heic',
  '.heif': 'image/heif',
  '.mp4': 'video/mp4',
  '.mov': 'video/quicktime',
};

@Injectable()
export class StorageService {
  private readonly driver: StorageDriver;
  private readonly internalClient?: S3Client;
  private readonly signingClient?: S3Client;
  private readonly bucket: string;
  private readonly localRoot: string;
  private readonly localPublicBaseUrl: string;
  private readonly signingSecret: string;
  private readonly maxUploadBytes: number;

  constructor(private readonly config: ConfigService) {
    const rawDriver = this.config
      .get<string>('STORAGE_DRIVER', 'local')
      .toLowerCase();
    this.driver = rawDriver === 's3' ? 's3' : 'local';

    this.bucket = this.config.get<string>('S3_BUCKET', 'dohjang-media');
    this.localRoot = path.resolve(
      this.config.get<string>('LOCAL_STORAGE_PATH', './data/media'),
    );
    const rawBaseUrl = this.config.get<string>(
      'LOCAL_STORAGE_PUBLIC_URL',
      this.config.get<string>('APP_BASE_URL', 'http://localhost:3000'),
    );
    this.localPublicBaseUrl = rawBaseUrl.replace(/\/+$/, '');
    this.signingSecret = this.config.get<string>(
      'STORAGE_SIGNING_SECRET',
      this.config.get<string>(
        'JWT_ACCESS_SECRET',
        'dev-local-storage-signing-secret-change-me',
      ),
    );
    const configuredMax = Number(
      this.config.get<string>(
        'LOCAL_STORAGE_MAX_UPLOAD_BYTES',
        String(DEFAULT_MAX_UPLOAD_BYTES),
      ),
    );
    this.maxUploadBytes =
      Number.isFinite(configuredMax) && configuredMax > 0
        ? configuredMax
        : DEFAULT_MAX_UPLOAD_BYTES;

    if (this.driver === 's3') {
      const region = this.config.get<string>('S3_REGION', 'us-east-1');
      const endpoint = this.config.get<string>(
        'S3_ENDPOINT',
        'http://localhost:9090',
      );
      const publicEndpoint = this.config.get<string>(
        'S3_PUBLIC_ENDPOINT',
        endpoint,
      );
      const forcePathStyle =
        this.config.get<string>('S3_FORCE_PATH_STYLE', 'true') === 'true';
      const credentials = {
        accessKeyId: this.config.get<string>('S3_ACCESS_KEY_ID', 'test'),
        secretAccessKey: this.config.get<string>('S3_SECRET_ACCESS_KEY', 'test'),
      };

      const commonConfig = {
        region,
        forcePathStyle,
        credentials,
        // Disable automatic CRC32 checksum query params on presigned URLs (required for Cloudflare R2 & S3Mock).
        requestChecksumCalculation: 'WHEN_REQUIRED' as const,
        responseChecksumValidation: 'WHEN_REQUIRED' as const,
      };
      this.internalClient = new S3Client({
        ...commonConfig,
        endpoint,
      });
      this.signingClient = new S3Client({
        ...commonConfig,
        endpoint: publicEndpoint,
      });
    }
  }

  getDriver(): StorageDriver {
    return this.driver;
  }

  isLocalDriver(): boolean {
    return this.driver === 'local';
  }

  async createPresignedUploadUrl(
    key: string,
    contentType: string,
    expiresInSec = 900,
  ): Promise<string> {
    if (this.driver === 'local') {
      this.resolveLocalPath(key);
      const exp = Math.floor(Date.now() / 1000) + expiresInSec;
      const sig = this.signPayload(`put\n${key}\n${exp}\n${contentType}`);
      const params = new URLSearchParams({
        key,
        op: 'put',
        exp: String(exp),
        ct: contentType,
        sig,
      });
      return `${this.localPublicBaseUrl}/storage/objects?${params.toString()}`;
    }

    const command = new PutObjectCommand({
      Bucket: this.bucket,
      Key: key,
      ContentType: contentType,
    });
    return getSignedUrl(this.signingClient!, command, {
      expiresIn: expiresInSec,
    });
  }

  async createPresignedDownloadUrl(
    key: string,
    expiresInSec = 3600,
    downloadFilename?: string,
  ): Promise<string> {
    if (this.driver === 'local') {
      this.resolveLocalPath(key);
      const exp = Math.floor(Date.now() / 1000) + expiresInSec;
      const dl = downloadFilename ?? '';
      const sig = this.signPayload(`get\n${key}\n${exp}\n${dl}`);
      const params = new URLSearchParams({
        key,
        op: 'get',
        exp: String(exp),
        sig,
      });
      if (downloadFilename) {
        params.set('dl', downloadFilename);
      }
      return `${this.localPublicBaseUrl}/storage/objects?${params.toString()}`;
    }

    const command = new GetObjectCommand({
      Bucket: this.bucket,
      Key: key,
      ...(downloadFilename
        ? {
            ResponseContentDisposition: `attachment; filename="${encodeURIComponent(downloadFilename)}"`,
          }
        : {}),
    });
    return getSignedUrl(this.signingClient!, command, {
      expiresIn: expiresInSec,
    });
  }

  verifySignedUpload(params: {
    key?: string;
    op?: string;
    exp?: string;
    ct?: string;
    sig?: string;
  }): { key: string; contentType: string } {
    const { key, op, exp, ct, sig } = params;
    if (!key || op !== 'put' || !exp || !ct || !sig) {
      throw new ForbiddenException('Invalid signed upload parameters');
    }
    this.assertNotExpired(exp);
    this.assertValidSignature(`put\n${key}\n${exp}\n${ct}`, sig);
    this.resolveLocalPath(key);
    return { key, contentType: ct };
  }

  verifySignedDownload(params: {
    key?: string;
    op?: string;
    exp?: string;
    dl?: string;
    sig?: string;
  }): { key: string; fullPath: string; contentType: string; downloadFilename?: string } {
    const { key, op, exp, dl, sig } = params;
    if (!key || op !== 'get' || !exp || !sig) {
      throw new ForbiddenException('Invalid signed download parameters');
    }
    this.assertNotExpired(exp);
    this.assertValidSignature(`get\n${key}\n${exp}\n${dl ?? ''}`, sig);
    const fullPath = this.resolveLocalPath(key);
    const ext = path.extname(fullPath).toLowerCase();
    const contentType = EXT_TO_MIME[ext] ?? 'application/octet-stream';
    return {
      key,
      fullPath,
      contentType,
      downloadFilename: dl || undefined,
    };
  }

  async writeStreamToKey(key: string, source: Readable): Promise<number> {
    const fullPath = this.resolveLocalPath(key);
    await fs.mkdir(path.dirname(fullPath), { recursive: true });
    const tmpPath = `${fullPath}.tmp.${randomUUID()}`;
    let bytesWritten = 0;
    const maxBytes = this.maxUploadBytes;

    const limiter = new Transform({
      transform(chunk: Buffer, _encoding, callback) {
        bytesWritten += chunk.length;
        if (bytesWritten > maxBytes) {
          callback(
            new PayloadTooLargeException(
              `Upload exceeds max size of ${maxBytes} bytes`,
            ),
          );
          return;
        }
        callback(null, chunk);
      },
    });

    try {
      await pipeline(source, limiter, createWriteStream(tmpPath));
      await fs.rename(tmpPath, fullPath);
      return bytesWritten;
    } catch (err) {
      await fs.unlink(tmpPath).catch(() => undefined);
      throw err;
    }
  }

  async exists(key: string): Promise<boolean> {
    if (this.driver === 'local') {
      try {
        const fullPath = this.resolveLocalPath(key);
        await fs.access(fullPath);
        return true;
      } catch {
        return false;
      }
    }

    try {
      await this.internalClient!.send(
        new HeadObjectCommand({ Bucket: this.bucket, Key: key }),
      );
      return true;
    } catch {
      return false;
    }
  }

  async getObjectBuffer(key: string): Promise<Buffer> {
    if (this.driver === 'local') {
      const fullPath = this.resolveLocalPath(key);
      return fs.readFile(fullPath);
    }

    const response = await this.internalClient!.send(
      new GetObjectCommand({ Bucket: this.bucket, Key: key }),
    );
    const stream = response.Body as Readable;
    const chunks: Buffer[] = [];
    for await (const chunk of stream) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    }
    return Buffer.concat(chunks);
  }

  async putObjectBuffer(
    key: string,
    body: Buffer,
    contentType: string,
  ): Promise<void> {
    if (this.driver === 'local') {
      const fullPath = this.resolveLocalPath(key);
      await fs.mkdir(path.dirname(fullPath), { recursive: true });
      const tmpPath = `${fullPath}.tmp.${randomUUID()}`;
      try {
        await fs.writeFile(tmpPath, body);
        await fs.rename(tmpPath, fullPath);
      } catch (err) {
        await fs.unlink(tmpPath).catch(() => undefined);
        throw err;
      }
      return;
    }

    await this.internalClient!.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: key,
        Body: body,
        ContentType: contentType,
      }),
    );
  }

  async deleteObject(key: string): Promise<void> {
    if (this.driver === 'local') {
      try {
        const fullPath = this.resolveLocalPath(key);
        await fs.unlink(fullPath);
      } catch {
        // Ignore missing files on delete
      }
      return;
    }

    try {
      await this.internalClient!.send(
        new DeleteObjectCommand({ Bucket: this.bucket, Key: key }),
      );
    } catch {
      // Ignore missing objects on delete
    }
  }

  resolveLocalPath(key: string): string {
    if (
      !key ||
      key.startsWith('/') ||
      key.includes('\0') ||
      key.includes('\\')
    ) {
      throw new BadRequestException('Invalid storage key');
    }
    const segments = key.split('/');
    if (segments.some((s) => s === '' || s === '.' || s === '..')) {
      throw new BadRequestException('Invalid storage key');
    }
    const resolved = path.resolve(this.localRoot, key);
    const rootPrefix = this.localRoot.endsWith(path.sep)
      ? this.localRoot
      : `${this.localRoot}${path.sep}`;
    if (!resolved.startsWith(rootPrefix)) {
      throw new BadRequestException('Storage key escapes root directory');
    }
    return resolved;
  }

  private signPayload(payload: string): string {
    return createHmac('sha256', this.signingSecret)
      .update(payload)
      .digest('hex');
  }

  private assertNotExpired(expRaw: string): void {
    const exp = Number(expRaw);
    if (!Number.isInteger(exp) || Date.now() > exp * 1000) {
      throw new ForbiddenException('Signed URL has expired');
    }
  }

  private assertValidSignature(payload: string, sig: string): void {
    const expected = this.signPayload(payload);
    const expectedBuf = Buffer.from(expected, 'utf8');
    const actualBuf = Buffer.from(sig, 'utf8');
    if (
      expectedBuf.length !== actualBuf.length ||
      !timingSafeEqual(expectedBuf, actualBuf)
    ) {
      throw new ForbiddenException('Invalid signed URL signature');
    }
  }
}
