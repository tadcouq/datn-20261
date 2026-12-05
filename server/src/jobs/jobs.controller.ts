import { Controller, Get, Param, ParseUUIDPipe, Post, UseGuards } from '@nestjs/common';
import { AccessTokenGuard } from '../auth/access-token.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import { JobsService } from './jobs.service';

@Controller('jobs')
@UseGuards(AccessTokenGuard)
export class JobsController {
  constructor(private readonly jobs: JobsService) {}

  @Get(':jobId')
  get(
    @CurrentUser() user: Express.Request['user'],
    @Param('jobId', new ParseUUIDPipe()) jobId: string
  ) {
    return this.jobs.get(user.id, jobId);
  }

  @Post(':jobId/cancel')
  cancel(
    @CurrentUser() user: Express.Request['user'],
    @Param('jobId', new ParseUUIDPipe()) jobId: string
  ) {
    return this.jobs.cancel(user.id, jobId);
  }
}
