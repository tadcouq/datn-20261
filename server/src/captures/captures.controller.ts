import { Body, Controller, Get, Headers, HttpCode, HttpStatus, Param, ParseUUIDPipe, Post, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Throttle } from '@nestjs/throttler';
import { AccessTokenGuard } from '../auth/access-token.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import { ConfirmCaptureDto, CreateCaptureDto } from './captures.dto';
import { CapturesService } from './captures.service';
import { ServerOcrService } from './server-ocr.service';

const MAX_OCR_IMAGE_BYTES = 5 * 1024 * 1024;

@Controller()
@UseGuards(AccessTokenGuard)
export class CapturesController {
  constructor(
    private readonly captures: CapturesService,
    private readonly ocr: ServerOcrService
  ) {}

  @Post('captures/ocr')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @UseInterceptors(FileInterceptor('image', { limits: { files: 1, fileSize: MAX_OCR_IMAGE_BYTES } }))
  recognize(@CurrentUser() user: Express.Request['user'], @UploadedFile() image?: Express.Multer.File) {
    return this.ocr.recognize(user, image);
  }

  @Post('weeks/:weekId/captures')
  create(
    @CurrentUser() user: Express.Request['user'],
    @Param('weekId', new ParseUUIDPipe()) weekId: string,
    @Headers('idempotency-key') idempotencyKey: string,
    @Body() input: CreateCaptureDto
  ) {
    return this.captures.create(user.id, weekId, idempotencyKey, input);
  }

  @Get('weeks/:weekId/captures')
  list(
    @CurrentUser() user: Express.Request['user'],
    @Param('weekId', new ParseUUIDPipe()) weekId: string
  ) {
    return this.captures.list(user.id, weekId);
  }

  @Get('captures/:captureId')
  get(
    @CurrentUser() user: Express.Request['user'],
    @Param('captureId', new ParseUUIDPipe()) captureId: string
  ) {
    return this.captures.get(user.id, captureId);
  }

  @Post('captures/:captureId/confirm')
  confirm(
    @CurrentUser() user: Express.Request['user'],
    @Param('captureId', new ParseUUIDPipe()) captureId: string,
    @Body() input: ConfirmCaptureDto
  ) {
    return this.captures.confirm(user.id, captureId, input);
  }
}
