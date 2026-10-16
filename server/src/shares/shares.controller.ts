import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  Param,
  ParseUUIDPipe,
  Post,
  UploadedFile,
  UseGuards,
  UseInterceptors
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { AccessTokenGuard } from '../auth/access-token.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import { CreateReportDto, CreateShareDto } from './shares.dto';
import { SharesService } from './shares.service';

@Controller('groups/:groupId/shares')
@UseGuards(AccessTokenGuard)
export class SharesController {
  constructor(private readonly shares: SharesService) {}

  @Post()
  @UseInterceptors(FileInterceptor('image', { limits: { fileSize: 10 * 1024 * 1024, files: 1 } }))
  create(
    @CurrentUser() user: Express.Request['user'],
    @Param('groupId', new ParseUUIDPipe()) groupId: string,
    @Headers('idempotency-key') idempotencyKey: string,
    @Body() input: CreateShareDto,
    @UploadedFile() file?: Express.Multer.File
  ) {
    return this.shares.create({ userId: user.id, groupId, idempotencyKey, dto: input, file });
  }

  @Get()
  list(
    @CurrentUser() user: Express.Request['user'],
    @Param('groupId', new ParseUUIDPipe()) groupId: string
  ) {
    return this.shares.list(user.id, groupId);
  }

  @Get(':shareId/media')
  mediaUrl(
    @CurrentUser() user: Express.Request['user'],
    @Param('groupId', new ParseUUIDPipe()) groupId: string,
    @Param('shareId', new ParseUUIDPipe()) shareId: string
  ) {
    return this.shares.mediaUrl(user.id, groupId, shareId);
  }

  @Delete(':shareId')
  remove(
    @CurrentUser() user: Express.Request['user'],
    @Param('groupId', new ParseUUIDPipe()) groupId: string,
    @Param('shareId', new ParseUUIDPipe()) shareId: string
  ) {
    return this.shares.remove(user.id, groupId, shareId);
  }

  @Post(':shareId/reports')
  report(
    @CurrentUser() user: Express.Request['user'],
    @Param('groupId', new ParseUUIDPipe()) groupId: string,
    @Param('shareId', new ParseUUIDPipe()) shareId: string,
    @Body() input: CreateReportDto
  ) {
    return this.shares.report(user.id, groupId, shareId, input.reason);
  }
}
