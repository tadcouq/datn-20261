import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Controller, Get, Res } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Response } from 'express';
import type { Environment } from '../../config/env';
import { escapeHtml } from '../../status/status-page';

const ASSET_DIR = join(__dirname, 'assets');

export const ADMIN_WEB_CSP = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self'",
  "connect-src 'self'",
  "img-src 'self' data: http: https:",
  "base-uri 'none'",
  "form-action 'none'",
  "frame-ancestors 'none'"
].join('; ');

/** Routes served outside the API prefix (see main.ts). */
export const ADMIN_WEB_PATHS = ['admin', 'admin/app.js', 'admin/app.css', 'admin/db.js', 'admin/graph.js'];

/** Static, build-free admin console. Its data comes from /<prefix>/admin/* with the admin's JWT. */
@Controller()
export class AdminWebController {
  private readonly files = new Map<string, string>();

  constructor(private readonly config: ConfigService<Environment, true>) {}

  private read(file: string): string {
    let body = this.files.get(file);
    if (body === undefined) {
      body = readFileSync(join(ASSET_DIR, file), 'utf8');
      if (file === 'index.html') body = body.replace('{{API_BASE}}', escapeHtml('/' + this.config.get('API_PREFIX', { infer: true })));
      this.files.set(file, body);
    }
    return body;
  }

  private send(response: Response, file: string, type: string): void {
    response
      .status(200)
      .setHeader('Cache-Control', 'no-store')
      .setHeader('Content-Security-Policy', ADMIN_WEB_CSP)
      .setHeader('X-Content-Type-Options', 'nosniff')
      .setHeader('Referrer-Policy', 'no-referrer')
      .type(type)
      .send(this.read(file));
  }

  @Get('admin')
  page(@Res() response: Response): void { this.send(response, 'index.html', 'html'); }

  @Get('admin/app.js')
  script(@Res() response: Response): void { this.send(response, 'app.js', 'application/javascript'); }

  @Get('admin/db.js')
  dbScript(@Res() response: Response): void { this.send(response, 'db.js', 'application/javascript'); }

  @Get('admin/graph.js')
  graphScript(@Res() response: Response): void { this.send(response, 'graph.js', 'application/javascript'); }

  @Get('admin/app.css')
  style(@Res() response: Response): void { this.send(response, 'app.css', 'css'); }
}
