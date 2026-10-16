import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  UseGuards
} from '@nestjs/common';
import { AccessTokenGuard } from '../auth/access-token.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import { CreateGroupDto, JoinGroupDto } from './groups.dto';
import { GroupsService } from './groups.service';

@Controller('groups')
@UseGuards(AccessTokenGuard)
export class GroupsController {
  constructor(private readonly groups: GroupsService) {}

  @Get()
  list(@CurrentUser() user: Express.Request['user']) {
    return this.groups.list(user.id);
  }

  @Post()
  create(@CurrentUser() user: Express.Request['user'], @Body() input: CreateGroupDto) {
    return this.groups.create(user.id, input.name);
  }

  @Post('join')
  join(@CurrentUser() user: Express.Request['user'], @Body() input: JoinGroupDto) {
    return this.groups.join(user.id, input.code);
  }

  @Post(':groupId/invites')
  createInvite(
    @CurrentUser() user: Express.Request['user'],
    @Param('groupId', new ParseUUIDPipe()) groupId: string
  ) {
    return this.groups.createInvite(user.id, groupId);
  }

  @Delete(':groupId/invites')
  revokeInvites(
    @CurrentUser() user: Express.Request['user'],
    @Param('groupId', new ParseUUIDPipe()) groupId: string
  ) {
    return this.groups.revokeInvites(user.id, groupId);
  }

  @Get(':groupId/members')
  listMembers(
    @CurrentUser() user: Express.Request['user'],
    @Param('groupId', new ParseUUIDPipe()) groupId: string
  ) {
    return this.groups.listMembers(user.id, groupId);
  }

  @Delete(':groupId/members/me')
  leave(
    @CurrentUser() user: Express.Request['user'],
    @Param('groupId', new ParseUUIDPipe()) groupId: string
  ) {
    return this.groups.leave(user.id, groupId);
  }

  @Delete(':groupId/members/:memberId')
  removeMember(
    @CurrentUser() user: Express.Request['user'],
    @Param('groupId', new ParseUUIDPipe()) groupId: string,
    @Param('memberId', new ParseUUIDPipe()) memberId: string
  ) {
    return this.groups.removeMember(user.id, groupId, memberId);
  }

  @Delete(':groupId')
  removeGroup(
    @CurrentUser() user: Express.Request['user'],
    @Param('groupId', new ParseUUIDPipe()) groupId: string
  ) {
    return this.groups.removeGroup(user.id, groupId);
  }
}
