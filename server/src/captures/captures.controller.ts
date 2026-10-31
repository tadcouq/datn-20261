import { Body, Controller, Get, Headers, Param, ParseUUIDPipe, Post, UseGuards } from '@nestjs/common';
import { AccessTokenGuard } from '../auth/access-token.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import { ConfirmCaptureDto, CreateCaptureDto } from './captures.dto';
import { CapturesService } from './captures.service';

@Controller()
@UseGuards(AccessTokenGuard)
export class CapturesController {
  constructor(private readonly captures: CapturesService) {}

  @Post('weeks/:weekId/captures')
  create(
    @CurrentUser() user: Express.Request['user'],
    @Param('weekId', new ParseUUIDPipe()) weekId: string,
    @Headers('idempotency-key') idempotencyKey: string,
    @Body() input: CreateCaptureDto
  ) {
    return this.captures.create(user.id, weekId, idempotencyKey, input);
  }

  @Get('weeks/:weekId/captures')
  list(
    @CurrentUser() user: Express.Request['user'],
    @Param('weekId', new ParseUUIDPipe()) weekId: string
  ) {
    return this.captures.list(user.id, weekId);
  }

  @Get('captures/:captureId')
  get(
    @CurrentUser() user: Express.Request['user'],
    @Param('captureId', new ParseUUIDPipe()) captureId: string
  ) {
    return this.captures.get(user.id, captureId);
  }

  @Post('captures/:captureId/confirm')
  confirm(
    @CurrentUser() user: Express.Request['user'],
    @Param('captureId', new ParseUUIDPipe()) captureId: string,
    @Body() input: ConfirmCaptureDto
  ) {
    return this.captures.confirm(user.id, captureId, input);
  }
}
