import { Body, Controller, Get, Param, ParseUUIDPipe, Post, UseGuards } from '@nestjs/common';
import { AccessTokenGuard } from '../auth/access-token.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import { MatchSlidesDto } from './slides.dto';
import { SlidesService } from './slides.service';

@Controller()
@UseGuards(AccessTokenGuard)
export class SlidesController {
  constructor(private readonly slides: SlidesService) {}

  @Get('weeks/:weekId/slides')
  list(
    @CurrentUser() user: Express.Request['user'],
    @Param('weekId', new ParseUUIDPipe()) weekId: string
  ) {
    return this.slides.list(user.id, weekId);
  }

  @Post('weeks/:weekId/slides/match')
  match(
    @CurrentUser() user: Express.Request['user'],
    @Param('weekId', new ParseUUIDPipe()) weekId: string,
    @Body() input: MatchSlidesDto
  ) {
    return this.slides.match(user.id, weekId, input.ocrText);
  }

  @Get('slides/:slideId/image')
  image(
    @CurrentUser() user: Express.Request['user'],
    @Param('slideId', new ParseUUIDPipe()) slideId: string
  ) {
    return this.slides.imageUrl(user.id, slideId);
  }
}
