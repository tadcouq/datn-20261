import {
  Controller,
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
import { DecksService } from './decks.service';

@Controller()
@UseGuards(AccessTokenGuard)
export class DecksController {
  constructor(private readonly decks: DecksService) {}

  @Post('weeks/:weekId/decks')
  @UseInterceptors(FileInterceptor('file', { limits: { files: 1, fileSize: 50 * 1024 * 1024 } }))
  create(
    @CurrentUser() user: Express.Request['user'],
    @Param('weekId', new ParseUUIDPipe()) weekId: string,
    @Headers('idempotency-key') idempotencyKey: string,
    @UploadedFile() file?: Express.Multer.File
  ) {
    return this.decks.create({ ownerId: user.id, weekId, idempotencyKey, file });
  }

  @Get('weeks/:weekId/decks')
  list(
    @CurrentUser() user: Express.Request['user'],
    @Param('weekId', new ParseUUIDPipe()) weekId: string
  ) {
    return this.decks.list(user.id, weekId);
  }

  @Get('decks/:deckId')
  get(
    @CurrentUser() user: Express.Request['user'],
    @Param('deckId', new ParseUUIDPipe()) deckId: string
  ) {
    return this.decks.get(user.id, deckId);
  }
}
