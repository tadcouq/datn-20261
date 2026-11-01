import { Body, Controller, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { AccessTokenGuard } from '../auth/access-token.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import { ListCardsQueryDto, SubmitDeviceDraftsDto, UpdateCardDto } from './cards.dto';
import { CardsService } from './cards.service';
import { DueCardsQueryDto, SyncReviewsDto } from './reviews.dto';
import { ReviewsService } from './reviews.service';

@Controller()
@UseGuards(AccessTokenGuard)
export class CardsController {
  constructor(
    private readonly cards: CardsService,
    private readonly reviews: ReviewsService
  ) {}

  @Get('cards')
  list(@CurrentUser() user: Express.Request['user'], @Query() query: ListCardsQueryDto) {
    return this.cards.list(user.id, query);
  }

  @Get('cards/due')
  due(@CurrentUser() user: Express.Request['user'], @Query() query: DueCardsQueryDto) {
    return this.cards.due(user.id, query.limit);
  }

  @Post('reviews/sync')
  @HttpCode(HttpStatus.CREATED)
  syncReviews(@CurrentUser() user: Express.Request['user'], @Body() input: SyncReviewsDto) {
    return this.reviews.sync(user.id, input.events);
  }

  @Get('cards/generation')
  generations(@CurrentUser() user: Express.Request['user']) {
    return this.cards.generations(user.id);
  }

  @Patch('cards/:cardId')
  update(
    @CurrentUser() user: Express.Request['user'],
    @Param('cardId', new ParseUUIDPipe()) cardId: string,
    @Body() input: UpdateCardDto
  ) {
    return this.cards.update(user.id, cardId, input);
  }

  @Post('captures/:captureId/cards/generate')
  @HttpCode(HttpStatus.ACCEPTED)
  generate(
    @CurrentUser() user: Express.Request['user'],
    @Param('captureId', new ParseUUIDPipe()) captureId: string
  ) {
    return this.cards.generate(user.id, captureId);
  }

  @Get('captures/:captureId/card-source')
  cardSource(
    @CurrentUser() user: Express.Request['user'],
    @Param('captureId', new ParseUUIDPipe()) captureId: string
  ) {
    return this.cards.cardSource(user.id, captureId);
  }

  @Post('captures/:captureId/cards/drafts')
  @HttpCode(HttpStatus.OK)
  submitDeviceDrafts(
    @CurrentUser() user: Express.Request['user'],
    @Param('captureId', new ParseUUIDPipe()) captureId: string,
    @Body() input: SubmitDeviceDraftsDto
  ) {
    return this.cards.submitDeviceDrafts(user.id, captureId, input);
  }
}
