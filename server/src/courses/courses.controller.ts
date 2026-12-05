import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  ParseUUIDPipe,
  Post,
  Put,
  UseGuards
} from '@nestjs/common';
import { AccessTokenGuard } from '../auth/access-token.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import { CreateCourseDto, ReorderWeeksDto, UpdateCourseDto, WeekTitleDto } from './courses.dto';
import { CoursesService } from './courses.service';

@Controller('courses')
@UseGuards(AccessTokenGuard)
export class CoursesController {
  constructor(private readonly courses: CoursesService) {}

  @Get()
  list(@CurrentUser() user: Express.Request['user']) {
    return this.courses.list(user.id);
  }

  @Post()
  create(@CurrentUser() user: Express.Request['user'], @Body() input: CreateCourseDto) {
    return this.courses.create(user.id, input);
  }

  @Get(':courseId')
  get(
    @CurrentUser() user: Express.Request['user'],
    @Param('courseId', new ParseUUIDPipe()) courseId: string
  ) {
    return this.courses.get(user.id, courseId);
  }

  @Patch(':courseId')
  update(
    @CurrentUser() user: Express.Request['user'],
    @Param('courseId', new ParseUUIDPipe()) courseId: string,
    @Body() input: UpdateCourseDto
  ) {
    return this.courses.update(user.id, courseId, input);
  }

  @Delete(':courseId')
  archive(
    @CurrentUser() user: Express.Request['user'],
    @Param('courseId', new ParseUUIDPipe()) courseId: string
  ) {
    return this.courses.archive(user.id, courseId);
  }

  @Post(':courseId/weeks')
  addWeek(
    @CurrentUser() user: Express.Request['user'],
    @Param('courseId', new ParseUUIDPipe()) courseId: string,
    @Body() input: WeekTitleDto
  ) {
    return this.courses.addWeek(user.id, courseId, input);
  }

  @Put(':courseId/weeks/order')
  reorderWeeks(
    @CurrentUser() user: Express.Request['user'],
    @Param('courseId', new ParseUUIDPipe()) courseId: string,
    @Body() input: ReorderWeeksDto
  ) {
    return this.courses.reorderWeeks(user.id, courseId, input);
  }
}

/** Renaming and deleting a single week or chapter; both answer with the whole course. */
@Controller('weeks')
@UseGuards(AccessTokenGuard)
export class WeeksController {
  constructor(private readonly courses: CoursesService) {}

  @Patch(':weekId')
  rename(
    @CurrentUser() user: Express.Request['user'],
    @Param('weekId', new ParseUUIDPipe()) weekId: string,
    @Body() input: WeekTitleDto
  ) {
    return this.courses.renameWeek(user.id, weekId, input);
  }

  @Delete(':weekId')
  remove(
    @CurrentUser() user: Express.Request['user'],
    @Param('weekId', new ParseUUIDPipe()) weekId: string
  ) {
    return this.courses.deleteWeek(user.id, weekId);
  }
}
