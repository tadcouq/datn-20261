import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  ParseUUIDPipe,
  Post,
  UseGuards
} from '@nestjs/common';
import { AccessTokenGuard } from '../auth/access-token.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import { CreateCourseDto, UpdateCourseDto } from './courses.dto';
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
}
