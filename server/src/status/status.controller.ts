import { Controller, Get, Req, Res } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Request, Response } from 'express';
import type { Environment } from '../config/env';
import { authorizeStatus, renderStatusPage } from './status-page';
import { StatusService } from './status.service';

/** Operator dashboard served outside the API prefix: GET /status (HTML) and /status.json. */
@Controller()
export class StatusController {
  constructor(
    private readonly config: ConfigService<Environment, true>,
    private readonly status: StatusService
  ) {}

  @Get('status')
  async html(@Req() request: Request, @Res() response: Response): Promise<void> {
    if (!this.allowed(request, response)) return;
    const page = renderStatusPage(await this.status.snapshot());
    response
      .status(200)
      .setHeader('Cache-Control', 'no-store')
      .setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'")
      .type('html')
      .send(page);
  }

  @Get('status.json')
  async json(@Req() request: Request, @Res() response: Response): Promise<void> {
    if (!this.allowed(request, response)) return;
    response.status(200).setHeader('Cache-Control', 'no-store').json(await this.status.snapshot());
  }

  private allowed(request: Request, response: Response): boolean {
    const bearer = request.header('authorization')?.match(/^Bearer\s+(.+)$/i)?.[1];
    const query = typeof request.query.token === 'string' ? request.query.token : undefined;
    const access = authorizeStatus(
      this.config.get('NODE_ENV', { infer: true }),
      this.config.get('STATUS_PAGE_TOKEN', { infer: true }),
      query ?? bearer
    );
    if (access === 'allow') return true;
    response.setHeader('Cache-Control', 'no-store');
    if (access === 'hidden') response.status(404).type('text').send('Not Found');
    else response.status(401).type('text').send('Status token required: /status?token=<STATUS_PAGE_TOKEN>');
    return false;
  }
}
