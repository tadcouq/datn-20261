import { Body, Controller, Delete, Get, Param, Patch, Query, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { AccessTokenGuard } from '../../auth/access-token.guard';
import { CurrentUser } from '../../auth/current-user.decorator';
import { AdminGuard } from '../admin.guard';
import { PatchRowDto } from './admin-db.dto';
import { AdminDbService } from './admin-db.service';

/** Table browser behind the /admin web console: no SQL, column policy lives in db-policy.ts. */
@Controller('admin/db')
@UseGuards(AccessTokenGuard, AdminGuard)
export class AdminDbController {
  constructor(private readonly db: AdminDbService) {}

  @Get('models')
  models() { return this.db.models(); }

  // Declared before ':model' so the router does not read it as a table name.
  @Get('schema')
  schema() { return this.db.schema(); }

  @Get(':model')
  list(
    @Param('model') model: string,
    @Query('page') page?: string,
    @Query('size') size?: string,
    @Query('sort') sort?: string,
    @Query('dir') dir?: string,
    @Query('q') q?: string
  ) { return this.db.list(model, { page, size, sort, dir, q }); }

  @Get(':model/:id')
  get(@Param('model') model: string, @Param('id') id: string) { return this.db.get(model, id); }

  @Patch(':model/:id')
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  update(
    @CurrentUser() user: Express.Request['user'],
    @Param('model') model: string,
    @Param('id') id: string,
    @Body() input: PatchRowDto
  ) { return this.db.update(user.id, model, id, input.changes); }

  @Delete(':model/:id')
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  remove(@CurrentUser() user: Express.Request['user'], @Param('model') model: string, @Param('id') id: string) {
    return this.db.remove(user.id, model, id);
  }
}
