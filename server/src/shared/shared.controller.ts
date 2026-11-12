import { Controller, Get, Param, ParseUUIDPipe, UseGuards } from '@nestjs/common';
import { AccessTokenGuard } from '../auth/access-token.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import { SharedService } from './shared.service';

/** Read-only endpoints over courses other members shared with the server. */
@Controller('shared')
@UseGuards(AccessTokenGuard)
export class SharedController {
  constructor(private readonly shared: SharedService) {}

  @Get('courses')
  courses(@CurrentUser() user: Express.Request['user']) {
    return this.shared.listCourses(user.id);
  }

  @Get('courses/:courseId')
  course(
    @CurrentUser() user: Express.Request['user'],
    @Param('courseId', new ParseUUIDPipe()) courseId: string
  ) {
    return this.shared.getCourse(user.id, courseId);
  }

  @Get('weeks/:weekId/decks')
  decks(
    @CurrentUser() user: Express.Request['user'],
    @Param('weekId', new ParseUUIDPipe()) weekId: string
  ) {
    return this.shared.listDecks(user.id, weekId);
  }

  @Get('weeks/:weekId/slides')
  slides(
    @CurrentUser() user: Express.Request['user'],
    @Param('weekId', new ParseUUIDPipe()) weekId: string
  ) {
    return this.shared.listSlides(user.id, weekId);
  }

  @Get('weeks/:weekId/cards')
  cards(
    @CurrentUser() user: Express.Request['user'],
    @Param('weekId', new ParseUUIDPipe()) weekId: string
  ) {
    return this.shared.listCards(user.id, weekId);
  }
}
