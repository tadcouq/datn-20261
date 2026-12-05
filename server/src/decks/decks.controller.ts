import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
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
import { CreateDeckDto, UpdateDeckDto } from './decks.dto';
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
    @Body() body: CreateDeckDto,
    @UploadedFile() file?: Express.Multer.File
  ) {
    return this.decks.create({ ownerId: user.id, weekId, idempotencyKey, file, kind: body.kind });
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

  @Delete('decks/:deckId')
  remove(
    @CurrentUser() user: Express.Request['user'],
    @Param('deckId', new ParseUUIDPipe()) deckId: string
  ) {
    return this.decks.remove(user.id, deckId);
  }

  @Patch('decks/:deckId')
  update(
    @CurrentUser() user: Express.Request['user'],
    @Param('deckId', new ParseUUIDPipe()) deckId: string,
    @Body() body: UpdateDeckDto
  ) {
    return this.decks.updateKind(user.id, deckId, body.kind);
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
