import {
  BadRequestException,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  NotFoundException,
  Put,
  Query,
  Req,
  Res,
} from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { Request, Response } from 'express';
import { StorageService } from './storage.service';

@ApiExcludeController()
@Controller('storage')
export class StorageController {
  constructor(private readonly storage: StorageService) {}

  @Put('objects')
  @HttpCode(HttpStatus.OK)
  async uploadObject(
    @Query('key') rawKey: string | undefined,
    @Query('op') op: string | undefined,
    @Query('exp') exp: string | undefined,
    @Query('ct') ct: string | undefined,
    @Query('sig') sig: string | undefined,
    @Req() req: Request,
  ) {
    if (!this.storage.isLocalDriver()) {
      throw new NotFoundException();
    }

    const { key, contentType } = this.storage.verifySignedUpload({
      key: rawKey,
      op,
      exp,
      ct,
      sig,
    });

    const headerType = (req.headers['content-type'] ?? '')
      .split(';')[0]
      .trim()
      .toLowerCase();
    if (headerType && headerType !== contentType.toLowerCase()) {
      throw new BadRequestException('Content-Type does not match signed URL');
    }

    const bytesWritten = await this.storage.writeStreamToKey(key, req);
    return { ok: true, sizeBytes: bytesWritten };
  }

  @Get('objects')
  async downloadObject(
    @Query('key') rawKey: string | undefined,
    @Query('op') op: string | undefined,
    @Query('exp') exp: string | undefined,
    @Query('dl') dl: string | undefined,
    @Query('sig') sig: string | undefined,
    @Res() res: Response,
  ) {
    if (!this.storage.isLocalDriver()) {
      throw new NotFoundException();
    }

    const { key, fullPath, contentType, downloadFilename } =
      this.storage.verifySignedDownload({
        key: rawKey,
        op,
        exp,
        dl,
        sig,
      });

    const exists = await this.storage.exists(key);
    if (!exists) {
      throw new NotFoundException('Object not found');
    }

    res.setHeader('Content-Type', contentType);
    res.setHeader('Cache-Control', 'private, max-age=3600');
    if (downloadFilename) {
      const asciiSafe = downloadFilename
        .replace(/[^\x20-\x7E]/g, '_')
        .replace(/["\\]/g, '_');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="${asciiSafe}"; filename*=UTF-8''${encodeURIComponent(downloadFilename)}`,
      );
    }

    res.sendFile(fullPath, { dotfiles: 'deny' }, (err) => {
      if (err && !res.headersSent) {
        res.status(HttpStatus.NOT_FOUND).end();
      }
    });
  }
}
