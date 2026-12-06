import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Readable } from 'stream';

@Injectable()
export class StorageService {
  private readonly internalClient: S3Client;
  private readonly signingClient: S3Client;
  private readonly bucket: string;

  constructor(private readonly config: ConfigService) {
    const region = this.config.get<string>('S3_REGION', 'us-east-1');
    const endpoint = this.config.get<string>('S3_ENDPOINT', 'http://localhost:9000');
    const publicEndpoint = this.config.get<string>('S3_PUBLIC_ENDPOINT', endpoint);
    const forcePathStyle =
      this.config.get<string>('S3_FORCE_PATH_STYLE', 'true') === 'true';
    const credentials = {
      accessKeyId: this.config.get<string>('S3_ACCESS_KEY_ID', 'minioadmin'),
      secretAccessKey: this.config.get<string>('S3_SECRET_ACCESS_KEY', 'minioadmin123'),
    };

    this.bucket = this.config.get<string>('S3_BUCKET', 'dohjang-media');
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

  async createPresignedUploadUrl(
    key: string,
    contentType: string,
    expiresInSec = 900,
  ): Promise<string> {
    const command = new PutObjectCommand({
      Bucket: this.bucket,
      Key: key,
      ContentType: contentType,
    });
    return getSignedUrl(this.signingClient, command, { expiresIn: expiresInSec });
  }

  async createPresignedDownloadUrl(
    key: string,
    expiresInSec = 3600,
    downloadFilename?: string,
  ): Promise<string> {
    const command = new GetObjectCommand({
      Bucket: this.bucket,
      Key: key,
      ...(downloadFilename
        ? {
            ResponseContentDisposition: `attachment; filename="${encodeURIComponent(downloadFilename)}"`,
          }
        : {}),
    });
    return getSignedUrl(this.signingClient, command, { expiresIn: expiresInSec });
  }

  async exists(key: string): Promise<boolean> {
    try {
      await this.internalClient.send(
        new HeadObjectCommand({ Bucket: this.bucket, Key: key }),
      );
      return true;
    } catch {
      return false;
    }
  }

  async getObjectBuffer(key: string): Promise<Buffer> {
    const response = await this.internalClient.send(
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
    await this.internalClient.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: key,
        Body: body,
        ContentType: contentType,
      }),
    );
  }

  async deleteObject(key: string): Promise<void> {
    try {
      await this.internalClient.send(
        new DeleteObjectCommand({ Bucket: this.bucket, Key: key }),
      );
    } catch {
      // Ignore missing objects on delete
    }
  }
}
