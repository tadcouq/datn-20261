import { Body, Controller, Get, Headers, HttpCode, HttpStatus, Param, ParseUUIDPipe, Post, Query, Req, Res, UseGuards } from '@nestjs/common';
import type { Request, Response } from 'express';
import { AccessTokenGuard } from '../auth/access-token.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import { CreateTutorSessionDto, TutorAnswerDto } from './tutor.dto';
import { TutorService, type TutorStreamMessage } from './tutor.service';

const HEARTBEAT_MS = 15_000;

@Controller('tutor/sessions')
@UseGuards(AccessTokenGuard)
export class TutorController {
  constructor(private readonly tutor: TutorService) {}

  @Post()
  create(@CurrentUser() user: Express.Request['user'], @Body() input: CreateTutorSessionDto) {
    return this.tutor.create(user, input);
  }

  @Get()
  list(
    @CurrentUser() user: Express.Request['user'],
    @Query('weekId', new ParseUUIDPipe({ optional: true })) weekId?: string,
    @Query('courseId', new ParseUUIDPipe({ optional: true })) courseId?: string
  ) {
    return this.tutor.list(user, { weekId, courseId });
  }

  @Get(':id')
  get(@CurrentUser() user: Express.Request['user'], @Param('id', new ParseUUIDPipe()) id: string) {
    return this.tutor.get(user, id);
  }

  @Post(':id/answers')
  @HttpCode(HttpStatus.OK)
  answer(@CurrentUser() user: Express.Request['user'], @Param('id', new ParseUUIDPipe()) id: string, @Body() input: TutorAnswerDto) {
    return this.tutor.answer(user, id, input);
  }

  /** Continues a session left IDLE (error, timeout, restart) when no question is waiting. */
  @Post(':id/resume')
  @HttpCode(HttpStatus.OK)
  resume(@CurrentUser() user: Express.Request['user'], @Param('id', new ParseUUIDPipe()) id: string) {
    return this.tutor.resume(user, id);
  }

  @Post(':id/end')
  @HttpCode(HttpStatus.OK)
  end(@CurrentUser() user: Express.Request['user'], @Param('id', new ParseUUIDPipe()) id: string) {
    return this.tutor.end(user, id);
  }

  /** Server-sent events: stored events after Last-Event-ID, then live ones and typing deltas. */
  @Get(':id/events')
  async events(
    @CurrentUser() user: Express.Request['user'],
    @Param('id', new ParseUUIDPipe()) id: string,
    @Headers('last-event-id') lastEventId: string | undefined,
    @Req() req: Request,
    @Res() res: Response
  ): Promise<void> {
    const after = Math.max(0, Number.parseInt(lastEventId ?? '0', 10) || 0);
    const write = (message: TutorStreamMessage) => {
      if (message.type === 'delta') res.write(`event: delta\ndata: ${JSON.stringify({ text: message.text })}\n\n`);
      else res.write(`id: ${message.event.seq}\nevent: tutor\ndata: ${JSON.stringify(message.event)}\n\n`);
    };
    // Listen for the disconnect first: a mobile client can drop while the replay is still loading.
    let closed = false;
    let cleanup: () => void = () => undefined;
    req.on('close', () => {
      closed = true;
      cleanup();
    });
    // Ownership and admin checks throw before any SSE header is sent.
    const pending: TutorStreamMessage[] = [];
    let open = false;
    const unsubscribe = await this.tutor.subscribe(user, id, after, (message) => {
      if (closed) return;
      if (open) write(message);
      else pending.push(message);
    });
    if (closed) {
      unsubscribe();
      return;
    }
    res.status(200).set({ 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
    res.flushHeaders();
    open = true;
    for (const message of pending) write(message);
    const heartbeat = setInterval(() => res.write(': ping\n\n'), HEARTBEAT_MS);
    cleanup = () => {
      clearInterval(heartbeat);
      unsubscribe();
    };
  }
}
