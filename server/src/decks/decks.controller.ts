import {
  Controller,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  UploadedFile,
  UseFilters,
  UseGuards,
  UseInterceptors
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { AccessTokenGuard } from '../auth/access-token.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import { DeckTooLargeFilter } from './deck-too-large.filter';
import { DecksService } from './decks.service';

@Controller()
@UseGuards(AccessTokenGuard)
export class DecksController {
  constructor(private readonly decks: DecksService) {}

  @Post('weeks/:weekId/decks')
  // fileSize comes from MAX_DECK_UPLOAD_BYTES via MulterModule in DecksModule.
  @UseInterceptors(FileInterceptor('file'))
  @UseFilters(DeckTooLargeFilter)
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

  @Post('decks/:deckId/retry')
  @HttpCode(HttpStatus.ACCEPTED)
  retry(
    @CurrentUser() user: Express.Request['user'],
    @Param('deckId', new ParseUUIDPipe()) deckId: string
  ) {
    return this.decks.retry(user.id, deckId);
  }
}
